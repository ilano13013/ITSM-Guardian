/**
 * Détection des contenus manifestement insuffisants : champs vides, espaces,
 * ponctuation seule, caractères répétés, valeurs de contournement, textes
 * génériques ou sans signification.
 *
 * Les résultats sont graduels : « insufficient » = certitude raisonnable,
 * « suspicious » = à valider par le technicien (jamais présenté comme certain).
 */
import { normalize, wordCount } from './normalize';

export type QualityLevel = 'empty' | 'insufficient' | 'suspicious' | 'ok';

export interface QualityVerdict {
  level: QualityLevel;
  reasons: string[];
}

/** Valeurs de contournement fréquentes (comparées après normalisation et suppression de la ponctuation finale). */
export const BYPASS_VALUES = new Set([
  'na', 'n/a', 'n.a', 'nc', 'n/c', 'nr', 'rien', 'ras', 'r.a.s', 'aucun', 'aucune', 'neant', 'idem', 'pareil',
  'voir ci-dessus', 'voir ci dessous', 'voir description', 'voir desc', 'cf description', 'cf ticket', 'cf ci-dessus',
  'voir ticket', 'voir pj', 'a completer', 'a definir', 'tbd', 'todo', 'test', 'tests', 'testt', 'essai', 'xxx', 'xx', 'x',
  'ok', 'fait', 'done', 'oui', 'non', 'inconnu', '?', '??', '???', '-', '--', '.', '..', '...', '…', '/', 'null',
  'none', 'nil', 'vide', 'blabla', 'bla', 'bla bla', 'lorem ipsum', 'asdf', 'qsdf', 'azerty', 'qwerty', 'aaa', 'abc',
]);

/** Formulations génériques insuffisantes (descriptions, titres, tâches…). */
export const GENERIC_PHRASES = [
  'ca ne marche pas', 'ca marche pas', 'marche pas', 'ne marche pas', 'ne fonctionne pas', 'fonctionne pas',
  'probleme pc', 'probleme informatique', 'probleme', 'pb', 'pb pc', 'pb informatique', 'bug', 'bug logiciel',
  'souci', 'souci informatique', 'soucis', 'incident', 'demande', 'demande utilisateur', 'merci de traiter',
  'merci de faire le necessaire', 'a traiter', 'a voir', 'voir avec l\'utilisateur', 'appel utilisateur', 'utilisateur en ligne',
  'urgent', 'tres urgent', 'help', 'aide', 'besoin d\'aide', 'probleme logiciel', 'probleme reseau', 'erreur',
  'escalade', 'escalade n2', 'pour n2', 'pour traitement', 'cf appel', 'verifications faites', 'verifs faites',
  'diagnostic fait', 'diagnostic effectue', 'tests effectues', 'tests faits', 'rien a signaler',
];

function stripPunctuation(s: string): string {
  return s.replace(/^[\s.,;:!?…\-_*#"'()[\]]+|[\s.,;:!?…\-_*#"'()[\]]+$/g, '');
}

/** Proportion du caractère le plus fréquent (hors espaces). */
function dominantCharRatio(s: string): number {
  const chars = s.replace(/\s/g, '');
  if (!chars.length) return 1;
  const freq = new Map<string, number>();
  for (const c of chars) freq.set(c, (freq.get(c) ?? 0) + 1);
  return Math.max(...freq.values()) / chars.length;
}

/** Détecte une suite de saisie clavier ou de mots sans voyelles (« qsdfgh », « jkjkjk »). */
function looksLikeGibberish(n: string): boolean {
  const words = n.split(/\s+/).filter((w) => /^[a-z]+$/.test(w) && w.length >= 4);
  if (!words.length) return false;
  const bad = words.filter((w) => {
    const vowels = (w.match(/[aeiouy]/g) ?? []).length;
    const ratio = vowels / w.length;
    const keyboardRun = /(azer|qsdf|wxcv|qwer|asdf|zxcv|uiop|hjkl|jklm|sdfg|dfgh|fghj|ghjk)/.test(w);
    const repeatedPair = /^(..)\1{2,}/.test(w);
    return ratio < 0.15 || keyboardRun || repeatedPair;
  });
  return bad.length / words.length >= 0.5;
}

export function isGenericPhrase(text: string | null | undefined): boolean {
  const n = stripPunctuation(normalize(text)).replace(/[.!]+/g, '').trim();
  return GENERIC_PHRASES.includes(n);
}

export interface QualityOptions {
  /** Nombre minimal de caractères utiles. */
  minLength?: number;
  /** Nombre minimal de mots. */
  minWords?: number;
  /** Valeurs supplémentaires considérées comme valides malgré les heuristiques (ex. « Non applicable » autorisé). */
  allowValues?: string[];
}

/**
 * Évalue la qualité intrinsèque d'un texte libre.
 * Ne juge pas la pertinence métier : seulement la vacuité, le contournement et la généricité.
 */
export function assessText(raw: string | null | undefined, opts: QualityOptions = {}): QualityVerdict {
  const value = raw ?? '';
  const n = normalize(value);
  if (!n) return { level: 'empty', reasons: ['Champ vide ou rempli uniquement d\'espaces.'] };

  if (opts.allowValues?.some((v) => normalize(v) === n)) return { level: 'ok', reasons: [] };

  const reasons: string[] = [];
  const core = stripPunctuation(n);

  if (!/[a-z0-9]/.test(n)) {
    return { level: 'insufficient', reasons: ['Le champ ne contient que de la ponctuation ou des symboles.'] };
  }
  if (BYPASS_VALUES.has(n) || BYPASS_VALUES.has(core)) {
    return { level: 'insufficient', reasons: [`Valeur de contournement détectée (« ${value.trim()} »).`] };
  }
  if (/(.)\1{3,}/.test(n.replace(/\s/g, '')) && dominantCharRatio(n) > 0.5) {
    return { level: 'insufficient', reasons: ['Caractères répétés sans signification.'] };
  }
  if (core.length >= 3 && dominantCharRatio(core) > 0.7) {
    return { level: 'insufficient', reasons: ['Caractères répétés sans signification.'] };
  }
  if (looksLikeGibberish(n)) {
    return { level: 'insufficient', reasons: ['Texte sans signification apparente (saisie aléatoire).'] };
  }
  if (isGenericPhrase(n)) {
    return { level: 'insufficient', reasons: ['Formulation générique ne permettant pas de comprendre la situation.'] };
  }

  const words = n.split(/\s+/);
  const uniqueRatio = new Set(words).size / words.length;
  if (words.length >= 6 && uniqueRatio < 0.35) {
    reasons.push('Nombreuses répétitions de mots.');
  }

  const minLength = opts.minLength ?? 0;
  if (minLength && core.length < minLength) {
    reasons.push(`Contenu trop court (${core.length} caractères, minimum recommandé : ${minLength}).`);
  }
  const minWords = opts.minWords ?? 0;
  if (minWords && wordCount(n) < minWords) {
    reasons.push(`Contenu trop succinct (${wordCount(n)} mot(s), minimum recommandé : ${minWords}).`);
  }

  if (reasons.length) return { level: 'suspicious', reasons };
  return { level: 'ok', reasons: [] };
}
