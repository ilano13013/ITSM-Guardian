import { useEffect, useState } from 'react';
import { Check, RotateCcw, Sparkles, X } from 'lucide-react';
import type { GuardianController, GuardianState } from '../../controller';
import type { FieldKey } from '@/core/types';
import { FIELD_LABELS } from '@/core/types';
import { formatTasks, rewriteProfessional, structureAnalysis, suggestTitle, type RewriteResult } from '@/core/writing/assistant';
import { detectPlaybooks } from '@/core/assistant/qualification';
import { Button, Card, inputClass } from '@/ui/kit';

const EDITABLE: FieldKey[] = ['title', 'description', 'context', 'tasks', 'analysis'];

export function WritingTab({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const [field, setField] = useState<FieldKey>('description');
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [draft, setDraft] = useState('');
  const current = state.snapshot[field]?.value ?? '';
  const detected = !!state.snapshot[field]?.detected;

  useEffect(() => {
    setResult(null);
  }, [field]);

  const run = (kind: 'rewrite' | 'tasks' | 'analysis' | 'title') => {
    let r: RewriteResult | null = null;
    if (kind === 'rewrite') r = rewriteProfessional(current);
    if (kind === 'tasks') r = formatTasks(current);
    if (kind === 'analysis') r = structureAnalysis(current);
    if (kind === 'title') {
      const pb = detectPlaybooks(state.profile, state.snapshot)[0];
      const t = suggestTitle(state.snapshot.description?.value ?? '', pb?.titleLabel);
      r = t
        ? { original: current, suggestion: t, changes: ['Titre proposé à partir de la description'], changed: t !== current }
        : { original: current, suggestion: '', changes: ['Description insuffisante pour proposer un titre (aucune information inventée).'], changed: false };
    }
    setResult(r);
    setDraft(r?.suggestion ?? '');
  };

  return (
    <Card title="Assistant rédactionnel" icon={<Sparkles size={13} />}>
      <label className="mb-2 block text-[12px] font-medium">
        Champ
        <select className={`${inputClass} mt-1`} value={field} onChange={(e) => setField(e.target.value as FieldKey)}>
          {EDITABLE.map((k) => (
            <option key={k} value={k}>
              {FIELD_LABELS[k]}
              {state.snapshot[k]?.detected ? '' : ' (non détecté)'}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-2 rounded bg-slate-100 p-2 text-[12px] text-slate-600 dark:bg-night-800 dark:text-slate-300">
        <div className="mb-0.5 text-[10px] font-semibold uppercase text-slate-400">Texte actuel</div>
        <div className="max-h-24 overflow-y-auto whitespace-pre-wrap">{current || <em>(vide)</em>}</div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="primary" disabled={!detected || !current.trim()} onClick={() => run('rewrite')}>
          Reformuler
        </Button>
        {field === 'tasks' && (
          <Button size="sm" disabled={!detected || !current.trim()} onClick={() => run('tasks')}>
            Mettre en liste
          </Button>
        )}
        {field === 'analysis' && (
          <Button size="sm" disabled={!detected || !current.trim()} onClick={() => run('analysis')}>
            Structurer l'analyse
          </Button>
        )}
        {field === 'title' && (
          <Button size="sm" disabled={!detected} onClick={() => run('title')}>
            Suggérer un titre
          </Button>
        )}
        {state.originals[field] !== undefined && (
          <Button size="sm" variant="ghost" onClick={() => ctl.restoreOriginal(field)}>
            <RotateCcw size={12} /> Restaurer l'original
          </Button>
        )}
      </div>

      {result && (
        <div className="ig-fade-in mt-3 space-y-2" data-testid="ig-writing-preview">
          <div className="text-[10px] font-semibold uppercase text-slate-400">Prévisualisation (modifiable avant insertion)</div>
          {result.suggestion ? (
            <textarea className={`${inputClass} min-h-[96px] text-[12px]`} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Suggestion modifiable" />
          ) : null}
          <ul className="flex flex-wrap gap-1">
            {result.changes.map((c) => (
              <li key={c} className="rounded bg-electric-50 px-1.5 py-0.5 text-[10px] text-electric-700 dark:bg-electric-800/30 dark:text-electric-200">
                {c}
              </li>
            ))}
          </ul>
          {result.suggestion && (
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="success"
                disabled={!draft.trim() || draft === current}
                onClick={() => {
                  if (ctl.applyText(field, draft)) setResult(null);
                }}
              >
                <Check size={12} /> Insérer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setResult(null)}>
                <X size={12} /> Refuser
              </Button>
            </div>
          )}
        </div>
      )}
      <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
        Transformations déterministes locales (abréviations, tournures familières, accents, ponctuation, structuration). Aucune information n'est ajoutée ; la
        correction orthographique est limitée à un dictionnaire de fautes fréquentes. Relisez toujours avant insertion.
      </p>
    </Card>
  );
}
