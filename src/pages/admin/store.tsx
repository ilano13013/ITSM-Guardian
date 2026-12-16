/** État partagé de la console d'administration (client sélectionné, brouillon, sauvegarde). */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ClientProfile } from '@/core/types';
import { ensureInitialized, getClient, getSettings, listClients, onStorageChange, saveClient, saveSettings, type ClientIndexEntry, type Settings } from '@/storage/store';
import { addAudit } from '@/stats/audit';

interface AdminState {
  clients: ClientIndexEntry[];
  selectedId: string | null;
  profile: ClientProfile | null;
  settings: Settings | null;
  select(id: string): void;
  reload(): Promise<void>;
  save(next: ClientProfile, label: string): Promise<boolean>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  notice: { tone: 'success' | 'error'; text: string } | null;
  notify(tone: 'success' | 'error', text: string): void;
}

const Ctx = createContext<AdminState | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<ClientIndexEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem('ig.admin.selected'));
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notice, setNotice] = useState<AdminState['notice']>(null);

  const notify = useCallback((tone: 'success' | 'error', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), tone === 'error' ? 9000 : 4000);
  }, []);

  const reload = useCallback(async () => {
    await ensureInitialized();
    const list = await listClients();
    setClients(list);
    setSettings(await getSettings());
    const id = selectedId && list.some((c) => c.id === selectedId) ? selectedId : list[0]?.id ?? null;
    setSelectedId(id);
    setProfile(id ? await getClient(id) : null);
  }, [selectedId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => onStorageChange(() => void reload()), [reload]);

  const select = (id: string) => {
    localStorage.setItem('ig.admin.selected', id);
    setSelectedId(id);
  };

  const save = async (next: ClientProfile, label: string) => {
    try {
      const saved = await saveClient(next, label);
      await addAudit(saved.id, { client: saved.code, type: 'config', details: `${label} (v${saved.version})` }, saved.retention.auditDays);
      setProfile(saved);
      setClients(await listClients());
      notify('success', `${label} — enregistré (version ${saved.version}).`);
      return true;
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  const updateSettings = async (patch: Partial<Settings>) => setSettings(await saveSettings(patch));

  return <Ctx.Provider value={{ clients, selectedId, profile, settings, select, reload, save, updateSettings, notice, notify }}>{children}</Ctx.Provider>;
}

export function useAdmin(): AdminState {
  const c = useContext(Ctx);
  if (!c) throw new Error('AdminProvider manquant');
  return c;
}

/** Utilitaires d'édition de listes textuelles (une valeur par ligne). */
export const toLines = (a: string[]) => a.join('\n');
export const fromLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
export const toCsvList = (a: string[]) => a.join(', ');
export const fromCsvList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function download(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 5 * 1024 * 1024) return reject(new Error('Fichier trop volumineux (5 Mo maximum).'));
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error);
    r.readAsText(file, 'utf-8');
  });
}

/** Analyse CSV minimale (séparateur ; ou ,, guillemets doubles). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const sep = (clean.split('\n')[0].match(/;/g)?.length ?? 0) >= (clean.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (q) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c));
}
