import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { useAdmin, fromLines, toLines, fromCsvList, toCsvList, readFile, parseCsv } from '../store';
import { Button, Card, Field, Toggle, inputClass } from '@/ui/kit';
import { GuidelineSchema, PlaybookSchema, type ClassificationSignal, type ClientProfile, type Guideline, type Playbook } from '@/core/types';

const KINDS: { id: Guideline['kind']; label: string }[] = [
  { id: 'procedure', label: 'Procédure client' },
  { id: 'escalation', label: "Consigne d'escalade" },
  { id: 'mandatoryQuestion', label: 'Question obligatoire' },
  { id: 'template', label: 'Modèle de qualification / ticket' },
  { id: 'diagnostic', label: 'Tâche de diagnostic' },
  { id: 'classification', label: 'Règle de classification' },
  { id: 'category', label: 'Consigne par catégorie' },
  { id: 'group', label: 'Consigne par groupe de destination' },
];

const emptyScope = () => ({ actions: [], ticketTypes: [], categories: [], subcategories: [], subjects: [], priorities: [], assignmentGroups: [], fields: [] });

export function Guidelines() {
  const { profile, save, notify } = useAdmin();
  const [draft, setDraft] = useState<ClientProfile | null>(profile);
  const [tab, setTab] = useState<'guidelines' | 'playbooks' | 'signals'>('guidelines');
  const csvRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(profile), [profile]);
  if (!draft) return null;

  const setG = (i: number, patch: Partial<Guideline>) => setDraft({ ...draft, guidelines: draft.guidelines.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const setP = (i: number, patch: Partial<Playbook>) => setDraft({ ...draft, playbooks: draft.playbooks.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const setS = (i: number, patch: Partial<ClassificationSignal>) =>
    setDraft({ ...draft, classification: { ...draft.classification, extraSignals: draft.classification.extraSignals.map((s, j) => (j === i ? { ...s, ...patch } : s)) } });

  const importCsv = async (file: File) => {
    try {
      const rows = parseCsv(await readFile(file));
      const [header, ...data] = rows;
      const idx = (n: string) => header.findIndex((h) => h.toLowerCase().startsWith(n));
      const iT = idx('titre'), iK = idx('type'), iC = idx('contenu');
      if (iT < 0 || iC < 0) throw new Error('Colonnes attendues : titre;type;contenu');
      const added: Guideline[] = data.map((r, n) =>
        GuidelineSchema.parse({ id: `g-import-${Date.now().toString(36)}-${n}`, title: r[iT], kind: KINDS.some((k) => k.id === r[iK]) ? r[iK] : 'procedure', content: r[iC] ?? '', scope: emptyScope(), enabled: true }),
      );
      setDraft({ ...draft, guidelines: [...draft.guidelines, ...added] });
      notify('success', `${added.length} consigne(s) importée(s) — pensez à enregistrer.`);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
    }
  };

  const saveAll = () => {
    for (const p of draft.playbooks) {
      const r = PlaybookSchema.safeParse(p);
      if (!r.success) return notify('error', `Modèle « ${p.name || p.id} » invalide : ${r.error.issues[0].message}`);
    }
    void save(draft, 'Consignes et modèles');
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-1">
        <Button variant={tab === 'guidelines' ? 'primary' : 'ghost'} onClick={() => setTab('guidelines')}>Consignes ({draft.guidelines.length})</Button>
        <Button variant={tab === 'playbooks' ? 'primary' : 'ghost'} onClick={() => setTab('playbooks')}>Modèles de qualification ({draft.playbooks.length})</Button>
        <Button variant={tab === 'signals' ? 'primary' : 'ghost'} onClick={() => setTab('signals')}>Règles de classification ({draft.classification.extraSignals.length})</Button>
      </div>

      {tab === 'guidelines' && (
        <>
          <div className="flex gap-2">
            <Button onClick={() => setDraft({ ...draft, guidelines: [...draft.guidelines, { id: `g-${Date.now().toString(36)}`, title: 'Nouvelle consigne', kind: 'procedure', content: '', scope: emptyScope(), enabled: true }] })}><Plus size={14} /> Ajouter</Button>
            <Button onClick={() => csvRef.current?.click()}><Upload size={14} /> Importer CSV (titre;type;contenu)</Button>
            <input ref={csvRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void importCsv(e.target.files[0])} />
          </div>
          {draft.guidelines.map((g, i) => (
            <Card key={g.id} title={<span className="normal-case">{g.title}</span>} actions={<Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, guidelines: draft.guidelines.filter((_, j) => j !== i) })} aria-label="Supprimer"><Trash2 size={13} /></Button>}>
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Titre"><input className={inputClass} value={g.title} onChange={(e) => setG(i, { title: e.target.value })} /></Field>
                <Field label="Type"><select className={inputClass} value={g.kind} onChange={(e) => setG(i, { kind: e.target.value as Guideline['kind'] })}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></Field>
                <Field label="Identifiant"><input className={`${inputClass} font-mono text-xs`} value={g.id} readOnly /></Field>
                <div className="pt-6"><Toggle checked={g.enabled} onChange={(v) => setG(i, { enabled: v })} label="Active" /></div>
              </div>
              <Field label="Contenu"><textarea className={`${inputClass} mt-2 min-h-[90px]`} value={g.content} onChange={(e) => setG(i, { content: e.target.value })} /></Field>
              <div className="mt-2 grid gap-3 md:grid-cols-4">
                <Field label="Portée : catégories" hint="virgules ; vide = toutes"><input className={inputClass} value={toCsvList(g.scope.categories)} onChange={(e) => setG(i, { scope: { ...g.scope, categories: fromCsvList(e.target.value) } })} /></Field>
                <Field label="Portée : priorités"><input className={inputClass} value={toCsvList(g.scope.priorities)} onChange={(e) => setG(i, { scope: { ...g.scope, priorities: fromCsvList(e.target.value) } })} /></Field>
                <Field label="Portée : groupes"><input className={inputClass} value={toCsvList(g.scope.assignmentGroups)} onChange={(e) => setG(i, { scope: { ...g.scope, assignmentGroups: fromCsvList(e.target.value) } })} /></Field>
                <Field label="Portée : sujets"><input className={inputClass} value={toCsvList(g.scope.subjects)} onChange={(e) => setG(i, { scope: { ...g.scope, subjects: fromCsvList(e.target.value) } })} /></Field>
              </div>
            </Card>
          ))}
        </>
      )}

      {tab === 'playbooks' && (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Les modèles de qualification alimentent l'assistant pendant l'appel : mots-clés de détection, questions à poser (masquées lorsque l'information est déjà présente)
            et tâches de diagnostic validées (toujours présentées comme suggestions). Format des questions : <code>question || motif1 ; motif2</code> (motifs regex optionnels).
          </p>
          <Button onClick={() => setDraft({ ...draft, playbooks: [...draft.playbooks, { id: `pb-${Date.now().toString(36)}`, name: 'Nouveau modèle', triggers: ['mot-cle'], questions: [], suggestedTasks: [], ticketTypes: [] }] })}><Plus size={14} /> Ajouter un modèle</Button>
          {draft.playbooks.map((p, i) => (
            <Card key={p.id} title={<span className="normal-case">{p.name}</span>} actions={<Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, playbooks: draft.playbooks.filter((_, j) => j !== i) })} aria-label="Supprimer"><Trash2 size={13} /></Button>}>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Nom"><input className={inputClass} value={p.name} onChange={(e) => setP(i, { name: e.target.value })} /></Field>
                <Field label="Sujet suggéré (doit exister dans le référentiel)">
                  <select className={inputClass} value={p.subjectHint ?? ''} onChange={(e) => setP(i, { subjectHint: e.target.value || undefined })}>
                    <option value="">— Aucun —</option>
                    {draft.subjects.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Types de ticket concernés">
                  <select className={inputClass} value={p.ticketTypes.join(',')} onChange={(e) => setP(i, { ticketTypes: e.target.value ? (e.target.value.split(',') as Playbook['ticketTypes']) : [] })}>
                    <option value="">Tous</option><option value="INCIDENT">Incidents</option><option value="DEMANDE">Demandes</option>
                  </select>
                </Field>
                <Field label="Libellé pour le titre"><input className={inputClass} value={p.titleLabel ?? ''} onChange={(e) => setP(i, { titleLabel: e.target.value || undefined })} /></Field>
                <Field label="Mots-clés de détection (regex, un par ligne)"><textarea className={`${inputClass} min-h-[90px] font-mono text-xs`} value={toLines(p.triggers)} onChange={(e) => setP(i, { triggers: fromLines(e.target.value) })} /></Field>
                <Field label="Questions (une par ligne)">
                  <textarea className={`${inputClass} min-h-[90px] text-xs`} value={p.questions.map((q) => (q.answeredBy.length ? `${q.text} || ${q.answeredBy.join(' ; ')}` : q.text)).join('\n')}
                    onChange={(e) => setP(i, { questions: fromLines(e.target.value).map((line, n) => {
                      const [text, pats = ''] = line.split('||');
                      const prev = p.questions[n];
                      return { id: prev?.id ?? `q${n}`, text: text.trim(), answeredBy: pats.split(';').map((x) => x.trim()).filter(Boolean), answeredByField: prev?.answeredByField, onlyFor: prev?.onlyFor ?? [] };
                    }) })} />
                </Field>
                <Field label="Tâches de diagnostic validées (une par ligne)"><textarea className={`${inputClass} min-h-[90px] text-xs`} value={toLines(p.suggestedTasks)} onChange={(e) => setP(i, { suggestedTasks: fromLines(e.target.value) })} /></Field>
              </div>
            </Card>
          ))}
        </>
      )}

      {tab === 'signals' && (
        <Card title="Signaux de classification propres au client">
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Complètent le moteur générique (score heuristique). Exemple : « portail achats » → Demande, poids 2.</p>
          <div className="space-y-2">
            {draft.classification.extraSignals.map((s, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input className={`${inputClass} col-span-4 font-mono text-xs`} value={s.pattern} onChange={(e) => setS(i, { pattern: e.target.value })} placeholder="motif (regex)" aria-label="Motif" />
                <select className={`${inputClass} col-span-2`} value={s.type} onChange={(e) => setS(i, { type: e.target.value as 'INCIDENT' })} aria-label="Type"><option value="INCIDENT">Incident</option><option value="DEMANDE">Demande</option></select>
                <input type="number" min={0} max={10} step={0.5} className={`${inputClass} col-span-1`} value={s.weight} onChange={(e) => setS(i, { weight: Number(e.target.value) })} aria-label="Poids" />
                <input className={`${inputClass} col-span-4`} value={s.label} onChange={(e) => setS(i, { label: e.target.value })} placeholder="justification affichée" aria-label="Libellé" />
                <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, classification: { ...draft.classification, extraSignals: draft.classification.extraSignals.filter((_, j) => j !== i) } })} aria-label="Supprimer"><Trash2 size={13} /></Button>
              </div>
            ))}
            <Button size="sm" onClick={() => setDraft({ ...draft, classification: { ...draft.classification, extraSignals: [...draft.classification.extraSignals, { pattern: '', type: 'DEMANDE', weight: 2, label: '' }] } })}><Plus size={12} /> Ajouter un signal</Button>
          </div>
        </Card>
      )}
      <div className="flex gap-2"><Button variant="primary" onClick={saveAll}>Enregistrer</Button><Button variant="ghost" onClick={() => setDraft(profile)}>Annuler</Button></div>
    </div>
  );
}
