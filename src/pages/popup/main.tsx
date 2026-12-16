import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { BarChart3, Settings, ShieldCheck } from 'lucide-react';
import '@/styles/tailwind.css';
import { Wordmark } from '@/ui/Logo';
import { Button } from '@/ui/kit';
import { ensureInitialized, getClient, listClients, type ClientIndexEntry } from '@/storage/store';
import { urlMatchesAny } from '@/security/urls';

function Popup() {
  const [clients, setClients] = useState<ClientIndexEntry[]>([]);
  const [active, setActive] = useState<ClientIndexEntry | null>(null);
  const [mode, setMode] = useState<string>('');

  useEffect(() => {
    void (async () => {
      await ensureInitialized();
      const list = await listClients();
      setClients(list);
      // L'URL de l'onglet actif n'est lisible que si l'hôte est autorisé : sinon aucun client n'est affiché.
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url ?? '';
      const match = list.find((c) => c.enabled && url && urlMatchesAny(url, c.urlPatterns)) ?? null;
      setActive(match);
      if (match) setMode((await getClient(match.id))?.enforcementMode ?? '');
    })();
  }, []);

  const open = (section: string) => {
    void chrome.tabs.create({ url: chrome.runtime.getURL(`admin.html#${section}`) });
    window.close();
  };

  return (
    <div className="w-80 space-y-3 bg-white p-4 text-night-900">
      <Wordmark />
      <div className="rounded-lg border border-slate-200 p-3 text-sm">
        {active ? (
          <>
            <div className="flex items-center gap-2 font-semibold text-ok-700">
              <ShieldCheck size={16} /> Actif sur cette page
            </div>
            <div className="mt-1 text-slate-600">
              Client : <strong>{active.name}</strong> ({active.code})
            </div>
            <div className="text-slate-600">Mode : {mode === 'blocking' ? 'Blocage' : 'Observation'}</div>
          </>
        ) : (
          <div className="text-slate-600">Inactif sur cette page : l'URL ne correspond à aucun client autorisé.</div>
        )}
      </div>
      <div className="text-xs text-slate-500">{clients.length} client(s) configuré(s) · données stockées localement</div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" onClick={() => open('overview')}>
          <Settings size={14} /> Console
        </Button>
        <Button onClick={() => open('dashboard')}>
          <BarChart3 size={14} /> Dashboard
        </Button>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Popup />);
