/**
 * Analyseurs qualitatifs génériques, paramétrés par le profil client.
 *
 * Chaque analyseur retourne :
 *  - NON_COMPLIANT : absence ou contenu manifestement insuffisant (certitude raisonnable) ;
 *  - TO_CONFIRM : doute qualitatif, à valider par le technicien (jamais présenté comme certain) ;
 *  - COMPLIANT : aucun défaut détecté (ce qui ne garantit pas la pertinence métier) ;
 *  - NOT_APPLICABLE : valeur « Non applicable » autorisée par la politique client.
 */
import type { CheckStatus, ClientProfile, FieldKey, QualityAnalyzer, TicketSnapshot, TicketType } from '../types';
import { assessText, isGenericPhrase } from '../text/quality';
import { assessPhone } from '../text/phone';
import { jaccard, normalize, safeRegex, tokens } from '../text/normalize';

export interface AnalyzerContext {
  profile: ClientProfile;
  snapshot: TicketSnapshot;
  selectedType: TicketType | null;
}

export interface AnalyzerResult {
  status: Exclude<CheckStatus, 'UNVERIFIABLE'>;
  details: string[];
}

const ok = (details: string[] = []): AnalyzerResult => ({ status: 'COMPLIANT', details });
const ko = (details: string[]): AnalyzerResult => ({ status: 'NON_COMPLIANT', details });
const confirm = (details: string[]): AnalyzerResult => ({ status: 'TO_CONFIRM', details });

function val(ctx: AnalyzerContext, key: FieldKey): string {
  return ctx.snapshot[key]?.value ?? '';
}

/** Applique l'évaluation générique de vacuité/contournement puis délègue. */
function baseline(value: string, opts: Parameters<typeof assessText>[1]): AnalyzerResult | { pass: true; suspicious: string[] } {
  const v = assessText(value, opts);
  if (v.level === 'empty') return ko(['Champ non renseigné.']);
  if (v.level === 'insufficient') return ko(v.reasons);
  return { pass: true, suspicious: v.level === 'suspicious' ? v.reasons : [] };
}

/** Sujets techniques connus permettant de vérifier la cohérence entre champs. */
const TOPICS: { name: string; re: RegExp }[] = [
  { name: 'Messagerie', re: /\b(outlook|messagerie|mail|e-mail|email|courriel|boite (mail|aux lettres)|exchange)\b/ },
  { name: 'VPN', re: /\b(vpn|forticlient|globalprotect|anyconnect|acces distant|teletravail)\b/ },
  { name: 'Impression', re: /\b(imprimante|impression|imprimer|copieur|scanner|multifonction)\b/ },
  { name: 'Réseau', re: /\b(reseau|wifi|wi-fi|internet|connexion reseau|cable|switch|borne)\b/ },
  { name: 'Poste de travail', re: /\b(poste|pc|ordinateur|portable|laptop|ecran|clavier|souris|demarre)\b/ },
  { name: 'Téléphonie', re: /\b(telephone|smartphone|iphone|android|mobile|ligne|softphone)\b/ },
  { name: 'Compte et accès', re: /\b(compte|mot de passe|mdp|identifiant|session|verrouill|droits?|acces|habilitation|active directory|groupe ad)\b/ },
  { name: 'Teams', re: /\b(teams|visio(conference)?|reunion en ligne)\b/ },
  { name: 'Bureautique', re: /\b(excel|word|powerpoint|office|onenote|visio)\b/ },
  { name: 'Partage de fichiers', re: /\b(sharepoint|onedrive|lecteur reseau|partage|dossier partage)\b/ },
];

export function detectTopics(text: string | null | undefined): string[] {
  const n = normalize(text);
  return TOPICS.filter((t) => t.re.test(n)).map((t) => t.name);
}

function analyzeTitle(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const b = baseline(value, { minLength: 12, minWords: 3 });
  if (!('pass' in b)) return b;
  const n = normalize(value);
  const details = [...b.suspicious];
  if (n.length > 150) details.push('Titre trop long : privilégier une formulation synthétique (150 caractères max.).');
  if (value === value.toUpperCase() && /[A-Z]{6,}/.test(value)) details.push('Titre entièrement en majuscules : préférer une formulation professionnelle.');
  if (/[!?]{2,}/.test(value)) details.push('Ponctuation excessive.');
  const desc = val(ctx, 'description');
  if (desc && normalize(desc).length > 20) {
    const titleTopics = detectTopics(value);
    const descTopics = detectTopics(desc);
    const sim = jaccard(value, desc);
    if (titleTopics.length && descTopics.length && !titleTopics.some((t) => descTopics.includes(t))) {
      details.push(`Cohérence à vérifier : le titre évoque « ${titleTopics.join(', ')} » alors que la description évoque « ${descTopics.join(', ')} ».`);
    } else if (!titleTopics.length && sim === 0) {
      details.push('Aucun terme significatif commun entre le titre et la description : cohérence à vérifier.');
    }
  }
  return details.length ? confirm(details) : ok(['Titre renseigné et explicite.']);
}

function analyzeLocation(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const b = baseline(value, { minLength: 3 });
  if (!('pass' in b)) return b;
  const policy = ctx.profile.locationPolicy;
  const n = normalize(value);
  if (policy.knownSites.some((s) => n.includes(normalize(s)))) return ok(['Localisation correspondant à un site du référentiel.']);
  if (policy.keywords.some((k) => new RegExp(`\\b${normalize(k)}`).test(n))) return ok(['Localisation renseignée dans un format accepté.']);
  if (policy.patterns.some((p) => safeRegex(p, 'i')?.test(value))) return ok(['Localisation renseignée dans un format accepté.']);
  if (!policy.keywords.length && !policy.patterns.length && !policy.knownSites.length) return ok(['Localisation renseignée (aucun format configuré).']);
  return confirm([
    ...b.suspicious,
    'Format de localisation non reconnu : préciser l\'agence, le chantier, le bâtiment, le bureau, le site ou la situation de télétravail.',
  ]);
}

function analyzePhone(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const v = assessPhone(value, ctx.profile.phonePolicy);
  if (v.status === 'empty') return ko(['Aucun numéro de rappel renseigné.']);
  if (v.status === 'invalid') return ko(v.reasons);
  if (v.status === 'suspicious') return confirm(v.reasons);
  return ok(['Numéro au format apparent valide (son attribution à l\'utilisateur n\'est pas vérifiable).']);
}

function analyzeEquipment(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const policy = ctx.profile.equipmentPolicy;
  const n = normalize(value);
  const isNA = policy.notApplicableValues.some((v) => normalize(v) === n) || ['n/a', 'na', 'non applicable', 'sans objet'].includes(n);
  if (isNA) {
    const typeOk = !policy.notApplicableTypes.length || (ctx.selectedType !== null && policy.notApplicableTypes.includes(ctx.selectedType));
    if (policy.allowNotApplicable && typeOk) return { status: 'NOT_APPLICABLE', details: ['Valeur « Non applicable » autorisée par la politique client.'] };
    return ko(['La valeur « Non applicable » n\'est pas autorisée par la politique client pour ce ticket.']);
  }
  const b = baseline(value, { minLength: 3 });
  if (!('pass' in b)) return b;
  const recognized =
    policy.patterns.some((p) => safeRegex(p, 'i')?.test(value)) ||
    /\b(pc|poste|portable|ordinateur|laptop|imprimante|copieur|telephone|smartphone|iphone|tablette|ipad|ecran|switch|routeur|borne|serveur|scanner|casque|station|dock)\b/.test(n) ||
    /\b[a-z]{2,}[-_]?[a-z]*\d{2,}[a-z0-9-]*\b/i.test(value);
  if (recognized) return ok(['Matériel identifié.']);
  return confirm([...b.suspicious, 'Matériel non reconnu : préciser le nom du poste, l\'identifiant ou le type d\'équipement.']);
}

function analyzeContext(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const b = baseline(value, { minLength: 15, minWords: 4 });
  if (!('pass' in b)) return b;
  const n = normalize(value);
  const details = [...b.suspicious];
  const isRequest = ctx.selectedType === 'DEMANDE';
  if (!isRequest) {
    const hasTime = /\b(depuis|ce matin|hier|aujourd'hui|cette semaine|lundi|mardi|mercredi|jeudi|vendredi|\d{1,2}[h:]\d{0,2}|\d{1,2}\/\d{1,2})\b/.test(n);
    const hasCircumstance = /\b(lors|quand|au moment|apres|suite|en|pendant|des que|a chaque|chaque fois|au demarrage|a l'ouverture|en teletravail|sur site)\b/.test(n);
    if (!hasTime) details.push('Recommandation : préciser depuis quand le problème est présent.');
    if (!hasCircumstance) details.push('Recommandation : préciser les circonstances d\'apparition.');
    if (details.length) return confirm(details);
  }
  return details.length ? confirm(details) : ok(['Contexte renseigné.']);
}

function analyzeDescription(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const b = baseline(value, { minLength: 30, minWords: 6 });
  if (!('pass' in b)) return b;
  const n = normalize(value);
  const details = [...b.suspicious];
  if (ctx.selectedType !== 'DEMANDE') {
    const behaviour = /\b(ne |n'|impossible|erreur|plante|bloque|affiche|message|lent|coupe|refuse|echec|plus)\b/.test(n);
    if (!behaviour) details.push('Recommandation : décrire le comportement observé (symptôme, message d\'erreur).');
  } else {
    const need = /\b(souhaite|besoin|demande|pour|afin|installer|acces|creer|ajout|commande)\b/.test(n);
    if (!need) details.push('Recommandation : préciser le besoin exprimé et son objectif.');
  }
  return details.length ? confirm(details) : ok(['Description exploitable.']);
}

const TASK_VERBS =
  /\b(verifi|controle|test|redemarr|reboot|relanc|reinstall|reinitialis|reset|vide|purg|nettoy|mise a jour|mis a jour|maj|consult|collect|recueil|demande|connect|deconnect|ping|ipconfig|gpupdate|flush|supprim|recre|reconfigur|configur|repar|essai|tente|change|remplac|debranch|rebranch|ouvert|ferme|forc|scan|analys|recherch|escalad|contact|appel)/;

function analyzeTasks(value: string): AnalyzerResult {
  const b = baseline(value, { minLength: 15, minWords: 3 });
  if (!('pass' in b)) return b;
  const n = normalize(value);
  if (isGenericPhrase(n)) return ko(['Tâches génériques : détailler les manipulations ou vérifications réalisées.']);
  if (!TASK_VERBS.test(n)) return confirm([...b.suspicious, 'Aucune manipulation ou vérification identifiable : détailler les actions réalisées.']);
  return b.suspicious.length ? confirm(b.suspicious) : ok(['Tâches réalisées renseignées.']);
}

function analyzeAnalysis(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const isRequest = ctx.selectedType === 'DEMANDE';
  const b = baseline(value, isRequest ? { minLength: 10, minWords: 3 } : { minLength: 20, minWords: 5 });
  if (!('pass' in b)) return b;
  const tasks = val(ctx, 'tasks');
  const details = [...b.suspicious];
  if (tasks) {
    const sameText = normalize(tasks) === normalize(value);
    if (sameText || jaccard(tasks, value) > 0.85) {
      return ko(['L\'analyse reprend les tâches : elle doit présenter les conclusions des investigations (résultats, hypothèses, situation actuelle).']);
    }
  }
  if (!isRequest) {
    const n = normalize(value);
    const conclusion =
      /\b(n'a pas permis|a permis|sans succes|sans effet|resolu|persiste|toujours|resultat|constat|cause|hypothese|semble|probable|origine|reste a|a investiguer|necessite|ok|ko|fonctionne|bloquant|identifie|confirme|exclu|ecart)/.test(n);
    if (!conclusion) details.push('Recommandation : préciser les résultats des manipulations, les hypothèses vérifiées et la situation actuelle.');
  }
  return details.length ? confirm(details) : ok(['Analyse renseignée.']);
}

function analyzeSubject(value: string, ctx: AnalyzerContext): AnalyzerResult {
  const b = baseline(value, { minLength: 3 });
  if (!('pass' in b)) return b;
  const details = [...b.suspicious];
  const subjects = ctx.profile.subjects;
  if (subjects.length && !subjects.some((s) => normalize(s) === normalize(value))) {
    details.push('Le sujet ne correspond à aucune valeur du référentiel configuré.');
  }
  const content = [val(ctx, 'title'), val(ctx, 'description'), val(ctx, 'context')].join(' ');
  const contentTopics = detectTopics(content);
  const subjectTopics = detectTopics(value);
  if (contentTopics.length && subjectTopics.length && !subjectTopics.some((t) => contentTopics.includes(t))) {
    details.push(`Cohérence à vérifier : le sujet évoque « ${subjectTopics.join(', ')} » alors que le ticket évoque « ${contentTopics.join(', ')} ».`);
  } else if (contentTopics.length && !subjectTopics.length && tokens(value).length && jaccard(value, content) === 0) {
    details.push('Aucun terme commun entre le sujet et le contenu du ticket : cohérence à vérifier.');
  }
  return details.length ? confirm(details) : ok(['Sujet renseigné et cohérent.']);
}

function analyzeFreeText(value: string): AnalyzerResult {
  const b = baseline(value, { minLength: 5 });
  if (!('pass' in b)) return b;
  return b.suspicious.length ? confirm(b.suspicious) : ok();
}

export function runAnalyzer(analyzer: QualityAnalyzer, value: string, ctx: AnalyzerContext): AnalyzerResult {
  switch (analyzer) {
    case 'title':
      return analyzeTitle(value, ctx);
    case 'location':
      return analyzeLocation(value, ctx);
    case 'phone':
      return analyzePhone(value, ctx);
    case 'equipment':
      return analyzeEquipment(value, ctx);
    case 'context':
      return analyzeContext(value, ctx);
    case 'description':
      return analyzeDescription(value, ctx);
    case 'tasks':
      return analyzeTasks(value);
    case 'analysis':
      return analyzeAnalysis(value, ctx);
    case 'subject':
      return analyzeSubject(value, ctx);
    case 'freeText':
      return analyzeFreeText(value);
  }
}
