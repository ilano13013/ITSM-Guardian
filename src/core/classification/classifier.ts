/**
 * Moteur de classification Incident / Demande.
 *
 * Moteur heuristique local (règles + analyse contextuelle) : ce n'est PAS une
 * intelligence artificielle générative. L'indicateur de confiance est un score
 * heuristique et non une probabilité statistiquement validée.
 *
 * Principes (ITIL) :
 *  - Incident : interruption non planifiée ou dégradation d'un service existant.
 *  - Demande : besoin de service, d'information, d'accès, de matériel ou de prestation.
 *
 * L'analyse ne se limite pas aux mots-clés : elle tient compte des marqueurs
 * d'antériorité (« ne … plus », « fonctionnait », « habituellement »), de nouveauté
 * (« jamais utilisé », « nouveau »), et des combinaisons contradictoires
 * (« installer … car ne fonctionne plus »).
 */
import type { Category, ClassificationResult, ClassificationSignal, TicketType } from '../types';
import { normalize, safeRegex } from '../text/normalize';

export interface ClassificationInput {
  title?: string | null;
  description?: string | null;
  context?: string | null;
  subject?: string | null;
  tasks?: string | null;
  analysis?: string | null;
  category?: string | null;
  subcategory?: string | null;
}

export interface ClassifierOptions {
  extraSignals?: ClassificationSignal[];
  categories?: Category[];
}

interface Signal {
  re: RegExp;
  type: TicketType;
  weight: number;
  label: string;
  /** Les signaux portés par la description comptent davantage. */
}

/** Signaux génériques (texte normalisé : minuscules, sans accents). */
const BASE_SIGNALS: Signal[] = [
  // --- Incident : perte d'un fonctionnement existant ---
  { re: /\b(ne|n')\s*(?:\w+\s+){0,2}(fonctionne|marche|demarre|repond|s'ouvre|s'allume|imprime|synchronise|charge)\s+plus\b/, type: 'INCIDENT', weight: 4, label: 'Perte d\'un fonctionnement existant (« ne … plus »)' },
  { re: /\b(ne|n')?\s*(parvien[st]?|arrive[s]?|reussi[st]?|peu[tx])\s+plus\b/, type: 'INCIDENT', weight: 4, label: 'Action auparavant possible devenue impossible (« ne parvient plus »)' },
  { re: /\b(marche|fonctionne)\s+(pas|plus)\b/, type: 'INCIDENT', weight: 3, label: 'Dysfonctionnement signalé' },
  { re: /\b(plus|pas)\s+(d')?acces\b/, type: 'INCIDENT', weight: 2, label: 'Perte d\'accès' },
  { re: /\bfonctionnai(t|ent)\b|\bmarchai(t|ent)\b|\bavant (ca|cela) (marchait|fonctionnait)\b/, type: 'INCIDENT', weight: 3, label: 'Le service fonctionnait auparavant' },
  { re: /\b(habituellement|d'habitude|quotidiennement|tous les jours|utilise(e|es|s)? (quotidiennement|tous les jours|chaque jour|habituellement))\b/, type: 'INCIDENT', weight: 2, label: 'Usage habituel d\'un service existant' },
  { re: /\b(message d'erreur|code d'erreur|erreur|error|exception|ecran bleu|bsod)\b/, type: 'INCIDENT', weight: 3, label: 'Message ou code d\'erreur' },
  { re: /\b(pannes?|hs|hors service|plantages?|plante|crash|freeze|figee?s?|bloquee?s?|gelee?s?)\b/, type: 'INCIDENT', weight: 3, label: 'Panne ou blocage' },
  { re: /\b(impossible|n'arrive pas|ne parvient pas|echec|echoue)\b/, type: 'INCIDENT', weight: 2, label: 'Impossibilité d\'utiliser un service' },
  { re: /\b(inaccessibles?|indisponibles?|coupures?|coupee?s?|interrompue?s?|interruptions?|deconnectee?s?|deconnexions?)\b/, type: 'INCIDENT', weight: 3, label: 'Service indisponible ou interrompu' },
  { re: /\b(lente?s?|lenteurs?|degradee?s?|degradation|ralentie?s?)\b/, type: 'INCIDENT', weight: 2, label: 'Dégradation de service' },
  { re: /\b(dysfonctionnements?|anomalies?|bugs?|defaillances?|defectueu(x|se)|cassee?s?)\b/, type: 'INCIDENT', weight: 3, label: 'Dysfonctionnement' },
  { re: /\bdepuis (ce matin|hier|ce midi|cet apres-midi|lundi|mardi|mercredi|jeudi|vendredi|la mise a jour|le redemarrage|\d)/, type: 'INCIDENT', weight: 1.5, label: 'Apparition datée d\'un problème' },
  { re: /\b(persiste|toujours le meme probleme|le probleme revient|intermittent)\b/, type: 'INCIDENT', weight: 2, label: 'Problème persistant ou récurrent' },

  // --- Demande : besoin de service, d'accès, de matériel, d'information ---
  { re: /\b(souhaite|souhaiterait|voudrait|veut|desire|aimerait)\b/, type: 'DEMANDE', weight: 2.5, label: 'Expression d\'un besoin (« souhaite »)' },
  { re: /\b(demande (de|d'|un|une)|sollicite|besoin d'un|besoin d'une|a besoin de)\b/, type: 'DEMANDE', weight: 2.5, label: 'Sollicitation explicite' },
  { re: /\b(nouvel|nouvelle|nouveau|nouveaux|supplementaire|additionnel)\b/, type: 'DEMANDE', weight: 2, label: 'Élément nouveau ou supplémentaire' },
  { re: /\b(jamais (utilise|eu|installe|eu acces|ete)|pas encore (acces|installe)|n'a jamais)\b/, type: 'DEMANDE', weight: 4, label: 'Service jamais utilisé auparavant' },
  { re: /\b(installer|installation|deployer|deploiement)\b/, type: 'DEMANDE', weight: 2, label: 'Installation demandée' },
  { re: /\b(creer|creation|ouvrir un compte|ouverture de compte)\b/, type: 'DEMANDE', weight: 3, label: 'Création demandée' },
  { re: /\b(ajout|ajouter|integrer|attribuer|attribution|octroyer|donner (les )?droits?|habilitation)\b/, type: 'DEMANDE', weight: 2.5, label: 'Ajout ou attribution de droits' },
  { re: /\b(licence|abonnement)\b/, type: 'DEMANDE', weight: 1.5, label: 'Licence ou abonnement' },
  { re: /\b(commande|commander|fournir|mise a disposition|preter|pret de)\b/, type: 'DEMANDE', weight: 2.5, label: 'Demande de matériel ou de prestation' },
  { re: /\b(information|renseignement|savoir comment|comment faire|question sur)\b/, type: 'DEMANDE', weight: 2.5, label: 'Demande d\'information' },
  { re: /\b(arrivee|nouvel arrivant|depart|mutation|changement de poste)\b/, type: 'DEMANDE', weight: 2.5, label: 'Mouvement de personnel' },
  { re: /\b(configurer|parametrer|mettre en place)\b/, type: 'DEMANDE', weight: 1.5, label: 'Configuration demandée' },
  { re: /\bgroupe (ad|active directory)\b|\bliste de diffusion\b|\bboite partagee\b/, type: 'DEMANDE', weight: 1.5, label: 'Gestion de groupes ou de ressources partagées' },
];

/** Combinaison « installation/réinstallation » + « ne fonctionne plus » : classification ambiguë. */
const INSTALL_RE = /\b(installer|installation|reinstaller|reinstallation)\b/;
const MALFUNCTION_RE = /\b(ne|n')\s*(?:\w+\s+){0,2}(fonctionne|marche)\s+plus\b|\b(marche|fonctionne) (pas|plus)\b|\bplante\b|\berreur\b/;
const ACCESS_RE = /\bacce(s|der)\b/;

function weightFor(source: keyof ClassificationInput): number {
  switch (source) {
    case 'description':
      return 1;
    case 'title':
    case 'context':
      return 0.8;
    case 'subject':
      return 0.6;
    case 'analysis':
    case 'tasks':
      return 0.4;
    default:
      return 0.5;
  }
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

export function classifyTicket(input: ClassificationInput, opts: ClassifierOptions = {}): ClassificationResult {
  const sources: (keyof ClassificationInput)[] = ['description', 'title', 'context', 'subject', 'tasks', 'analysis'];
  const signals: Signal[] = [...BASE_SIGNALS];
  for (const s of opts.extraSignals ?? []) {
    const re = safeRegex(normalize(s.pattern), 'i');
    if (re) signals.push({ re, type: s.type, weight: s.weight, label: s.label });
  }

  let incident = 0;
  let request = 0;
  const hits = new Map<string, { label: string; type: TicketType; weight: number }>();

  for (const src of sources) {
    const text = normalize(input[src]);
    if (!text) continue;
    const factor = weightFor(src);
    for (const s of signals) {
      if (s.re.test(text)) {
        const w = s.weight * factor;
        if (s.type === 'INCIDENT') incident += w;
        else request += w;
        const prev = hits.get(s.label);
        if (!prev || prev.weight < w) hits.set(s.label, { label: s.label, type: s.type, weight: round(w) });
      }
    }
  }

  // Indication apportée par la catégorie, si le référentiel client la qualifie.
  const justification: string[] = [];
  if (input.category && opts.categories?.length) {
    const cat = opts.categories.find((c) => normalize(c.name) === normalize(input.category));
    if (cat?.expectedType) {
      if (cat.expectedType === 'INCIDENT') incident += 1.5;
      else request += 1.5;
      hits.set('Catégorie', { label: `Catégorie « ${cat.name} » associée au type ${cat.expectedType === 'INCIDENT' ? 'Incident' : 'Demande'}`, type: cat.expectedType, weight: 1.5 });
    }
  }

  const desc = normalize([input.description, input.title, input.context].filter(Boolean).join(' . '));
  const missingInfo: string[] = [];
  const questions: string[] = [];

  // Cas ambigu : demande d'installation motivée par un dysfonctionnement.
  const installAndBroken = INSTALL_RE.test(desc) && MALFUNCTION_RE.test(desc);
  // Cas ambigu : accès sans indication d'antériorité ni de nouveauté.
  const accessUnclear =
    ACCESS_RE.test(desc) &&
    !/\bplus\b|\bjamais\b|\bfonctionnai|\bhabituel|\bquotidien|\bnouvel|\bnouveau|\bsouhaite|\bdemande\b/.test(desc);

  const total = incident + request;
  const diff = Math.abs(incident - request);
  let recommended: ClassificationResult['recommended'];
  let confidence: number;

  if (!desc || total < 1.5) {
    recommended = 'INDETERMINE';
    confidence = 0;
    justification.push('Les informations saisies ne contiennent pas suffisamment d\'éléments pour distinguer un incident d\'une demande.');
    missingInfo.push('Description du besoin ou du dysfonctionnement');
    questions.push('L\'utilisateur signale-t-il un service qui ne fonctionne plus, ou exprime-t-il un nouveau besoin ?');
  } else if (installAndBroken) {
    recommended = 'INDETERMINE';
    confidence = Math.min(40, Math.round((diff / total) * 100));
    justification.push('La demande d\'installation est motivée par un dysfonctionnement : il peut s\'agir d\'une réinstallation corrective (incident) ou d\'une nouvelle installation (demande).');
    missingInfo.push('Antériorité de l\'installation du logiciel');
    questions.push('Le logiciel était-il déjà installé et fonctionnel sur le poste ?');
  } else if (diff / total < 0.25 || diff < 1.5) {
    recommended = 'INDETERMINE';
    confidence = Math.round((diff / total) * 100);
    justification.push('Des indices contradictoires de demande et d\'incident sont présents.');
    questions.push('Le service concerné fonctionnait-il auparavant pour cet utilisateur ?');
    questions.push('S\'agit-il d\'un nouveau besoin (accès, matériel, logiciel, information) ?');
  } else {
    recommended = incident > request ? 'INCIDENT' : 'DEMANDE';
    // Score heuristique : écart relatif pondéré par la quantité d'indices.
    const strength = Math.min(1, total / 8);
    confidence = Math.round(Math.min(95, (diff / total) * 70 + strength * 30));
  }

  if (accessUnclear && recommended !== 'INCIDENT') {
    questions.push('L\'utilisateur disposait-il déjà de cet accès auparavant ?');
    if (recommended === 'DEMANDE') confidence = Math.min(confidence, 60);
  }

  const sorted = [...hits.values()].sort((a, b) => b.weight - a.weight);
  if (recommended !== 'INDETERMINE') {
    const mainType = recommended === 'INCIDENT' ? 'INCIDENT' : 'DEMANDE';
    const supporting = sorted.filter((h) => h.type === mainType).slice(0, 3);
    if (recommended === 'INCIDENT') {
      justification.push('Le ticket décrit l\'interruption ou la dégradation d\'un service existant.');
    } else {
      justification.push('Le ticket exprime un besoin de service, d\'accès, de matériel ou d\'information sans signaler de dysfonctionnement existant.');
    }
    for (const s of supporting) justification.push(`Indice : ${s.label}.`);
    const contra = sorted.filter((h) => h.type !== mainType).slice(0, 2);
    for (const s of contra) justification.push(`Indice contraire relevé : ${s.label}.`);
  }

  if (recommended === 'INCIDENT') {
    if (!/\bdepuis\b|\bce matin\b|\bhier\b|\b\d{1,2}[h:/]\d{0,2}/.test(desc)) {
      missingInfo.push('Date ou moment d\'apparition du problème');
      questions.push('Depuis quand le problème est-il présent ?');
    }
    if (!/\bfonctionnai|\bhabituel|\bquotidien|\bplus\b/.test(desc)) {
      questions.push('Le service fonctionnait-il normalement auparavant ?');
    }
  }

  return {
    recommended,
    confidence: Math.max(0, Math.min(100, confidence)),
    justification,
    missingInfo,
    questions: [...new Set(questions)],
    scores: { incident: round(incident), request: round(request) },
    signals: sorted,
  };
}

export function typeLabel(t: ClassificationResult['recommended'] | TicketType | null | undefined): string {
  if (t === 'INCIDENT') return 'Incident';
  if (t === 'DEMANDE') return 'Demande';
  if (t === 'INDETERMINE') return 'Indéterminé';
  return 'Non détecté';
}
