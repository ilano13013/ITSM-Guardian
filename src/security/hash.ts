/**
 * Pseudonymisation des références de ticket pour les statistiques locales.
 * Le hachage (SHA-256 tronqué, sel local aléatoire) permet de relier les tentatives
 * successives d'un même ticket sans conserver son numéro.
 */
export async function pseudonymize(value: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${value}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomId(bytes = 12): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}
