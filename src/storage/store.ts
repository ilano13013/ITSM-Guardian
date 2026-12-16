/**
 * Gestionnaire de stockage local.
 *
 * - Utilise chrome.storage.local dans l'extension, un stockage mémoire ailleurs (tests).
 * - Séparation stricte des clients : chaque profil, ses versions, ses statistiques,
 *   son journal d'audit et ses diagnostics sont stockés sous des clés distinctes.
 *   Le content script ne charge que le profil correspondant à l'URL courante.
 * - Toute lecture de profil est validée par schéma (Zod).
 */
import { ClientProfileSchema, type ClientProfile } from '@/core/types';
import { DEFAULT_PROFILES } from '@/clients';
import { deepSanitize } from '@/security/sanitize';
import { randomId } from '@/security/hash';

export interface KeyValueBackend {
  get(keys: string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

class MemoryBackend implements KeyValueBackend {
  data = new Map<string, unknown>();
  async get(keys: string[] | null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of this.data) if (!keys || keys.includes(k)) out[k] = structuredClone(v);
    return out;
  }
  async set(items: Record<string, unknown>) {
    for (const [k, v] of Object.entries(items)) this.data.set(k, structuredClone(v));
  }
  async remove(keys: string[]) {
    for (const k of keys) this.data.delete(k);
  }
}

class ChromeBackend implements KeyValueBackend {
  async get(keys: string[] | null) {
    return chrome.storage.local.get(keys ?? null) as Promise<Record<string, unknown>>;
  }
  async set(items: Record<string, unknown>) {
    await chrome.storage.local.set(items);
  }
  async remove(keys: string[]) {
    await chrome.storage.local.remove(keys);
  }
}

function detectBackend(): KeyValueBackend {
  if (typeof chrome !== 'undefined' && chrome?.storage?.local) return new ChromeBackend();
  return new MemoryBackend();
}

let backend: KeyValueBackend = detectBackend();

/** Pour les tests : remplace le backend. */
export function setBackend(b: KeyValueBackend | 'memory'): KeyValueBackend {
  backend = b === 'memory' ? new MemoryBackend() : b;
  return backend;
}

export const KEYS = {
  index: 'ig.clientIndex',
  settings: 'ig.settings',
  client: (id: string) => `ig.client.${id}`,
  versions: (id: string) => `ig.versions.${id}`,
  stats: (id: string) => `ig.stats.${id}`,
  audit: (id: string) => `ig.audit.${id}`,
  diagnostics: (id: string) => `ig.diagnostics.${id}`,
  salt: 'ig.salt',
};

export interface ClientIndexEntry {
  id: string;
  code: string;
  name: string;
  itsm: ClientProfile['itsm'];
  enabled: boolean;
  status: ClientProfile['status'];
  urlPatterns: string[];
  version: number;
  updatedAt: string;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  /** Affiche les outils de configuration (association visuelle, diagnostic) dans le panneau. */
  adminMode: boolean;
  /** Ne conserve aucune statistique si désactivé. */
  statsEnabled: boolean;
  panelWidth: number;
  panelCollapsed: boolean;
  initializedAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  adminMode: false,
  statsEnabled: true,
  panelWidth: 380,
  panelCollapsed: false,
  initializedAt: '',
};

function indexEntry(p: ClientProfile): ClientIndexEntry {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    itsm: p.itsm,
    enabled: p.enabled,
    status: p.status,
    urlPatterns: p.urlPatterns,
    version: p.version,
    updatedAt: p.updatedAt,
  };
}

/** Initialise le stockage avec les profils livrés (une seule fois). */
export async function ensureInitialized(): Promise<void> {
  const r = await backend.get([KEYS.index, KEYS.settings, KEYS.salt]);
  if (!r[KEYS.index]) {
    const items: Record<string, unknown> = { [KEYS.index]: DEFAULT_PROFILES.map(indexEntry) };
    for (const p of DEFAULT_PROFILES) items[KEYS.client(p.id)] = p;
    await backend.set(items);
  }
  if (!r[KEYS.settings]) await backend.set({ [KEYS.settings]: { ...DEFAULT_SETTINGS, initializedAt: new Date().toISOString() } });
  if (!r[KEYS.salt]) await backend.set({ [KEYS.salt]: randomId(16) });
}

export async function getSalt(): Promise<string> {
  const r = await backend.get([KEYS.salt]);
  return (r[KEYS.salt] as string) ?? '';
}

export async function getSettings(): Promise<Settings> {
  const r = await backend.get([KEYS.settings]);
  return { ...DEFAULT_SETTINGS, ...((r[KEYS.settings] as Partial<Settings>) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await backend.set({ [KEYS.settings]: next });
  return next;
}

export async function listClients(): Promise<ClientIndexEntry[]> {
  const r = await backend.get([KEYS.index]);
  return (r[KEYS.index] as ClientIndexEntry[]) ?? [];
}

export async function getClient(id: string): Promise<ClientProfile | null> {
  const r = await backend.get([KEYS.client(id)]);
  const raw = r[KEYS.client(id)];
  if (!raw) return null;
  const parsed = ClientProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export interface VersionEntry {
  version: number;
  savedAt: string;
  label: string;
  profile: ClientProfile;
}

/**
 * Enregistre un profil (validation + assainissement) et archive la version précédente.
 * Retourne le profil enregistré ou lève une erreur de validation lisible.
 */
export async function saveClient(input: unknown, label = 'Modification'): Promise<ClientProfile> {
  const parsed = ClientProfileSchema.safeParse(deepSanitize(input));
  if (!parsed.success) {
    throw new Error('Configuration invalide : ' + parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')} — ${i.message}`).join(' ; '));
  }
  const profile = parsed.data;
  const previous = await getClient(profile.id);
  const next: ClientProfile = {
    ...profile,
    version: previous ? previous.version + 1 : profile.version,
    updatedAt: new Date().toISOString(),
  };
  const index = await listClients();
  const others = index.filter((e) => e.id !== next.id);
  if (others.some((e) => e.code === next.code)) throw new Error(`Le code client ${next.code} est déjà utilisé.`);
  const items: Record<string, unknown> = {
    [KEYS.client(next.id)]: next,
    [KEYS.index]: [...others, indexEntry(next)].sort((a, b) => a.name.localeCompare(b.name)),
  };
  if (previous) {
    const versions = await getVersions(next.id);
    versions.unshift({ version: previous.version, savedAt: new Date().toISOString(), label, profile: previous });
    items[KEYS.versions(next.id)] = versions.slice(0, 30);
  }
  await backend.set(items);
  return next;
}

export async function getVersions(id: string): Promise<VersionEntry[]> {
  const r = await backend.get([KEYS.versions(id)]);
  return (r[KEYS.versions(id)] as VersionEntry[]) ?? [];
}

export async function restoreVersion(id: string, version: number): Promise<ClientProfile> {
  const v = (await getVersions(id)).find((x) => x.version === version);
  if (!v) throw new Error('Version introuvable.');
  return saveClient(v.profile, `Restauration de la version ${version}`);
}

export async function deleteClient(id: string): Promise<void> {
  const index = await listClients();
  await backend.set({ [KEYS.index]: index.filter((e) => e.id !== id) });
  await backend.remove([KEYS.client(id), KEYS.versions(id), KEYS.stats(id), KEYS.audit(id), KEYS.diagnostics(id)]);
}

/** Lecture/écriture de collections par client (statistiques, audit, diagnostics). */
export async function readList<T>(key: string): Promise<T[]> {
  const r = await backend.get([key]);
  return (r[key] as T[]) ?? [];
}

export async function writeList<T>(key: string, list: T[]): Promise<void> {
  await backend.set({ [key]: list });
}

export async function readValue<T>(key: string): Promise<T | null> {
  const r = await backend.get([key]);
  return (r[key] as T) ?? null;
}

export async function writeValue<T>(key: string, value: T): Promise<void> {
  await backend.set({ [key]: value });
}

/** Purge l'ensemble des données locales collectées (statistiques, audit, diagnostics), sans toucher aux profils. */
export async function purgeCollectedData(clientId?: string): Promise<void> {
  const ids = clientId ? [clientId] : (await listClients()).map((c) => c.id);
  await backend.remove(ids.flatMap((id) => [KEYS.stats(id), KEYS.audit(id), KEYS.diagnostics(id)]));
}

/** Réinitialisation complète (profils livrés par défaut). */
export async function factoryReset(): Promise<void> {
  const all = await backend.get(null);
  await backend.remove(Object.keys(all).filter((k) => k.startsWith('ig.')));
  await ensureInitialized();
}

export function onStorageChange(cb: (keys: string[]) => void): () => void {
  if (typeof chrome === 'undefined' || !chrome?.storage?.onChanged) return () => {};
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local') cb(Object.keys(changes));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
