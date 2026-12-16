import { useEffect, useState, useSyncExternalStore } from 'react';
import type { GuardianController } from '../controller';
import { Panel } from './Panel';
import { BlockModal } from './BlockModal';
import { Toasts } from './Toasts';
import { Picker } from './Picker';

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const fn = () => setDark(mq.matches);
    mq?.addEventListener?.('change', fn);
    return () => mq?.removeEventListener?.('change', fn);
  }, []);
  return dark;
}

export function App({ ctl, host }: { ctl: GuardianController; host: Element }) {
  const state = useSyncExternalStore(ctl.subscribe, ctl.getState);
  const systemDark = useSystemDark();
  const dark = state.settings.theme === 'dark' || (state.settings.theme === 'system' && systemDark);
  const offset = state.settings.panelCollapsed ? 0 : state.settings.panelWidth;

  // Panneau ancré : décale le contenu de la page pour ne pas masquer les fonctions natives.
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.getPropertyValue('margin-right');
    html.style.setProperty('margin-right', `${offset}px`, 'important');
    return () => {
      html.style.setProperty('margin-right', prev);
    };
  }, [offset]);

  return (
    <div className={`ig-root ${dark ? 'dark' : ''}`}>
      <Panel ctl={ctl} state={state} dark={dark} />
      {state.modal && <BlockModal ctl={ctl} state={state} />}
      {state.picker && <Picker ctl={ctl} state={state} host={host} />}
      <Toasts ctl={ctl} state={state} offset={offset} />
    </div>
  );
}
