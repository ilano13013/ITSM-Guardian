/**
 * Assistant de qualification (temps réel, pendant l'appel).
 *
 * Moteur contextuel local à base de règles et de référentiels (playbooks) validés
 * par le client — il ne s'agit pas d'une IA générative. Les questions évoluent selon
 * les informations déjà saisies et ne redemandent pas ce qui figure dans le ticket.
 *
 * Distingue strictement :
 *  - information manquante ;
 *  - information à confirmer ;
 *  - information incohérente ;
 *  - action suggérée (jamais présentée comme réalisée) ;
 *  - action effectivement réalisée (lue dans le champ « Tâches » saisi par le technicien).
 */
import type { ClientProfile, EvaluationResult, FieldKey, Playbook, TicketSnapshot, TicketType } from '../types';
import { FIELD_LABELS } from '../types';
import { normalize, safeRegex } from '../text/normalize';

export type AssistantItemKind = 'missing' | 'toConfirm' | 'inconsistent' | 'suggestedAction' | 'performedAction' | 'question';

export interface AssistantItem {
  kind: AssistantItemKind;
  text: string;
  field?: FieldKey;
  source?: string;
}

export interface QualificationAdvice {
  topics: { id: string; name: string }[];
  questions: AssistantItem[];
  missing: AssistantItem[];
  toConfirm: AssistantItem[];
  inconsistent: AssistantItem[];
  suggestedActions: AssistantItem[];
  performedActions: AssistantItem[];
  suggestedSubject: string | null;
}

const ALL_TEXT_FIELDS: FieldKey[] = ['title', 'description', 'context', 'tasks', 'analysis', 'subject', 'equipment', 'comments'];

function fieldText(s: TicketSnapshot, k: FieldKey): string {
  return s[k]?.value ?? '';
}

/** Détecte les playbooks pertinents d'après le contenu du ticket (titre, description, contexte, sujet). */
export function detectPlaybooks(profile: ClientProfile, snapshot: TicketSnapshot, effectiveType: TicketType | null = null): Playbook[] {
  const text = normalize(['title', 'description', 'context', 'subject'].map((k) => fieldText(snapshot, k as FieldKey)).join(' . '));
  if (!text) return [];
  const scored = profile.playbooks
    .filter((pb) => !effectiveType || !pb.ticketTypes.length || pb.ticketTypes.includes(effectiveType))
    .map((pb) => {
      let hits = 0;
      for (const t of pb.triggers) {
        const re = safeRegex(normalize(t), 'i');
        if (re && re.test(text)) hits++;
      }
      return { pb, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.slice(0, 2).map((x) => x.pb);
}

/** Découpe le champ « Tâches » en actions déclarées par le technicien. */
export function parsePerformedTasks(tasks: string): string[] {
  return tasks
    .split(/\n|;|•|(?:^|\s)-\s+|\.\s+(?=[A-ZÉÈÀ])/)
    .map((t) => t.replace(/^[\s\-*•\d.)]+/, '').trim())
    .filter((t) => t.length >= 4);
}

function isTaskAlreadyDone(suggestion: string, performed: string[]): boolean {
  const key = normalize(suggestion).split(/\s+/).filter((w) => w.length > 4).slice(0, 2);
  if (!key.length) return false;
  return performed.some((p) => {
    const n = normalize(p);
    return key.every((k) => n.includes(k.slice(0, 6)));
  });
}

export function adviseQualification(
  profile: ClientProfile,
  snapshot: TicketSnapshot,
  evaluation: EvaluationResult | null,
  selectedType: TicketType | null,
): QualificationAdvice {
  // Type effectif : recommandation si elle est déterminée, sinon aucun filtrage (cas ambigu).
  const rec = evaluation?.classification?.recommended;
  const effectiveType: TicketType | null = rec && rec !== 'INDETERMINE' ? rec : null;
  const playbooks = detectPlaybooks(profile, snapshot, effectiveType);
  const allText = normalize(ALL_TEXT_FIELDS.map((k) => fieldText(snapshot, k)).join(' . '));

  const questions: AssistantItem[] = [];
  const seen = new Set<string>();
  for (const pb of playbooks) {
    for (const q of pb.questions) {
      if (seen.has(q.text)) continue;
      if (q.onlyFor.length && (!selectedType || !q.onlyFor.includes(selectedType))) continue;
      const answeredByField = q.answeredByField && snapshot[q.answeredByField]?.detected && fieldText(snapshot, q.answeredByField).trim().length >= 3;
      const answeredByText = q.answeredBy.some((p) => {
        const re = safeRegex(normalize(p), 'i');
        return !!re && re.test(allText);
      });
      if (answeredByField || answeredByText) continue;
      seen.add(q.text);
      questions.push({ kind: 'question', text: q.text, source: pb.name, field: q.answeredByField });
    }
  }

  // Questions issues de la classification (ex. : « Le logiciel était-il déjà installé ? »).
  if (evaluation?.classification) {
    for (const q of evaluation.classification.questions) {
      if (!seen.has(q)) {
        seen.add(q);
        questions.push({ kind: 'question', text: q, source: 'Classification' });
      }
    }
  }

  const missing: AssistantItem[] = [];
  const toConfirm: AssistantItem[] = [];
  const inconsistent: AssistantItem[] = [];
  if (evaluation) {
    for (const r of evaluation.anomalies) {
      const label = r.field ? FIELD_LABELS[r.field] : r.ruleName;
      if (r.status === 'NON_COMPLIANT') {
        missing.push({ kind: 'missing', text: `${label} : ${r.details[0] ?? r.message}`, field: r.field, source: r.ruleId });
      } else if (r.status === 'TO_CONFIRM') {
        const isInconsistency = r.details.some((d) => /incoh|coh[ée]rence/i.test(d));
        const item: AssistantItem = { kind: isInconsistency ? 'inconsistent' : 'toConfirm', text: `${label} : ${r.details.find((d) => !/^Validé/.test(d)) ?? r.message}`, field: r.field, source: r.ruleId };
        (isInconsistency ? inconsistent : toConfirm).push(item);
      }
    }
  }

  const performed = parsePerformedTasks(fieldText(snapshot, 'tasks'));
  const performedActions = performed.map<AssistantItem>((t) => ({ kind: 'performedAction', text: t, field: 'tasks' }));
  const suggestedActions: AssistantItem[] = [];
  for (const pb of playbooks) {
    for (const t of pb.suggestedTasks) {
      if (!isTaskAlreadyDone(t, performed) && !suggestedActions.some((s) => s.text === t)) {
        suggestedActions.push({ kind: 'suggestedAction', text: t, source: pb.name });
      }
    }
  }

  // Le sujet proposé doit exister dans le référentiel du client : jamais de valeur inventée.
  let suggestedSubject: string | null = null;
  for (const pb of playbooks) {
    if (pb.subjectHint && profile.subjects.some((s) => normalize(s) === normalize(pb.subjectHint))) {
      suggestedSubject = profile.subjects.find((s) => normalize(s) === normalize(pb.subjectHint)) ?? null;
      break;
    }
  }

  return {
    topics: playbooks.map((p) => ({ id: p.id, name: p.name })),
    questions,
    missing,
    toConfirm,
    inconsistent,
    suggestedActions,
    performedActions,
    suggestedSubject,
  };
}
