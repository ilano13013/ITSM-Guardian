import { CheckCheck, ChevronDown, ChevronRight, Crosshair } from 'lucide-react';
import { useState } from 'react';
import type { GuardianController, GuardianState } from '../../controller';
import { criterionStatus } from '@/core/compliance/engine';
import type { CheckResult, FieldKey } from '@/core/types';
import { FIELD_LABELS } from '@/core/types';
import { Button, Card, SeverityBadge, StatusBadge, StatusIcon, cx } from '@/ui/kit';

export function ResultLine({ r, ctl, compact }: { r: CheckResult; ctl: GuardianController; compact?: boolean }) {
  return (
    <li className="rounded-md border border-slate-200 bg-white p-2 dark:border-night-700 dark:bg-night-900">
      <div className="flex items-start gap-2">
        <StatusIcon status={r.status} severity={r.severity} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold">{r.field ? FIELD_LABELS[r.field] : r.ruleName}</span>
            <SeverityBadge severity={r.severity} />
            <StatusBadge status={r.status} severity={r.severity} />
          </div>
          <ul className="mt-1 space-y-0.5 text-[12px] text-slate-600 dark:text-slate-300">
            {(compact ? r.details.slice(0, 2) : r.details).map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
          {r.fixHint && r.status !== 'COMPLIANT' && <div className="mt-1 text-[11px] italic text-slate-500">Correction : {r.fixHint}</div>}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {r.field && (
              <Button size="sm" variant="secondary" onClick={() => ctl.focusField(r.field!)}>
                <Crosshair size={12} /> Aller au champ
              </Button>
            )}
            {r.status === 'TO_CONFIRM' && r.confirmable && (
              <Button size="sm" variant="secondary" onClick={() => ctl.confirmRule(r.ruleId)} title="Validation humaine explicite, tracée pour ce ticket">
                <CheckCheck size={12} /> Je confirme
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export function ControlTab({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const { evaluation, profile } = state;
  const criteria = profile.rules.filter((r) => r.enabled && r.criterion).map((r) => r.criterion!) as FieldKey[];
  const uniqueCriteria = [...new Set(criteria)];
  const [open, setOpen] = useState<FieldKey | null>(null);
  const others = evaluation.anomalies.filter((a) => !a.criterion);

  return (
    <>
      <Card title={`Référentiel de qualification ${profile.code}`} actions={<span className="text-[11px] text-slate-500">{evaluation.passed.filter((p) => p.criterion).length}/{uniqueCriteria.length}</span>}>
        <ul className="space-y-1" data-testid="ig-checklist">
          {uniqueCriteria.map((key) => {
            const c = criterionStatus(evaluation, key);
            const isOpen = open === key;
            return (
              <li key={key} data-criterion={key} data-status={c.status}>
                <button
                  type="button"
                  className={cx('flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[13px] hover:bg-slate-100 dark:hover:bg-night-800')}
                  onClick={() => setOpen(isOpen ? null : key)}
                  aria-expanded={isOpen}
                >
                  <StatusIcon status={c.status} severity={c.severity} />
                  <span className="flex-1 font-medium">{FIELD_LABELS[key]}</span>
                  <StatusBadge status={c.status} severity={c.severity} />
                  {isOpen ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                </button>
                {isOpen && (
                  <ul className="ig-fade-in mb-1 ml-6 mt-1 space-y-1">
                    {c.results.length ? c.results.map((r) => <ResultLine key={r.ruleId} r={r} ctl={ctl} />) : <li className="text-[12px] text-slate-500">Aucun contrôle applicable.</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {others.length > 0 && (
        <Card title="Autres contrôles">
          <ul className="space-y-1.5">
            {others.map((r) => (
              <ResultLine key={r.ruleId} r={r} ctl={ctl} compact />
            ))}
          </ul>
        </Card>
      )}

      {evaluation.unverifiable.length > 0 && (
        <div className="rounded-md border border-dashed border-slate-300 bg-slate-100 p-2.5 text-[12px] text-slate-600 dark:border-night-600 dark:bg-night-800 dark:text-slate-300">
          <strong>{evaluation.unverifiable.length} contrôle(s) non vérifiable(s).</strong> Ils ne sont jamais considérés comme conformes.
          {profile.unverifiablePolicy === 'block' ? ' La politique client les rend bloquants.' : ' La politique client les traite comme avertissements.'} Vérifiez
          l'association des champs (diagnostic dans l'onglet Config ou la console d'administration).
        </div>
      )}

      <div className="text-[11px] leading-relaxed text-slate-500">
        Score calculé sur {evaluation.applicable.filter((a) => a.status === 'COMPLIANT' || a.status === 'NON_COMPLIANT' || a.status === 'TO_CONFIRM').length} contrôle(s) évaluable(s). Le
        score n'autorise jamais à lui seul l'escalade : toute anomalie bloquante doit être corrigée.
      </div>
    </>
  );
}
