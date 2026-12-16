import { AlertTriangle, ArrowRightLeft, CheckCircle2, CircleHelp, Compass, ListChecks, MessageCircleQuestion, Wrench } from 'lucide-react';
import type { GuardianController, GuardianState } from '../../controller';
import { typeLabel } from '@/core/classification/classifier';
import { Button, Card, ProgressBar } from '@/ui/kit';

function Section({ icon, title, items, tone, empty }: { icon: JSX.Element; title: string; items: { text: string; source?: string }[]; tone: string; empty?: string }) {
  if (!items.length && !empty) return null;
  return (
    <div>
      <div className={`mb-1 flex items-center gap-1.5 text-[12px] font-semibold ${tone}`}>
        {icon}
        {title}
        <span className="font-normal text-slate-400">({items.length})</span>
      </div>
      {items.length ? (
        <ul className="space-y-1">
          {items.map((it, i) => (
            <li key={i} className="rounded bg-white px-2 py-1 text-[12px] dark:bg-night-900">
              {it.text}
              {it.source && <span className="ml-1 text-[10px] text-slate-400">· {it.source}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-[12px] text-slate-400">{empty}</div>
      )}
    </div>
  );
}

export function AssistantTab({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const { evaluation, advice, profile } = state;
  const c = evaluation.classification;
  const mismatch = c && evaluation.selectedType && c.recommended !== 'INDETERMINE' && c.recommended !== evaluation.selectedType;
  const clsRule = evaluation.applicable.find((a) => a.ruleId && profile.rules.find((r) => r.id === a.ruleId)?.check.type === 'classification');

  return (
    <>
      {profile.features.classification && c && (
        <Card title="Classification Incident / Demande" icon={<Compass size={13} />}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Type recommandé</div>
              <div className="text-lg font-semibold" data-testid="ig-classification">{typeLabel(c.recommended)}</div>
            </div>
            <div className="w-28 text-right">
              <div className="text-[11px] text-slate-500" title="Score heuristique issu d'un moteur de règles : ce n'est pas une probabilité statistique">Score heuristique</div>
              <div className="text-sm font-semibold">{c.confidence}/100</div>
              <ProgressBar value={c.confidence} tone={c.confidence >= 60 ? 'ok' : 'warn'} label="Score heuristique de classification" />
            </div>
          </div>
          {mismatch && (
            <div className="mt-2 rounded-md border border-warn-500/40 bg-warn-50 p-2 text-[12px] text-warn-700 dark:bg-warn-700/20 dark:text-warn-500" role="alert">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={14} /> Incohérence de qualification détectée : ce ticket semble correspondre à {c.recommended === 'INCIDENT' ? 'un incident' : 'une demande'}.
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Button size="sm" variant="primary" onClick={() => ctl.setTicketType(c.recommended as 'INCIDENT' | 'DEMANDE')}>
                  <ArrowRightLeft size={12} /> Corriger en {typeLabel(c.recommended)}
                </Button>
                {clsRule?.status === 'TO_CONFIRM' && (
                  <Button size="sm" variant="secondary" onClick={() => ctl.confirmRule(clsRule.ruleId)}>
                    Conserver « {typeLabel(evaluation.selectedType)} » (je confirme)
                  </Button>
                )}
              </div>
              <div className="mt-1 text-[11px] opacity-80">Aucune modification n'est appliquée sans votre validation.</div>
            </div>
          )}
          {c.recommended === 'INDETERMINE' && (
            <div className="mt-2 rounded-md bg-slate-100 p-2 text-[12px] dark:bg-night-800">Classification à confirmer : posez la ou les questions ci-dessous.</div>
          )}
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[12px] text-slate-600 dark:text-slate-300">
            {c.justification.map((j, i) => (
              <li key={i}>{j}</li>
            ))}
          </ul>
        </Card>
      )}

      {profile.features.qualificationAssistant && (
        <Card title="Assistant de qualification" icon={<MessageCircleQuestion size={13} />} actions={advice.topics.length ? <span className="text-[11px] text-slate-500">{advice.topics.map((t) => t.name).join(' · ')}</span> : null}>
          <div className="space-y-3" data-testid="ig-assistant">
            <Section icon={<CircleHelp size={13} />} title="Questions à poser" items={advice.questions} tone="text-electric-600 dark:text-electric-300" empty="Aucune question complémentaire : les informations attendues semblent présentes." />
            <Section icon={<AlertTriangle size={13} />} title="Informations manquantes" items={advice.missing} tone="text-block-600" />
            <Section icon={<CircleHelp size={13} />} title="Informations à confirmer" items={advice.toConfirm} tone="text-warn-600" />
            <Section icon={<ArrowRightLeft size={13} />} title="Incohérences" items={advice.inconsistent} tone="text-warn-700" />
            <Section icon={<Wrench size={13} />} title="Actions de diagnostic suggérées (non réalisées)" items={advice.suggestedActions} tone="text-slate-700 dark:text-slate-200" />
            <Section icon={<ListChecks size={13} />} title="Actions déclarées comme réalisées (champ Tâches)" items={advice.performedActions} tone="text-ok-700" empty="Aucune action renseignée dans le champ Tâches." />
            {advice.suggestedSubject && (
              <div className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1.5 text-[12px] dark:bg-night-900">
                <span>
                  <CheckCircle2 size={12} className="mr-1 inline text-electric-500" /> Sujet suggéré (référentiel) : <strong>{advice.suggestedSubject}</strong>
                </span>
                {state.snapshot.subject?.value !== advice.suggestedSubject && (
                  <Button size="sm" onClick={() => ctl.applyText('subject', advice.suggestedSubject!)}>
                    Appliquer
                  </Button>
                )}
              </div>
            )}
          </div>
          <p className="mt-3 text-[10px] text-slate-400">Moteur contextuel local à base de règles et de référentiels validés (pas d'IA générative).</p>
        </Card>
      )}
    </>
  );
}
