/**
 * Journal d'audit local (dérogations, changements de mode, actions administratives).
 *
 * Limite du MVP : les noms déclarés (Team Leader, manager) ne sont PAS authentifiés.
 * Une validation managériale sécurisée nécessite un backend authentifié (Entra ID).
 */
import { KEYS, readList, writeList } from '@/storage/store';
import { randomId } from '@/security/hash';

export interface AuditEntry {
  id: string;
  ts: string;
  client: string;
  type: 'derogation' | 'config' | 'mode' | 'purge' | 'import' | 'restore';
  /** Référence pseudonymisée du ticket, le cas échéant. */
  ticket?: string;
  reason?: string;
  justification?: string;
  declaredBy?: string;
  expiresAt?: string;
  details?: string;
}

export async function addAudit(clientId: string, entry: Omit<AuditEntry, 'id' | 'ts'>, retentionDays = 180): Promise<AuditEntry> {
  const key = KEYS.audit(clientId);
  const list = await readList<AuditEntry>(key);
  const cutoff = Date.now() - retentionDays * 86400000;
  const full: AuditEntry = { id: randomId(6), ts: new Date().toISOString(), ...entry };
  const kept = list.filter((e) => Date.parse(e.ts) >= cutoff);
  kept.push(full);
  await writeList(key, kept.slice(-5000));
  return full;
}

export async function getAudit(clientId: string): Promise<AuditEntry[]> {
  return readList<AuditEntry>(KEYS.audit(clientId));
}

/** Dérogation active (non expirée) pour un ticket pseudonymisé. */
export function activeDerogation(entries: AuditEntry[], ticket: string, now = Date.now()): AuditEntry | undefined {
  return entries.find((e) => e.type === 'derogation' && e.ticket === ticket && e.expiresAt && Date.parse(e.expiresAt) > now);
}
