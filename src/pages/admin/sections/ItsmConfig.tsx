import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useAdmin, fromLines, toLines, readFile, parseCsv } from '../store';
import { Button, Card, Field, Toggle, inputClass, cx } from '@/ui/kit';
import { ACTION_LABELS, FIELD_KEYS, FIELD_LABELS, type ActionKey, type ClientProfile, type FieldKey } from '@/core/types';
import { readDiagnostics, type StoredDiagnostics } from '@/storage/diagnostics';

export function ItsmConfig() {
  const { profile, save, notify } = useAdmin();
  const [draft, setDraft] = useState<ClientProfile | null>(profile);
  const [diag, setDiag] = useState<StoredDiagnostics | null>(null);
  const [catText, setCatText] = useState('');
  const csvRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setDraft(profile);
    if (profile) {
      void readDiagnostics(profile.id).then(setDiag);
      setCatText(profile.categories.map((c) => `${c.name} | ${c.subcategories.join(', ')} | ${c.expectedType ?? ''}`).join('\n'));
    }
  }, [profile]);
  if (!draft) return null;

  const setField = (key: FieldKey, patch: Partial<ClientProfile['fields'][number]>) => {
    const existing = draft.fields.find((f) => f.key === key) ?? { key, selectors: [], frames: [], kind: 'auto' as const, source: 'manual' as const };
    setDraft({ ...draft, fields: [...draft.fields.filter((f) => f.key !== key), { ...existing, ...patch, source: 'manual' }] });
  };
  const setAction = (key: ActionKey, patch: Partial<ClientProfile['actions'][number]>) => {
    const existing = draft.actions.find((a) => a.key === key) ?? { key, label: '', selectors: [], frames: [], intercept: key !== 'save', source: 'manual' as const };
    setDraft({ ...draft, actions: [...draft.actions.filter((a) => a.key !== key), { ...existing, ...patch, intercept: key === 'save' ? false : patch.intercept ?? existing.intercept }] });
  };

  const saveAll = () => {
    const categories = fromLines(catText).map((line) => {
      const [name, subs = '', type = ''] = line.split('|').map((s) => s.trim());
      const t = type.toUpperCase();
      return { name, subcategories: subs.split(',').map((s) => s.trim()).filter(Boolean), expectedType: t === 'INCIDENT' || t === 'DEMANDE' ? (t as 'INCIDENT' | 'DEMANDE') : undefined };
    });
    void save({ ...draft, categories }, 'Configuration ITSM');
  };

  const importSubjects = async (file: File) => {
    try {
      const rows = parseCsv(await readFile(file));
      const values = rows.map((r) => r[0]).filter((v) => v && !/^sujet$/i.test(v));
      setDraft({ ...draft, subjects: [...new Set([...draft.subjects, ...values])] });
      notify('success', `${values.length} sujet(s) importé(s) — pensez à enregistrer.`);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-electric-200 bg-electric-50 p-4 text-sm text-electric-800 dark:border-electric-800 dark:bg-electric-800/20 dark:text-electric-200">
        <strong>Association des champs.</strong> La méthode recommandée est l'<strong>association visuelle</strong> : activez le « mode administrateur » (Sécurité & données), ouvrez
        un ticket dans l'ITSM, onglet <em>Config</em> du panneau, puis « Associer » et cliquez sur le champ réel. Les sélecteurs ci-dessous peuvent aussi être saisis
        manuellement (un par ligne, préfixes <code>css:</code>, <code>label:</code>, <code>xpath:</code>). Aucun sélecteur EasyVista réel n'est fourni par défaut.
      </div>

      <Card title="Champs du ticket">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-1 pr-2">Champ</th><th className="pr-2">Sélecteurs (principal puis secours)</th><th className="pr-2">Iframes</th><th className="pr-2">Type</th><th>Dernier diagnostic</th></tr>
            </thead>
            <tbody>
              {FIELD_KEYS.map((key) => {
                const m = draft.fields.find((f) => f.key === key);
                const d = diag?.fields.find((f) => f.key === key);
                return (
                  <tr key={key} className="border-t border-slate-100 align-top dark:border-night-800">
                    <td className="py-2 pr-2 font-medium">
                      {FIELD_LABELS[key]}
                      <div className="text-[10px] font-normal text-slate-400">{m?.source === 'simulator' ? 'simulateur' : m?.source === 'visual' ? 'association visuelle' : m?.selectors.length ? 'manuel' : ''}</div>
                    </td>
                    <td className="pr-2"><textarea className={`${inputClass} min-h-[52px] font-mono text-[11px]`} value={toLines(m?.selectors ?? [])} onChange={(e) => setField(key, { selectors: fromLines(e.target.value) })} aria-label={`Sélecteurs ${FIELD_LABELS[key]}`} /></td>
                    <td className="w-40 pr-2"><textarea className={`${inputClass} min-h-[52px] font-mono text-[11px]`} value={toLines(m?.frames ?? [])} onChange={(e) => setField(key, { frames: fromLines(e.target.value) })} aria-label={`Iframes ${FIELD_LABELS[key]}`} /></td>
                    <td className="w-28 pr-2">
                      <select className={`${inputClass} text-xs`} value={m?.kind ?? 'auto'} onChange={(e) => setField(key, { kind: e.target.value as 'auto' })}>
                        <option value="auto">Auto</option><option value="input">Saisie</option><option value="select">Liste</option><option value="richtext">Texte riche</option><option value="text">Texte affiché</option>
                      </select>
                    </td>
                    <td className="w-44 text-xs">
                      {!d ? <span className="text-slate-400">—</span> : !d.configured ? <span className="text-slate-400">Non configuré</span> : d.detected ? (
                        <span className={d.usedIndex > 0 ? 'text-warn-700' : 'text-ok-700'}>Détecté{d.usedIndex > 0 ? ` (secours n°${d.usedIndex})` : ''}</span>
                      ) : (
                        <span className="text-block-700">Non détecté{d.frameError ? ` — ${d.frameError}` : ''}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {diag && <p className="mt-2 text-xs text-slate-500">Diagnostic enregistré le {new Date(diag.at).toLocaleString('fr-FR')} sur {diag.url}.</p>}
      </Card>

      <Card title="Actions (escalade, transfert, sauvegarde)">
        <div className="grid gap-4 md:grid-cols-3">
          {(['escalate', 'transfer', 'save'] as ActionKey[]).map((key) => {
            const a = draft.actions.find((x) => x.key === key);
            const d = diag?.actions.find((x) => x.key === key);
            return (
              <div key={key} className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-night-700">
                <div className="flex items-center justify-between font-medium">{ACTION_LABELS[key]}<span className={cx('text-xs', d?.detected ? 'text-ok-700' : 'text-slate-400')}>{d ? (d.detected ? 'Détecté' : 'Non détecté') : ''}</span></div>
                <textarea className={`${inputClass} min-h-[60px] font-mono text-[11px]`} value={toLines(a?.selectors ?? [])} onChange={(e) => setAction(key, { selectors: fromLines(e.target.value) })} aria-label={`Sélecteurs ${ACTION_LABELS[key]}`} />
                {key === 'save' ? <p className="text-xs text-slate-500">La sauvegarde n'est jamais bloquée.</p> : <Toggle checked={a?.intercept ?? true} onChange={(v) => setAction(key, { intercept: v })} label="Contrôler avant exécution" />}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Types de tickets (valeurs affichées dans l'ITSM)">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Valeurs « Incident »"><textarea className={`${inputClass} min-h-[70px] text-xs`} value={toLines(draft.ticketTypeValues.incident)} onChange={(e) => setDraft({ ...draft, ticketTypeValues: { ...draft.ticketTypeValues, incident: fromLines(e.target.value) } })} /></Field>
            <Field label="Valeurs « Demande »"><textarea className={`${inputClass} min-h-[70px] text-xs`} value={toLines(draft.ticketTypeValues.request)} onChange={(e) => setDraft({ ...draft, ticketTypeValues: { ...draft.ticketTypeValues, request: fromLines(e.target.value) } })} /></Field>
          </div>
        </Card>
        <Card title="Groupes d'affectation">
          <textarea className={`${inputClass} min-h-[96px] text-xs`} value={toLines(draft.assignmentGroups)} onChange={(e) => setDraft({ ...draft, assignmentGroups: fromLines(e.target.value) })} aria-label="Groupes d'affectation" />
        </Card>
        <Card title={`Référentiel des sujets (${draft.subjects.length})`} actions={<><Button size="sm" onClick={() => csvRef.current?.click()}><Upload size={12} /> Importer CSV</Button><input ref={csvRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void importSubjects(e.target.files[0])} /></>}>
          <textarea className={`${inputClass} min-h-[160px] text-xs`} value={toLines(draft.subjects)} onChange={(e) => setDraft({ ...draft, subjects: fromLines(e.target.value) })} aria-label="Sujets" />
          <p className="mt-1 text-xs text-slate-500">Seules ces valeurs peuvent être proposées comme sujet : ITSM Guardian n'invente jamais de catégorisation. Remplacer les valeurs de démonstration par le référentiel EasyVista réel.</p>
        </Card>
        <Card title="Catégories">
          <textarea className={`${inputClass} min-h-[160px] font-mono text-[11px]`} value={catText} onChange={(e) => setCatText(e.target.value)} aria-label="Catégories" />
          <p className="mt-1 text-xs text-slate-500">Une catégorie par ligne : <code>Nom | sous-catégorie 1, sous-catégorie 2 | INCIDENT ou DEMANDE (facultatif)</code>.</p>
        </Card>
      </div>
      <div className="flex gap-2"><Button variant="primary" onClick={saveAll}>Enregistrer la configuration</Button><Button variant="ghost" onClick={() => setDraft(profile)}>Annuler</Button></div>
    </div>
  );
}
