/**
 * Contrôle des URL autorisées.
 * Les motifs suivent la syntaxe « match pattern » de Chrome : <schéma>://<hôte><chemin>,
 * avec « * » comme joker (ex. https://dmb.easyvista.local/* ou https://*.exemple.fr/itsm/*).
 * Les motifs trop larges (all_urls, joker sur tout hôte) sont refusés.
 */
export function isPatternAcceptable(pattern: string): { ok: boolean; reason?: string } {
  const p = pattern.trim();
  if (!p) return { ok: false, reason: 'Motif vide.' };
  if (p === '<all_urls>') return { ok: false, reason: 'Motif trop large : <all_urls> est interdit.' };
  const m = p.match(/^(https?|\*):\/\/([^/]+)(\/.*)$/);
  if (!m) return { ok: false, reason: 'Format attendu : https://hote/chemin* (chemin obligatoire, au minimum « /* »).' };
  const host = m[2];
  if (host === '*' || /^\*\.?[a-z]{2,}$/i.test(host)) return { ok: false, reason: 'Hôte trop large : préciser le domaine du client.' };
  if (host.includes('*') && !host.startsWith('*.')) return { ok: false, reason: 'Le joker n\'est autorisé qu\'en début d\'hôte (*.domaine).' };
  if (m[1] === 'http' && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    return { ok: true, reason: 'Avertissement : HTTP non chiffré, à réserver aux environnements internes validés.' };
  }
  return { ok: true };
}

function patternToRegex(pattern: string): RegExp | null {
  const m = pattern.trim().match(/^(https?|\*):\/\/([^/]+)(\/.*)$/);
  if (!m) return null;
  const [, scheme, host, path] = m;
  const esc = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const schemeRe = scheme === '*' ? 'https?' : scheme;
  let hostRe: string;
  if (host.startsWith('*.')) hostRe = `(?:[^/]+\\.)?${esc(host.slice(2))}`;
  else hostRe = esc(host);
  const pathRe = path.split('*').map(esc).join('.*');
  return new RegExp(`^${schemeRe}://${hostRe}${pathRe}$`, 'i');
}

export function urlMatchesPattern(url: string, pattern: string): boolean {
  if (!isPatternAcceptable(pattern).ok) return false;
  const re = patternToRegex(pattern);
  if (!re) return false;
  // On ignore le fragment (#…) : les SPA ITSM l'utilisent pour la navigation.
  const clean = url.split('#')[0];
  return re.test(clean);
}

export function urlMatchesAny(url: string, patterns: string[]): boolean {
  return patterns.some((p) => urlMatchesPattern(url, p));
}

/** Convertit un motif en « origin pattern » pour chrome.permissions (même syntaxe). */
export function toOriginPermission(pattern: string): string | null {
  const m = pattern.trim().match(/^(https?|\*):\/\/([^/]+)\//);
  return m ? `${m[1]}://${m[2]}/*` : null;
}
