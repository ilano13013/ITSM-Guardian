/** Utilitaires de normalisation de texte (français). Aucune dépendance au DOM. */

/** Minuscules, sans accents, apostrophes et espaces normalisés. */
export function normalize(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`´]/g, "'")
    .replace(/\u00a0/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nettoie les espaces superflus en conservant la casse et les accents. */
export function cleanSpaces(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export const STOP_WORDS = new Set(
  (
    "a au aux avec ce ces cet cette dans de des du elle en et eu il ils je la le les leur lui ma mais me meme mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous c d j l m n s t y est sont ete etre avoir a ont fait faire plus tres bien sans sous chez depuis lors car donc puis alors comme si tout tous toute toutes cela ca celui celle ceux leur leurs l'utilisateur utilisateur utilisatrice user merci svp bonjour"
  ).split(/\s+/),
);

/** Découpe en mots significatifs (normalisés, sans mots vides). */
export function tokens(text: string | null | undefined, minLength = 3): string[] {
  return normalize(text)
    .replace(/[^a-z0-9' -]/g, ' ')
    .split(/[\s'-]+/)
    .filter((w) => w.length >= minLength && !STOP_WORDS.has(w));
}

/** Similarité de Jaccard entre deux ensembles de mots significatifs (0-1). */
export function jaccard(a: string | null | undefined, b: string | null | undefined): number {
  const sa = new Set(tokens(a));
  const sb = new Set(tokens(b));
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

/** Construit une RegExp sûre à partir d'un motif configuré (retourne null si invalide). */
export function safeRegex(pattern: string, flags = 'i'): RegExp | null {
  try {
    const cleanFlags = flags.replace(/[^gimsuy]/g, '').replace(/g/g, '');
    return new RegExp(pattern, cleanFlags);
  } catch {
    return null;
  }
}

/** Teste un motif (regex) sur la version normalisée du texte (sans accents). */
export function matchesNormalized(text: string | null | undefined, pattern: string): boolean {
  const re = safeRegex(normalize(pattern), 'i');
  if (!re) return false;
  return re.test(normalize(text));
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function wordCount(text: string | null | undefined): number {
  return normalize(text).split(/\s+/).filter((w) => /[a-z0-9]/.test(w)).length;
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max - 1) + '…';
}
