/**
 * Point d'entrée du content script ITSM Guardian.
 *
 * - Ne s'active que si l'URL courante correspond explicitement à un profil client
 *   actif (double contrôle : déclaration d'injection + vérification à l'exécution).
 * - Ne charge que le profil du client correspondant (séparation des clients).
 * - L'interface est isolée dans un Shadow DOM pour ne pas interférer avec l'ITSM.
 */
import { createRoot, type Root } from 'react-dom/client';
import css from '@/styles/tailwind.css?inline';
import { App } from './ui/App';
import { GuardianController } from './controller';
import { KEYS, ensureInitialized, getClient, getSettings, listClients, onStorageChange } from '@/storage/store';
import { urlMatchesAny } from '@/security/urls';
import { createLogger } from '@/logging/logger';

const log = createLogger('bootstrap');

declare global {
  interface Window {
    __ITSM_GUARDIAN__?: { version: string; clientCode: string | null };
  }
}

/** Convertit les rem en px : l'ITSM hôte peut redéfinir la taille de police racine. */
function remToPx(source: string): string {
  return source.replace(/(-?\d*\.?\d+)rem\b/g, (_m, n: string) => `${parseFloat(n) * 16}px`);
}

let controller: GuardianController | null = null;
let root: Root | null = null;
let host: HTMLElement | null = null;

function unmount() {
  controller?.destroy();
  root?.unmount();
  host?.remove();
  controller = null;
  root = null;
  host = null;
  document.documentElement.style.removeProperty('margin-right');
  if (window.__ITSM_GUARDIAN__) window.__ITSM_GUARDIAN__.clientCode = null;
}

async function mount(): Promise<void> {
  await ensureInitialized();
  const index = await listClients();
  const entry = index.find((c) => c.enabled && urlMatchesAny(location.href, c.urlPatterns));
  if (!entry) {
    log.debug('Aucun profil client autorisé pour cette URL : inactif.');
    return;
  }
  const profile = await getClient(entry.id);
  if (!profile || !profile.enabled) return;
  const settings = await getSettings();

  host = document.createElement('itsm-guardian-root');
  host.setAttribute('data-itsm-guardian', profile.code);
  host.style.all = 'initial';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = remToPx(css);
  shadow.appendChild(style);
  const container = document.createElement('div');
  shadow.appendChild(container);
  document.documentElement.appendChild(host);

  controller = new GuardianController(profile, settings, host);
  root = createRoot(container);
  root.render(<App ctl={controller} host={host} />);
  await controller.start();
  window.__ITSM_GUARDIAN__ = { version: '0.1.0', clientCode: profile.code };

  onStorageChange(async (keys) => {
    if (!controller) return;
    if (keys.includes(KEYS.client(profile.id))) {
      const updated = await getClient(profile.id);
      if (!updated || !updated.enabled || !urlMatchesAny(location.href, updated.urlPatterns)) {
        unmount();
        return;
      }
      controller.setProfile(updated);
    }
    if (keys.includes(KEYS.settings)) controller.setSettings(await getSettings());
  });
}

if (window.top === window && !window.__ITSM_GUARDIAN__) {
  window.__ITSM_GUARDIAN__ = { version: '0.1.0', clientCode: null };
  const start = () => mount().catch((e) => log.error(`Initialisation impossible : ${e instanceof Error ? e.message : e}`));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else void start();
}
