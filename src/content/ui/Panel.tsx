import { useMemo, useRef, useState } from 'react';
import {
  BookOpen, ChevronLeft, ChevronRight, ClipboardCheck, Lightbulb, Moon, PenLine, RefreshCw, Settings2, ShieldAlert, ShieldCheck, Sun, Eye,
} from 'lucide-react';
import type { GuardianController, GuardianState } from '../controller';
import { LogoMark } from '@/ui/Logo';
import { Button, ProgressBar, ScoreRing, cx } from '@/ui/kit';
import { typeLabel } from '@/core/classification/classifier';
import { ControlTab } from './tabs/ControlTab';
import { AssistantTab } from './tabs/AssistantTab';
import { WritingTab } from './tabs/WritingTab';
import { GuidelinesTab } from './tabs/GuidelinesTab';
import { ConfigTab } from './tabs/ConfigTab';

type TabId = 'control' | 'assistant' | 'writing' | 'guidelines' | 'config';

export function Panel({ ctl, state, dark }: { ctl: GuardianController; state: GuardianState; dark: boolean }) {
  const [tab, setTab] = useState<TabId>('control');
  const { profile, evaluation, settings } = state;
  const width = settings.panelWidth;
  const dragging = useRef<{ startX: number; startW: number } | null>(null);

  const tabs = useMemo(() => {
    const t: { id: TabId; label: string; icon: JSX.Element; badge?: number }[] = [
      { id: 'control', label: 'Contrôle', icon: <ClipboardCheck size={14} />, badge: evaluation.blockers.length },
    ];
    if (profile.features.qualificationAssistant || profile.features.classification) t.push({ id: 'assistant', label: 'Assistant', icon: <Lightbulb size={14} /> });
    if (profile.features.writingAssistant) t.push({ id: 'writing', label: 'Rédaction', icon: <PenLine size={14} /> });
    t.push({ id: 'guidelines', label: 'Consignes', icon: <BookOpen size={14} /> });
    if (settings.adminMode) t.push({ id: 'config', label: 'Config', icon: <Settings2 size={14} /> });
    return t;
  }, [profile.features, settings.adminMode, evaluation.blockers.length]);

  if (settings.panelCollapsed) {
    return (
      <button
        type="button"
        onClick={() => void ctl.updateSettings({ panelCollapsed: false })}
        className="pointer-events-auto fixed right-0 top-1/3 z-[2147483000] flex flex-col items-center gap-2 rounded-l-lg bg-night-900 px-1.5 py-3 text-white shadow-panel"
        aria-label="Ouvrir le panneau ITSM Guardian"
        title="Ouvrir ITSM Guardian"
      >
        <LogoMark size={22} />
        <ChevronLeft size={16} />
        {evaluation.blockers.length > 0 && <span className="rounded-full bg-block-600 px-1.5 text-[10px] font-bold">{evaluation.blockers.length}</span>}
      </button>
    );
  }

  const allowed = evaluation.escalationAllowed;
  const blocking = profile.enforcementMode === 'blocking';
  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = { startX: e.clientX, startW: width };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const w = Math.max(320, Math.min(640, dragging.current.startW + (dragging.current.startX - e.clientX)));
    ctl.setSettings({ ...settings, panelWidth: w });
  };
  const onPointerUp = () => {
    if (dragging.current) void ctl.updateSettings({ panelWidth: settings.panelWidth });
    dragging.current = null;
  };

  return (
    <aside
      className="pointer-events-auto fixed right-0 top-0 z-[2147483000] flex h-screen flex-col border-l border-slate-200 bg-slate-50 text-night-900 shadow-panel dark:border-night-700 dark:bg-night-950 dark:text-slate-100"
      style={{ width }}
      aria-label="Panneau ITSM Guardian"
    >
      <div
        className="absolute left-0 top-0 h-full w-1.5 -translate-x-1/2 cursor-ew-resize hover:bg-electric-400/40"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionner le panneau"
      />
      {/* En-tête */}
      <header className="bg-night-900 px-3 pb-3 pt-2.5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LogoMark size={26} />
            <div className="leading-tight">
              <div className="text-[13px] font-semibold tracking-tight">
                ITSM <span className="text-electric-300">Guardian</span>
              </div>
              <div className="text-[10px] text-electric-200/80">Quality before escalation</div>
            </div>
          </div>
          <div className="flex items-center gap-0.5">
            <button className="rounded p-1.5 hover:bg-night-700" onClick={() => ctl.refresh()} aria-label="Vérifier maintenant" title="Vérifier maintenant">
              <RefreshCw size={15} />
            </button>
            <button
              className="rounded p-1.5 hover:bg-night-700"
              onClick={() => void ctl.updateSettings({ theme: dark ? 'light' : 'dark' })}
              aria-label={dark ? 'Mode clair' : 'Mode sombre'}
              title={dark ? 'Mode clair' : 'Mode sombre'}
            >
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button className="rounded p-1.5 hover:bg-night-700" onClick={() => void ctl.updateSettings({ panelCollapsed: true })} aria-label="Réduire le panneau" title="Réduire">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-3">
          <ScoreRing value={evaluation.score} size={58} stroke={6} inverted label="Score de qualification" />
          <div className="min-w-0 flex-1 space-y-1 text-[12px]">
            <div className="flex justify-between gap-2">
              <span className="text-electric-200/80">Client</span>
              <span className="truncate font-medium">{profile.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-electric-200/80">Ticket</span>
              <span className="truncate font-mono font-medium" data-testid="ig-ticket">{state.ticketNumber || 'Non détecté'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-electric-200/80">Couverture</span>
              <span className="font-medium" data-testid="ig-coverage">{evaluation.coverage}%</span>
            </div>
            <ProgressBar value={evaluation.coverage} tone={evaluation.coverage === 100 ? 'ok' : 'warn'} label="Couverture des contrôles" />
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded bg-night-800 px-2 py-1">
            <div className="text-electric-200/70">Type sélectionné</div>
            <div className="font-semibold" data-testid="ig-selected-type">{typeLabel(evaluation.selectedType)}</div>
          </div>
          <div className="rounded bg-night-800 px-2 py-1">
            <div className="text-electric-200/70">Type recommandé</div>
            <div
              className={cx(
                'font-semibold',
                evaluation.classification && evaluation.selectedType && evaluation.classification.recommended !== 'INDETERMINE' && evaluation.classification.recommended !== evaluation.selectedType && 'text-warn-500',
              )}
              data-testid="ig-recommended-type"
            >
              {evaluation.classification ? typeLabel(evaluation.classification.recommended) : 'Désactivé'}
            </div>
          </div>
        </div>
        <div
          className={cx(
            'mt-2 flex items-center gap-2 rounded px-2 py-1.5 text-[12px] font-semibold',
            allowed ? 'bg-ok-600/90' : blocking ? 'bg-block-600' : 'bg-warn-600',
          )}
          role="status"
          data-testid="ig-escalation-status"
        >
          {allowed ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
          <span className="flex-1">
            {allowed ? 'Escalade autorisée' : blocking ? `Escalade bloquée — ${evaluation.blockers.length} anomalie(s)` : `Non conforme — ${evaluation.blockers.length} anomalie(s)`}
          </span>
          {!blocking && (
            <span className="flex items-center gap-1 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-medium uppercase" title="Mode observation : aucune action n'est bloquée">
              <Eye size={11} /> Observation
            </span>
          )}
        </div>
        {state.derogationActive && (
          <div className="mt-1.5 rounded bg-warn-500/90 px-2 py-1 text-[11px] font-medium text-night-950">
            Dérogation active jusqu'à {new Date(state.derogationActive.expiresAt!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
          </div>
        )}
      </header>

      {/* Onglets */}
      <nav className="flex border-b border-slate-200 bg-white px-1 dark:border-night-700 dark:bg-night-900" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              'relative flex flex-1 items-center justify-center gap-1 px-1 py-2 text-[12px] font-medium',
              tab === t.id ? 'text-electric-600 dark:text-electric-300' : 'text-slate-500 hover:text-night-900 dark:hover:text-white',
            )}
          >
            {t.icon}
            {t.label}
            {!!t.badge && <span className="rounded-full bg-block-600 px-1.5 text-[10px] font-bold text-white">{t.badge}</span>}
            {tab === t.id && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded bg-electric-500" />}
          </button>
        ))}
      </nav>

      <div className="ig-scroll flex-1 space-y-3 overflow-y-auto p-3">
        {tab === 'control' && <ControlTab ctl={ctl} state={state} />}
        {tab === 'assistant' && <AssistantTab ctl={ctl} state={state} />}
        {tab === 'writing' && <WritingTab ctl={ctl} state={state} />}
        {tab === 'guidelines' && <GuidelinesTab ctl={ctl} state={state} />}
        {tab === 'config' && <ConfigTab ctl={ctl} state={state} />}
      </div>

      <footer className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-1.5 text-[10px] text-slate-500 dark:border-night-700 dark:bg-night-900">
        <span>Contrôle local · aucune donnée transmise</span>
        <Button size="sm" variant="ghost" onClick={() => ctl.refresh()}>
          <RefreshCw size={12} /> Vérifier
        </Button>
      </footer>
    </aside>
  );
}
