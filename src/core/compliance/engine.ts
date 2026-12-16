/**
 * Moteur de conformité — indépendant de l'interface ITSM.
 *
 * Entrées : profil client (règles configurables), instantané du ticket, contexte
 * d'évaluation (action tentée, confirmations). Sortie : résultat structuré avec
 * score, couverture et décision d'escalade.
 *
 * Règles de calcul :
 *  - un contrôle « Non vérifiable » n'est JAMAIS compté comme conforme ;
 *  - le score ne porte que sur les contrôles évaluables ; la couverture est affichée à part ;
 *  - le score ne remplace jamais les règles bloquantes : un ticket à 95 % peut rester bloqué.
 */
import type {
  ActionKey,
  Check,
  CheckResult,
  ClientProfile,
  EvaluationContext,
  EvaluationResult,
  FieldCondition,
  FieldKey,
  Rule,
  RuleConditions,
  Severity,
  TicketSnapshot,
  TicketType,
} from '../types';
import { FIELD_LABELS } from '../types';
import { normalize, safeRegex } from '../text/normalize';
import { runAnalyzer, detectTopics, type AnalyzerContext } from './analyzers';
import { classifyTicket, typeLabel } from '../classification/classifier';

const SEVERITY_WEIGHT: Record<Severity, number> = { INFO: 1, WARNING: 2, BLOCKER: 3 };

/** Convertit la valeur affichée du type de ticket en type normalisé selon le profil. */
export function resolveTicketType(profile: ClientProfile, raw: string | null | undefined): TicketType | null {
  const n = normalize(raw);
  if (!n) return null;
  if (profile.ticketTypeValues.incident.some((v) => normalize(v) === n)) return 'INCIDENT';
  if (profile.ticketTypeValues.request.some((v) => normalize(v) === n)) return 'DEMANDE';
  // Repli prudent sur des libellés usuels.
  if (/^incident/.test(n)) return 'INCIDENT';
  if (/^(demande|requete|request|service request)/.test(n)) return 'DEMANDE';
  return null;
}

function fieldValue(snapshot: TicketSnapshot, key: FieldKey): string {
  return snapshot[key]?.value ?? '';
}

function inList(list: string[], value: string): boolean {
  const n = normalize(value);
  return list.some((v) => normalize(v) === n);
}

export function evalFieldCondition(cond: FieldCondition, snapshot: TicketSnapshot): boolean {
  const v = fieldValue(snapshot, cond.field);
  const n = normalize(v);
  const target = typeof cond.value === 'string' ? normalize(cond.value) : '';
  switch (cond.op) {
    case 'equals':
      return n === target;
    case 'notEquals':
      return n !== target;
    case 'contains':
      return !!target && n.includes(target);
    case 'notContains':
      return !target || !n.includes(target);
    case 'matches': {
      const re = typeof cond.value === 'string' ? safeRegex(cond.value, 'i') : null;
      return !!re && re.test(v);
    }
    case 'isEmpty':
      return !n;
    case 'isNotEmpty':
      return !!n;
    case 'in':
      return Array.isArray(cond.value) && inList(cond.value, v);
  }
}

/** Vérifie les conditions d'application (toutes doivent être satisfaites). */
export function conditionsMatch(
  c: RuleConditions,
  snapshot: TicketSnapshot,
  action: ActionKey | null,
  selectedType: TicketType | null,
): boolean {
  if (c.actions.length && (!action || !c.actions.includes(action))) return false;
  if (c.ticketTypes.length && (!selectedType || !c.ticketTypes.includes(selectedType))) return false;
  if (c.categories.length && !inList(c.categories, fieldValue(snapshot, 'category'))) return false;
  if (c.subcategories.length && !inList(c.subcategories, fieldValue(snapshot, 'subcategory'))) return false;
  if (c.subjects.length && !inList(c.subjects, fieldValue(snapshot, 'subject'))) return false;
  if (c.priorities.length && !inList(c.priorities, fieldValue(snapshot, 'priority'))) return false;
  if (c.assignmentGroups.length && !inList(c.assignmentGroups, fieldValue(snapshot, 'assignmentGroup'))) return false;
  return c.fields.every((f) => evalFieldCondition(f, snapshot));
}

function checkField(check: Check): FieldKey | undefined {
  return 'field' in check ? check.field : undefined;
}

interface RawOutcome {
  status: CheckResult['status'];
  details: string[];
  confirmable?: boolean;
}

function evaluateCheck(
  rule: Rule,
  profile: ClientProfile,
  snapshot: TicketSnapshot,
  ctx: EvaluationContext,
  classification: ReturnType<typeof classifyTicket> | null,
): RawOutcome {
  const check = rule.check;
  const field = checkField(check);

  // Champ requis par le contrôle mais non détecté : non vérifiable.
  if (field && !snapshot[field]?.detected) {
    return {
      status: 'UNVERIFIABLE',
      details: [`Le champ « ${FIELD_LABELS[field]} » n'a pas été détecté dans l'interface. Vérifier l'association du champ.`],
    };
  }
  const value = field ? fieldValue(snapshot, field) : '';
  const analyzerCtx: AnalyzerContext = { profile, snapshot, selectedType: ctx.selectedType };

  switch (check.type) {
    case 'required':
      return value.trim() ? { status: 'COMPLIANT', details: [] } : { status: 'NON_COMPLIANT', details: ['Champ non renseigné.'] };

    case 'minLength':
      return value.trim().length >= check.min
        ? { status: 'COMPLIANT', details: [] }
        : { status: 'NON_COMPLIANT', details: [`Longueur insuffisante (${value.trim().length}/${check.min} caractères).`] };

    case 'pattern': {
      const re = safeRegex(check.pattern, check.flags);
      if (!re) return { status: 'UNVERIFIABLE', details: ['Expression régulière de la règle invalide.'] };
      return re.test(value) ? { status: 'COMPLIANT', details: [] } : { status: 'NON_COMPLIANT', details: ['Format attendu non respecté.'] };
    }

    case 'forbiddenValues':
      return inList(check.values, value)
        ? { status: 'NON_COMPLIANT', details: [`Valeur interdite : « ${value} ».`] }
        : { status: 'COMPLIANT', details: [] };

    case 'allowedValues':
      return inList(check.values, value)
        ? { status: 'COMPLIANT', details: [] }
        : { status: 'NON_COMPLIANT', details: [`Valeur non autorisée : « ${value || '(vide)'} ».`] };

    case 'quality': {
      const r = runAnalyzer(check.analyzer, value, analyzerCtx);
      return { status: r.status, details: r.details, confirmable: r.status === 'TO_CONFIRM' };
    }

    case 'referential': {
      const list =
        check.source === 'subjects'
          ? profile.subjects
          : check.source === 'categories'
            ? profile.categories.map((c) => c.name)
            : check.source === 'subcategories'
              ? profile.categories.flatMap((c) => c.subcategories)
              : profile.assignmentGroups;
      if (!list.length) return { status: 'UNVERIFIABLE', details: ['Référentiel non configuré pour ce client.'] };
      if (!value.trim()) return { status: 'NON_COMPLIANT', details: ['Champ non renseigné.'] };
      return inList(list, value)
        ? { status: 'COMPLIANT', details: [] }
        : { status: 'NON_COMPLIANT', details: [`« ${value} » ne fait pas partie du référentiel configuré.`] };
    }

    case 'conditionalRequired': {
      const applies = check.when.every((w) => evalFieldCondition(w, snapshot));
      if (!applies) return { status: 'NOT_APPLICABLE', details: ['Condition de présence non remplie.'] };
      return value.trim() ? { status: 'COMPLIANT', details: [] } : { status: 'NON_COMPLIANT', details: ['Champ requis dans ce contexte.'] };
    }

    case 'consistency': {
      if (check.kind === 'categoryType') {
        const cat = profile.categories.find((c) => normalize(c.name) === normalize(fieldValue(snapshot, 'category')));
        if (!snapshot.category?.detected || !snapshot.ticketType?.detected) {
          return { status: 'UNVERIFIABLE', details: ['Catégorie ou type de ticket non détecté.'] };
        }
        if (!cat?.expectedType || !ctx.selectedType) return { status: 'NOT_APPLICABLE', details: [] };
        return cat.expectedType === ctx.selectedType
          ? { status: 'COMPLIANT', details: [] }
          : {
              status: 'TO_CONFIRM',
              confirmable: true,
              details: [`La catégorie « ${cat.name} » est associée au type ${typeLabel(cat.expectedType)} alors que le ticket est de type ${typeLabel(ctx.selectedType)}.`],
            };
      }
      const pairs: Record<string, [FieldKey, FieldKey]> = {
        titleDescription: ['title', 'description'],
        subjectContent: ['subject', 'description'],
        tasksVsAnalysis: ['tasks', 'analysis'],
      };
      const [a, b] = pairs[check.kind];
      if (!snapshot[a]?.detected || !snapshot[b]?.detected) return { status: 'UNVERIFIABLE', details: ['Champs nécessaires non détectés.'] };
      const va = fieldValue(snapshot, a);
      const vb = fieldValue(snapshot, b);
      if (!va.trim() || !vb.trim()) return { status: 'NOT_APPLICABLE', details: ['Champs non renseignés (contrôlés par ailleurs).'] };
      if (check.kind === 'tasksVsAnalysis') {
        return normalize(va) === normalize(vb)
          ? { status: 'NON_COMPLIANT', details: ['Les tâches et l\'analyse sont identiques.'] }
          : { status: 'COMPLIANT', details: [] };
      }
      const ta = detectTopics(va);
      const tb = detectTopics(vb);
      if (ta.length && tb.length && !ta.some((t) => tb.includes(t))) {
        return {
          status: 'TO_CONFIRM',
          confirmable: true,
          details: [`Incohérence possible : « ${FIELD_LABELS[a]} » (${ta.join(', ')}) et « ${FIELD_LABELS[b]} » (${tb.join(', ')}).`],
        };
      }
      return { status: 'COMPLIANT', details: [] };
    }

    case 'classification': {
      if (!profile.features.classification || !classification) return { status: 'NOT_APPLICABLE', details: ['Classification désactivée.'] };
      if (!snapshot.ticketType?.detected) {
        return { status: 'UNVERIFIABLE', details: ['Le type de ticket n\'a pas été détecté dans l\'interface.'] };
      }
      if (!ctx.selectedType) {
        return { status: 'UNVERIFIABLE', details: [`Type « ${fieldValue(snapshot, 'ticketType') || '(vide)'} » non reconnu : vérifier la configuration des types.`] };
      }
      if (classification.recommended === 'INDETERMINE') {
        return {
          status: 'TO_CONFIRM',
          confirmable: true,
          details: ['Classification indéterminée : confirmer le type sélectionné.', ...classification.questions],
        };
      }
      if (classification.recommended !== ctx.selectedType) {
        if (classification.confidence < profile.classification.mismatchThreshold) {
          return {
            status: 'TO_CONFIRM',
            confirmable: true,
            details: [
              `Le ticket pourrait correspondre à ${classification.recommended === 'INCIDENT' ? 'un incident' : 'une demande'} (score heuristique faible : ${classification.confidence}/100).`,
            ],
          };
        }
        return {
          status: profile.classification.requireConfirmationOnMismatch ? 'TO_CONFIRM' : 'NON_COMPLIANT',
          confirmable: profile.classification.requireConfirmationOnMismatch,
          details: [
            `Incohérence de qualification détectée : ce ticket semble correspondre à ${classification.recommended === 'INCIDENT' ? 'un incident' : 'une demande'}.`,
            ...classification.justification.slice(0, 2),
          ],
        };
      }
      return { status: 'COMPLIANT', details: [`Type cohérent avec le contenu (score heuristique ${classification.confidence}/100).`] };
    }

    case 'acknowledgement':
      return ctx.acknowledgements.includes(check.guidelineId)
        ? { status: 'COMPLIANT', details: ['Consigne prise en compte.'] }
        : { status: 'TO_CONFIRM', confirmable: false, details: ['Consigne à consulter et à valider avant de poursuivre.'] };
  }
}

/** Construit le résultat d'une règle, en tenant compte des exceptions et des confirmations. */
export function evaluateRule(
  rule: Rule,
  profile: ClientProfile,
  snapshot: TicketSnapshot,
  ctx: EvaluationContext,
  classification: ReturnType<typeof classifyTicket> | null,
): CheckResult | null {
  if (!rule.enabled) return null;
  if (!conditionsMatch(rule.conditions, snapshot, ctx.action, ctx.selectedType)) return null;

  const base = {
    ruleId: rule.id,
    ruleName: rule.name,
    field: checkField(rule.check),
    criterion: rule.criterion,
    message: rule.message || rule.name,
    fixHint: rule.fixHint || undefined,
    guidelineIds: rule.guidelineIds,
  };

  const exception = rule.exceptions.find((e) => conditionsMatch(e.conditions, snapshot, ctx.action, ctx.selectedType));
  if (exception) {
    return { ...base, status: 'NOT_APPLICABLE', severity: null, details: [`Exception configurée : ${exception.description}`] };
  }

  const outcome = evaluateCheck(rule, profile, snapshot, ctx, classification);
  let { status } = outcome;
  const details = [...outcome.details];

  if (status === 'TO_CONFIRM' && outcome.confirmable && ctx.confirmations.includes(rule.id)) {
    status = 'COMPLIANT';
    details.unshift('Validé explicitement par le technicien.');
  }

  let severity: Severity | null = null;
  if (status === 'NON_COMPLIANT') severity = rule.severity;
  else if (status === 'TO_CONFIRM') {
    // Une incohérence de classification exigeant confirmation reste au niveau de la règle.
    severity = rule.check.type === 'classification' || rule.check.type === 'acknowledgement' ? rule.severity : rule.uncertainSeverity;
  } else if (status === 'UNVERIFIABLE') {
    severity = profile.unverifiablePolicy === 'block' && rule.severity === 'BLOCKER' ? 'BLOCKER' : 'WARNING';
  }

  return { ...base, status, severity, details, confirmable: status === 'TO_CONFIRM' ? !!outcome.confirmable : undefined };
}

export function evaluate(profile: ClientProfile, snapshot: TicketSnapshot, partial: Partial<EvaluationContext> = {}): EvaluationResult {
  const selectedType = partial.selectedType !== undefined ? partial.selectedType : resolveTicketType(profile, snapshot.ticketType?.value);
  const ctx: EvaluationContext = {
    action: partial.action ?? null,
    selectedType,
    confirmations: partial.confirmations ?? [],
    acknowledgements: partial.acknowledgements ?? [],
  };

  const classification = profile.features.classification
    ? classifyTicket(
        {
          title: snapshot.title?.value,
          description: snapshot.description?.value,
          context: snapshot.context?.value,
          subject: snapshot.subject?.value,
          tasks: snapshot.tasks?.value,
          analysis: snapshot.analysis?.value,
          category: snapshot.category?.value,
          subcategory: snapshot.subcategory?.value,
        },
        { extraSignals: profile.classification.extraSignals, categories: profile.categories },
      )
    : null;

  const applicable: CheckResult[] = [];
  for (const rule of profile.rules) {
    const r = evaluateRule(rule, profile, snapshot, ctx, classification);
    if (r) applicable.push(r);
  }

  const passed = applicable.filter((r) => r.status === 'COMPLIANT');
  const unverifiable = applicable.filter((r) => r.status === 'UNVERIFIABLE');
  const anomalies = applicable.filter((r) => r.status === 'NON_COMPLIANT' || r.status === 'TO_CONFIRM' || r.status === 'UNVERIFIABLE');
  const blockers = anomalies.filter((r) => r.severity === 'BLOCKER');
  const warnings = anomalies.filter((r) => r.severity === 'WARNING');
  const infos = anomalies.filter((r) => r.severity === 'INFO');

  // Score pondéré par la criticité, sur les seuls contrôles évaluables.
  const evaluable = applicable.filter((r) => r.status === 'COMPLIANT' || r.status === 'NON_COMPLIANT' || r.status === 'TO_CONFIRM');
  const ruleSeverity = new Map(profile.rules.map((r) => [r.id, r.severity] as const));
  let total = 0;
  let got = 0;
  for (const r of evaluable) {
    const w = SEVERITY_WEIGHT[ruleSeverity.get(r.ruleId) ?? 'WARNING'];
    total += w;
    if (r.status === 'COMPLIANT') got += w;
    else if (r.status === 'TO_CONFIRM' && r.severity !== 'BLOCKER') got += w * 0.5;
  }
  const score = total ? Math.round((got / total) * 100) : 0;
  const coverageBase = applicable.filter((r) => r.status !== 'NOT_APPLICABLE').length;
  const coverage = coverageBase ? Math.round((evaluable.length / coverageBase) * 100) : 0;

  return {
    clientCode: profile.code,
    action: ctx.action,
    applicable,
    passed,
    anomalies,
    unverifiable,
    blockers,
    warnings,
    infos,
    score,
    coverage,
    escalationAllowed: blockers.length === 0,
    classification,
    selectedType,
    evaluatedAt: new Date().toISOString(),
  };
}

/** Statut agrégé d'un critère du référentiel (pour la checklist). */
export function criterionStatus(result: EvaluationResult, criterion: FieldKey): { status: CheckResult['status'] | 'NONE'; severity: Severity | null; results: CheckResult[] } {
  const results = result.applicable.filter((r) => r.criterion === criterion);
  if (!results.length) return { status: 'NONE', severity: null, results };
  const order: CheckResult['status'][] = ['NON_COMPLIANT', 'UNVERIFIABLE', 'TO_CONFIRM', 'COMPLIANT', 'NOT_APPLICABLE'];
  const worst = [...results].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
  const sevOrder: (Severity | null)[] = ['BLOCKER', 'WARNING', 'INFO', null];
  const severity = [...results].map((r) => r.severity).sort((a, b) => sevOrder.indexOf(a) - sevOrder.indexOf(b))[0] ?? null;
  return { status: worst.status, severity, results };
}
