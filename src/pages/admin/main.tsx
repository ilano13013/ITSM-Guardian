import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import {
  BarChart3, BookOpen, Building2, FileClock, Info, LayoutDashboard, ListChecks, Moon, MonitorCog, ShieldHalf, Sun,
} from 'lucide-react';
import '@/styles/tailwind.css';
import { Wordmark } from '@/ui/Logo';
import { cx } from '@/ui/kit';
import { AdminProvider, useAdmin } from './store';
import { Overview } from './sections/Overview';
import { Clients } from './sections/Clients';
import { ItsmConfig } from './sections/ItsmConfig';
import { Rules } from './sections/Rules';
import { Guidelines } from './sections/Guidelines';
import { Dashboard } from './sections/Dashboard';
import { AuditVersions } from './sections/AuditVersions';
import { Security } from './sections/Security';
import { About } from './sections/About';

const SECTIONS = [
  { id: 'overview', label: "Vue d'ensemble", icon: LayoutDashboard, el: Overview },
  { id: 'clients', label: 'Clients', icon: Building2, el: Clients },
  { id: 'itsm', label: 'Configuration ITSM', icon: MonitorCog, el: ItsmConfig },
  { id: 'rules', label: 'Règles', icon: ListChecks, el: Rules },
  { id: 'guidelines', label: 'Consignes', icon: BookOpen, el: Guidelines },
  { id: 'dashboard', label: 'Dashboard qualité', icon: BarChart3, el: Dashboard },
  { id: 'audit', label: 'Journal & versions', icon: FileClock, el: AuditVersions },
  { id: 'security', label: 'Sécurité & données', icon: ShieldHalf, el: Security },
  { id: 'about', label: 'Limites & à propos', icon: Info, el: About },
] as const;

function useHash(): [string, (s: string) => void] {
  const [h, setH] = useState(() => location.hash.slice(1) || 'overview');
  useEffect(() => {
    const fn = () => setH(location.hash.slice(1) || 'overview');
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  return [h, (s) => (location.hash = s)];
}

function Shell() {
  const { clients, selectedId, select, profile, settings, updateSettings, notice } = useAdmin();
  const [section, setSection] = useHash();
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const dark = settings?.theme === 'dark' || (settings?.theme === 'system' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', !!dark);
  }, [dark]);

  const Section = current.el;
  return (
    <div className="flex min-h-screen text-night-900 dark:text-slate-100">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-night-900 text-white">
        <div className="px-4 py-4">
          <Wordmark inverted />
        </div>
        <div className="px-3 pb-3">
          <label className="text-[11px] uppercase tracking-wide text-electric-200/70" htmlFor="client-select">Client</label>
          <select
            id="client-select"
            className="mt-1 w-full rounded-md border border-night-600 bg-night-800 px-2 py-1.5 text-sm text-white"
            value={selectedId ?? ''}
            onChange={(e) => select(e.target.value)}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
        <nav className="flex-1 space-y-0.5 px-2">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              className={cx('flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm', s.id === current.id ? 'bg-electric-500 text-white' : 'text-slate-300 hover:bg-night-800 hover:text-white')}
              aria-current={s.id === current.id ? 'page' : undefined}
            >
              <s.icon size={16} />
              {s.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center justify-between border-t border-night-700 px-4 py-3 text-[11px] text-slate-400">
          <span>v0.1.0 · MVP local</span>
          <button
            onClick={() => void updateSettings({ theme: dark ? 'light' : 'dark' })}
            className="rounded p-1 hover:bg-night-700"
            aria-label={dark ? 'Mode clair' : 'Mode sombre'}
          >
            {dark ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-slate-50 dark:bg-night-950">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-8 py-4 backdrop-blur dark:border-night-700 dark:bg-night-900/90">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{current.label}</h1>
            {profile && (
              <p className="text-sm text-slate-500">
                {profile.name} · {profile.code} · {profile.itsm === 'easyvista' ? 'EasyVista' : profile.itsm} · version {profile.version} ·{' '}
                <span className={profile.enforcementMode === 'blocking' ? 'font-medium text-block-600' : 'font-medium text-warn-600'}>
                  {profile.enforcementMode === 'blocking' ? 'Mode blocage' : 'Mode observation'}
                </span>
              </p>
            )}
          </div>
        </header>
        {notice && (
          <div role={notice.tone === 'error' ? 'alert' : 'status'} className={cx('mx-8 mt-4 rounded-md px-4 py-2 text-sm', notice.tone === 'success' ? 'bg-ok-50 text-ok-700' : 'bg-block-50 text-block-700')}>
            {notice.text}
          </div>
        )}
        <div className="px-8 py-6">
          <Section />
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <AdminProvider>
    <Shell />
  </AdminProvider>,
);
