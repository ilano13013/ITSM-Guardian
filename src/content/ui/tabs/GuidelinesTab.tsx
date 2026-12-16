import { BookOpen, CheckCheck } from 'lucide-react';
import type { GuardianController, GuardianState } from '../../controller';
import { conditionsMatch } from '@/core/compliance/engine';
import { Button, Card } from '@/ui/kit';

const KIND_LABELS: Record<string, string> = {
  procedure: 'Procédure',
  escalation: "Consigne d'escalade",
  mandatoryQuestion: 'Question obligatoire',
  template: 'Modèle',
  diagnostic: 'Diagnostic',
  classification: 'Classification',
  category: 'Catégorie',
  group: 'Groupe',
};

export function GuidelinesTab({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const { profile, snapshot, evaluation } = state;
  const ackRequired = new Set(profile.rules.filter((r) => r.enabled && r.check.type === 'acknowledgement').map((r) => (r.check as { guidelineId: string }).guidelineId));
  const applicable = profile.guidelines.filter((g) => g.enabled && conditionsMatch(g.scope, snapshot, 'escalate', evaluation.selectedType));
  const pending = applicable.filter((g) => ackRequired.has(g.id) && !state.acknowledgements.includes(g.id));
  const ordered = [...pending, ...applicable.filter((g) => !pending.includes(g))];

  return (
    <Card title={`Consignes ${profile.code} applicables`} icon={<BookOpen size={13} />}>
      {!ordered.length && <div className="text-[12px] text-slate-500">Aucune consigne applicable à ce ticket.</div>}
      <ul className="space-y-2" data-testid="ig-guidelines">
        {ordered.map((g) => {
          const needsAck = ackRequired.has(g.id);
          const acked = state.acknowledgements.includes(g.id);
          return (
            <li key={g.id} className={`rounded-md border p-2.5 ${needsAck && !acked ? 'border-block-500/50 bg-block-50 dark:bg-block-700/10' : 'border-slate-200 bg-white dark:border-night-700 dark:bg-night-900'}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] font-semibold">{g.title}</div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-night-800">{KIND_LABELS[g.kind] ?? g.kind}</span>
              </div>
              <div className="mt-1 whitespace-pre-wrap text-[12px] text-slate-600 dark:text-slate-300">{g.content}</div>
              {needsAck && (
                <div className="mt-2">
                  {acked ? (
                    <span className="text-[11px] font-medium text-ok-700">✓ Consigne prise en compte pour ce ticket</span>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => ctl.acknowledge(g.id)}>
                      <CheckCheck size={12} /> J'ai pris connaissance et appliqué cette consigne
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
