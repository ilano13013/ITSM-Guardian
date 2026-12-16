import { Crosshair, ExternalLink, Save, Stethoscope } from 'lucide-react';
import type { GuardianController, GuardianState } from '../../controller';
import { ACTION_LABELS, FIELD_KEYS, FIELD_LABELS, type ActionKey } from '@/core/types';
import { Button, Card, cx } from '@/ui/kit';

export function ConfigTab({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const { diagnostics, actionDiagnostics, profile } = state;
  const openConsole = () => {
    try {
      chrome.runtime?.sendMessage?.({ type: 'ig:openAdmin', section: 'itsm' });
    } catch {
      ctl.toast('error', "Impossible d'ouvrir la console depuis cette page.");
    }
  };
  return (
    <>
      <div className="rounded-md bg-electric-50 p-2.5 text-[12px] text-electric-800 dark:bg-electric-800/20 dark:text-electric-200">
        <strong>Configuration visuelle.</strong> Cliquez sur « Associer », puis sur le champ correspondant dans l'interface {profile.itsm === 'easyvista' ? 'EasyVista' : 'ITSM'}.
        Plusieurs sélecteurs (principal et secours) sont générés et vérifiés automatiquement. Mode : <strong>{profile.enforcementMode === 'blocking' ? 'Blocage' : 'Observation'}</strong>.
      </div>
      <Card
        title="Champs"
        icon={<Stethoscope size={13} />}
        actions={
          <Button size="sm" variant="ghost" onClick={() => void ctl.persistDiagnostics()}>
            <Save size={12} /> Enregistrer le diagnostic
          </Button>
        }
      >
        <ul className="divide-y divide-slate-100 dark:divide-night-800" data-testid="ig-diagnostics">
          {FIELD_KEYS.map((key) => {
            const d = diagnostics.find((x) => x.key === key);
            const status = !d?.configured ? 'Non configuré' : d.detected ? (d.usedIndex > 0 ? `Détecté (secours n°${d.usedIndex})` : 'Détecté') : 'Non détecté';
            const tone = !d?.configured ? 'text-slate-400' : d.detected ? (d.usedIndex > 0 ? 'text-warn-600' : 'text-ok-600') : 'text-block-600';
            return (
              <li key={key} className="flex items-center gap-2 py-1.5 text-[12px]" data-field={key}>
                <span className="flex-1 font-medium">{FIELD_LABELS[key]}</span>
                <span className={cx('text-[11px]', tone)} title={d?.frameError ?? d?.usedSelector ?? ''}>
                  {status}
                </span>
                <Button size="sm" variant="secondary" onClick={() => ctl.startPicker({ type: 'field', key })}>
                  <Crosshair size={12} /> Associer
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Actions">
        <ul className="divide-y divide-slate-100 dark:divide-night-800">
          {(['escalate', 'transfer', 'save'] as ActionKey[]).map((key) => {
            const d = actionDiagnostics.find((x) => x.key === key);
            return (
              <li key={key} className="flex items-center gap-2 py-1.5 text-[12px]">
                <span className="flex-1 font-medium">
                  {ACTION_LABELS[key]} {key === 'save' && <span className="text-[10px] text-slate-400">(jamais bloquée)</span>}
                </span>
                <span className={cx('text-[11px]', !d?.configured ? 'text-slate-400' : d.detected ? 'text-ok-600' : 'text-block-600')}>
                  {!d?.configured ? 'Non configuré' : d.detected ? 'Détecté' : 'Non détecté'}
                </span>
                <Button size="sm" variant="secondary" onClick={() => ctl.startPicker({ type: 'action', key })}>
                  <Crosshair size={12} /> Associer
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
      <Button variant="secondary" className="w-full" onClick={openConsole}>
        <ExternalLink size={14} /> Ouvrir la console d'administration
      </Button>
    </>
  );
}
