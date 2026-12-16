/**
 * Service worker ITSM Guardian (Manifest V3).
 *
 * - Initialise le stockage local avec les profils livrés.
 * - Enregistre dynamiquement le content script UNIQUEMENT sur les URL explicitement
 *   configurées dans les profils actifs ET pour lesquelles l'administrateur a accordé
 *   l'autorisation d'hôte (permissions optionnelles, principe du moindre privilège).
 * - Aucune requête réseau : aucune télémétrie, aucun appel externe.
 */
import { KEYS, ensureInitialized, listClients } from '@/storage/store';
import { isPatternAcceptable } from '@/security/urls';

const STATIC_PATTERNS = ['http://127.0.0.1:5175/*', 'http://localhost:5175/*'];
const SCRIPT_PREFIX = 'ig-client-';

async function syncContentScripts(): Promise<void> {
  const clients = await listClients();
  const existing = await chrome.scripting.getRegisteredContentScripts();
  const stale = existing.filter((s) => s.id.startsWith(SCRIPT_PREFIX)).map((s) => s.id);
  if (stale.length) await chrome.scripting.unregisterContentScripts({ ids: stale });

  for (const c of clients) {
    if (!c.enabled) continue;
    const patterns = c.urlPatterns.filter((p) => isPatternAcceptable(p).ok && !STATIC_PATTERNS.includes(p));
    const granted: string[] = [];
    for (const p of patterns) {
      if (await chrome.permissions.contains({ origins: [p] })) granted.push(p);
    }
    if (!granted.length) continue;
    try {
      await chrome.scripting.registerContentScripts([
        { id: SCRIPT_PREFIX + c.id, matches: granted, js: ['content.js'], runAt: 'document_idle', allFrames: false, persistAcrossSessions: true },
      ]);
    } catch (e) {
      console.warn('[ITSM Guardian] Enregistrement du content script impossible', c.code, e);
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureInitialized();
  await syncContentScripts();
});

chrome.runtime.onStartup.addListener(() => void syncContentScripts());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[KEYS.index]) void syncContentScripts();
});

chrome.permissions.onAdded.addListener(() => void syncContentScripts());
chrome.permissions.onRemoved.addListener(() => void syncContentScripts());

chrome.runtime.onMessage.addListener((msg: { type?: string; section?: string }, sender, sendResponse) => {
  // Seuls les messages provenant de cette extension sont traités.
  if (sender.id !== chrome.runtime.id) return;
  if (msg?.type === 'ig:openAdmin') {
    const section = typeof msg.section === 'string' && /^[a-z]+$/.test(msg.section) ? msg.section : 'overview';
    void chrome.tabs.create({ url: chrome.runtime.getURL(`admin.html#${section}`) });
    sendResponse({ ok: true });
  } else if (msg?.type === 'ig:syncScripts') {
    void syncContentScripts().then(() => sendResponse({ ok: true }));
    return true;
  }
  return undefined;
});
