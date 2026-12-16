/**
 * Protection contre les injections.
 *
 * - Les interfaces React échappent systématiquement le texte (aucun dangerouslySetInnerHTML).
 * - Le contenu des tickets est traité comme une donnée non fiable : il n'est jamais
 *   interprété comme du HTML, du code ou des instructions (y compris pour un futur modèle IA).
 * - Les configurations importées sont validées par schéma (Zod) puis assainies ici.
 */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function stripControlChars(s: string): string {
  return s.replace(CONTROL_CHARS, '');
}

/** Supprime toute balise HTML d'une chaîne destinée à être affichée comme texte. */
export function plainText(s: string): string {
  return stripControlChars(s.replace(/<[^>]*>/g, ''));
}

/** Assainit récursivement les chaînes d'un objet importé (balises <script>, gestionnaires on*=, javascript:). */
export function deepSanitize<T>(value: T): T {
  if (typeof value === 'string') {
    return stripControlChars(value)
      .replace(/<\s*\/?\s*(script|iframe|object|embed|style|link|meta)[^>]*>/gi, '')
      .replace(/\bon[a-z]+\s*=/gi, '')
      .replace(/javascript\s*:/gi, '') as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => deepSanitize(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = deepSanitize(v);
    }
    return out as T;
  }
  return value;
}

/** Délimite un contenu de ticket destiné à un éventuel modèle de langage local (jamais des instructions). */
export function asUntrustedData(label: string, content: string): string {
  const safe = stripControlChars(content).replace(/<\/?untrusted[^>]*>/gi, '');
  return `<untrusted field="${label.replace(/[^a-zA-Z]/g, '')}">\n${safe}\n</untrusted>`;
}
