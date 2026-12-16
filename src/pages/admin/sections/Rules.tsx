import { useEffect, useMemo, useState } from 'react';
import { Copy, FlaskConical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAdmin, fromCsvList, toCsvList } from '../store';
import { Button, Card, Field, SeverityBadge, StatusBadge, Toggle, inputClass } from '@/ui/kit';
import {
  ACTION_KEYS, ACTION_LABELS, FIELD_KEYS, FIELD_LABELS, QUALITY_ANALYZERS, RuleSchema,
  type ActionKey, type Check, type ClientProfile, type FieldCondition, type FieldKey, type Rule, type RuleConditions, type TicketType,
} from '@/core/types';
import { evaluate } from '@/core/compliance/engine';

const CHECK_LABELS: Record<Check['type'], string> = {
  required: 'Champ obligatoire',
  minLength: 'Longueur minimale',
  pattern: 'Format attendu (regex)',
  forbiddenValues: 'Valeurs interdites',
  allowedValues: 'Valeurs autorisées',
  quality: 'Analyse qualitative',
  consistency: 'Cohérence entre champs',
  referential: 'Correspondance à un référentiel',
  conditionalRequired: 'Présence conditionnelle',
  classification: 'Classification à confirmer (Incident/Demande)',
  acknowledgement: "Respect d'une consigne",
};
const ANALYZER_LABELS: Record<string, string> = {
  title: 'Titre', location: 'Localisation', phone: 'Numéro de rappel', equipment: 'Matériel', context: 'Contexte', description: 'Description',
  tasks: 'Tâches', analysis: 'Analyse', subject: 'Sujet', freeText: 'Texte libre générique',
};
const OPS: FieldCondition['op'][] = ['equals', 'notEquals', 'contains', 'notContains', 'matches', 'isEmpty', 'isNotEmpty', 'in'];
const OP_LABELS: Record<string, string> = { equals: 'est égal à', notEquals: 'est différent de', contains: 'contient', notContains: 'ne contient pas', matches: 'correspond (regex)', isEmpty: 'est vide', isNotEmpty: "n'est pas vide", in: 'est dans la liste' };

const emptyConditions = (): RuleConditions => ({ actions: ['escalate', 'transfer'], ticketTypes: [], categories: [], subcategories: [], subjects: [], priorities: [], assignmentGroups: [], fields: [] });

function defaultCheck(type: Check['type']): Check {
  switch (type) {
    case 'required': return { type, field: 'title' };
    case 'minLength': return { type, field: 'description', min: 30 };
    case 'pattern': return { type, field: 'equipment', pattern: '^PC-', flags: 'i' };
    case 'forbiddenValues': return { type, field: 'location', values: [] };
    case 'allowedValues': return { type, field: 'priority', values: [] };
    case 'quality': return { type, field: 'description', analyzer: 'description' };
    case 'consistency': return { type, kind: 'titleDescription' };
    case 'referential': return { type, field: 'subject', source: 'subjects' };
    case 'conditionalRequired': return { type, field: 'analysis', when: [{ field: 'priority', op: 'equals', value: 'P1 - Critique' }] };
    case 'classification': return { type };
    case 'acknowledgement': return { type, guidelineId: '' };
  }
}

function describeRule(r: Rule): string {
  const c = r.conditions;
  const parts: string[] = [];
  if (c.actions.length) parts.push(`Action = ${c.actions.map((a) => ACTION_LABELS[a]).join('/')}`);
  if (c.ticketTypes.length) parts.push(`Type = ${c.ticketTypes.map((t) => (t === 'INCIDENT' ? 'Incident' : 'Demande')).join('/')}`);
  if (c.categories.length) parts.push(`Catégorie ∈ {${c.categories.join(', ')}}`);
  if (c.priorities.length) parts.push(`Priorité ∈ {${c.priorities.join(', ')}}`);
  if (c.assignmentGroups.length) parts.push(`Groupe ∈ {${c.assignmentGroups.join(', ')}}`);
  if (c.subjects.length) parts.push(`Sujet ∈ {${c.subjects.join(', ')}}`);
  for (const f of c.fields) parts.push(`${FIELD_LABELS[f.field]} ${OP_LABELS[f.op]} ${Array.isArray(f.value) ? f.value.join('|') : f.value ?? ''}`);
  return parts.length ? `SI ${parts.join(' ET ')}` : 'Toujours';
}

function ChipToggle<T extends string>({ options, labels, value, onChange }: { options: readonly T[]; labels: Record<string, string>; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-electric-500 bg-electric-500 text-white' : 'border-slate-300 text-slate-600 dark:border-night-600 dark:text-slate-300'}`}>
            {labels[o] ?? o}
          </button>
        );
      })}
    </div>
  );
}

function ConditionsEditor({ value, onChange }: { value: RuleConditions; onChange: (c: RuleConditions) => void }) {
  return (
    <div className="space-y-3">
      <Field label="Actions concernées"><ChipToggle options={ACTION_KEYS} labels={ACTION_LABELS} value={value.actions} onChange={(actions) => onChange({ ...value, actions: actions as ActionKey[] })} /></Field>
      <Field label="Types de ticket" hint="Aucun = tous types"><ChipToggle options={['INCIDENT', 'DEMANDE'] as const} labels={{ INCIDENT: 'Incident', DEMANDE: 'Demande' }} value={value.ticketTypes} onChange={(ticketTypes) => onChange({ ...value, ticketTypes: ticketTypes as TicketType[] })} /></Field>
      <div className="grid gap-3 md:grid-cols-2">
        {(['categories', 'subcategories', 'subjects', 'priorities', 'assignmentGroups'] as const).map((k) => (
          <Field key={k} label={{ categories: 'Catégories', subcategories: 'Sous-catégories', subjects: 'Sujets', priorities: 'Priorités', assignmentGroups: 'Groupes de destination' }[k]} hint="Séparées par des virgules ; vide = toutes">
            <input className={inputClass} value={toCsvList(value[k])} onChange={(e) => onChange({ ...value, [k]: fromCsvList(e.target.value) })} />
          </Field>
        ))}
      </div>
      <Field label="Conditions particulières sur les champs">
        <div className="space-y-1.5">
          {value.fields.map((f, i) => (
            <div key={i} className="flex gap-1.5">
              <select className={inputClass} value={f.field} onChange={(e) => onChange({ ...value, fields: value.fields.map((x, j) => (j === i ? { ...x, field: e.target.value as FieldKey } : x)) })}>
                {FIELD_KEYS.map((k) => <option key={k} value={k}>{FIELD_LABELS[k]}</option>)}
              </select>
              <select className={inputClass} value={f.op} onChange={(e) => onChange({ ...value, fields: value.fields.map((x, j) => (j === i ? { ...x, op: e.target.value as FieldCondition['op'] } : x)) })}>
                {OPS.map((o) => <option key={o} value={o}>{OP_LABELS[o]}</option>)}
              </select>
              {f.op !== 'isEmpty' && f.op !== 'isNotEmpty' && (
                <input className={inputClass} value={Array.isArray(f.value) ? f.value.join(', ') : f.value ?? ''} placeholder="valeur"
                  onChange={(e) => onChange({ ...value, fields: value.fields.map((x, j) => (j === i ? { ...x, value: f.op === 'in' ? fromCsvList(e.target.value) : e.target.value } : x)) })} />
              )}
              <Button size="sm" variant="ghost" onClick={() => onChange({ ...value, fields: value.fields.filter((_, j) => j !== i) })} aria-label="Supprimer la condition"><Trash2 size={13} /></Button>
            </div>
          ))}
          <Button size="sm" onClick={() => onChange({ ...value, fields: [...value.fields, { field: 'description', op: 'contains', value: '' }] })}><Plus size={12} /> Ajouter une condition</Button>
        </div>
      </Field>
    </div>
  );
}

function CheckEditor({ check, onChange, profile }: { check: Check; onChange: (c: Check) => void; profile: ClientProfile }) {
  const fieldSelect = (field: FieldKey) => (
    <Field label="Champ">
      <select className={inputClass} value={field} onChange={(e) => onChange({ ...check, field: e.target.value as FieldKey } as Check)}>
        {FIELD_KEYS.map((k) => <option key={k} value={k}>{FIELD_LABELS[k]}</option>)}
      </select>
    </Field>
  );
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Type de contrôle">
        <select className={inputClass} value={check.type} onChange={(e) => onChange(defaultCheck(e.target.value as Check['type']))}>
          {Object.entries(CHECK_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      {'field' in check && fieldSelect(check.field)}
      {check.type === 'minLength' && <Field label="Minimum (caractères)"><input type="number" className={inputClass} value={check.min} onChange={(e) => onChange({ ...check, min: Math.max(1, Number(e.target.value)) })} /></Field>}
      {check.type === 'pattern' && <Field label="Expression régulière"><input className={`${inputClass} font-mono`} value={check.pattern} onChange={(e) => onChange({ ...check, pattern: e.target.value })} /></Field>}
      {(check.type === 'forbiddenValues' || check.type === 'allowedValues') && (
        <Field label="Valeurs (séparées par des virgules)"><input className={inputClass} value={toCsvList(check.values)} onChange={(e) => onChange({ ...check, values: fromCsvList(e.target.value) })} /></Field>
      )}
      {check.type === 'quality' && (
        <Field label="Analyseur">
          <select className={inputClass} value={check.analyzer} onChange={(e) => onChange({ ...check, analyzer: e.target.value as typeof check.analyzer })}>
            {QUALITY_ANALYZERS.map((a) => <option key={a} value={a}>{ANALYZER_LABELS[a]}</option>)}
          </select>
        </Field>
      )}
      {check.type === 'consistency' && (
        <Field label="Cohérence">
          <select className={inputClass} value={check.kind} onChange={(e) => onChange({ ...check, kind: e.target.value as typeof check.kind })}>
            <option value="titleDescription">Titre / description</option><option value="subjectContent">Sujet / description</option><option value="tasksVsAnalysis">Tâches / analyse</option><option value="categoryType">Catégorie / type de ticket</option>
          </select>
        </Field>
      )}
      {check.type === 'referential' && (
        <Field label="Référentiel">
          <select className={inputClass} value={check.source} onChange={(e) => onChange({ ...check, source: e.target.value as typeof check.source })}>
            <option value="subjects">Sujets</option><option value="categories">Catégories</option><option value="subcategories">Sous-catégories</option><option value="assignmentGroups">Groupes d'affectation</option>
          </select>
        </Field>
      )}
      {check.type === 'conditionalRequired' && (
        <Field label="Requis si (champ = valeur)">
          <div className="flex gap-1.5">
            <select className={inputClass} value={check.when[0].field} onChange={(e) => onChange({ ...check, when: [{ ...check.when[0], field: e.target.value as FieldKey }] })}>
              {FIELD_KEYS.map((k) => <option key={k} value={k}>{FIELD_LABELS[k]}</option>)}
            </select>
            <input className={inputClass} value={String(check.when[0].value ?? '')} onChange={(e) => onChange({ ...check, when: [{ ...check.when[0], op: 'equals', value: e.target.value }] })} />
          </div>
        </Field>
      )}
      {check.type === 'acknowledgement' && (
        <Field label="Consigne à valider">
          <select className={inputClass} value={check.guidelineId} onChange={(e) => onChange({ ...check, guidelineId: e.target.value })}>
            <option value="">— Choisir —</option>
            {profile.guidelines.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </Field>
      )}
    </div>
  );
}

const SAMPLE_FIELDS: FieldKey[] = ['ticketType', 'title', 'location', 'callbackNumber', 'equipment', 'context', 'description', 'tasks', 'analysis', 'subject', 'category', 'priority', 'assignmentGroup'];

function RuleTester({ rule, profile }: { rule: Rule; profile: ClientProfile }) {
  const [values, setValues] = useState<Partial<Record<FieldKey, string>>>({ ticketType: 'Incident' });
  const [action, setAction] = useState<ActionKey>('escalate');
  const result = useMemo(() => {
    const snapshot = Object.fromEntries(SAMPLE_FIELDS.map((k) => [k, { detected: true, value: values[k] ?? '' }]));
    return evaluate({ ...profile, rules: [rule] }, snapshot, { action });
  }, [values, action, rule, profile]);
  const r = result.applicable[0];
  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-3">
        {SAMPLE_FIELDS.map((k) => (
          <Field key={k} label={FIELD_LABELS[k]}>
            <input className={`${inputClass} text-xs`} value={values[k] ?? ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
          </Field>
        ))}
        <Field label="Action testée">
          <select className={inputClass} value={action} onChange={(e) => setAction(e.target.value as ActionKey)}>
            {ACTION_KEYS.map((a) => <option key={a} value={a}>{ACTION_LABELS[a]}</option>)}
          </select>
        </Field>
      </div>
      <div className="rounded-md bg-slate-100 p-3 text-sm dark:bg-night-800" data-testid="rule-test-result">
        {r ? (
          <>
            <div className="flex items-center gap-2"><StatusBadge status={r.status} severity={r.severity} /> <SeverityBadge severity={r.severity} /> <span>{result.escalationAllowed ? 'Escalade autorisée' : 'Escalade bloquée'}</span></div>
            <ul className="mt-1 list-disc pl-5 text-xs">{r.details.map((d, i) => <li key={i}>{d}</li>)}</ul>
          </>
        ) : (
          <span className="text-slate-500">Règle non applicable dans ce contexte (conditions non remplies).</span>
        )}
      </div>
      <p className="text-xs text-slate-500">Données de test fictives, non enregistrées.</p>
    </div>
  );
}

function RuleEditor({ initial, profile, onCancel, onSave }: { initial: Rule; profile: ClientProfile; onCancel: () => void; onSave: (r: Rule) => void }) {
  const [rule, setRule] = useState<Rule>(initial);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'edit' | 'test' | 'exceptions'>('edit');
  const submit = () => {
    const parsed = RuleSchema.safeParse(rule);
    if (!parsed.success) return setError(parsed.error.issues.map((i) => `${i.path.join('.')} — ${i.message}`).join(' ; '));
    onSave(parsed.data);
  };
  return (
    <Card title={initial.name ? `Règle : ${initial.name}` : 'Nouvelle règle'} actions={
      <div className="flex gap-1">
        {(['edit', 'exceptions', 'test'] as const).map((t) => <Button key={t} size="sm" variant={tab === t ? 'primary' : 'ghost'} onClick={() => setTab(t)}>{{ edit: 'Définition', exceptions: `Exceptions (${rule.exceptions.length})`, test: 'Tester' }[t]}</Button>)}
      </div>
    }>
      {tab === 'edit' && (
        <div className="space-y-5">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Nom"><input className={inputClass} value={rule.name} onChange={(e) => setRule({ ...rule, name: e.target.value })} /></Field>
            <Field label="Identifiant"><input className={`${inputClass} font-mono`} value={rule.id} onChange={(e) => setRule({ ...rule, id: e.target.value.replace(/[^a-z0-9-]/gi, '-').toLowerCase() })} /></Field>
            <Field label="Critère du référentiel (checklist)">
              <select className={inputClass} value={rule.criterion ?? ''} onChange={(e) => setRule({ ...rule, criterion: (e.target.value || undefined) as FieldKey | undefined })}>
                <option value="">— Aucun —</option>
                {FIELD_KEYS.map((k) => <option key={k} value={k}>{FIELD_LABELS[k]}</option>)}
              </select>
            </Field>
            <Field label="Criticité (non-conformité)">
              <select className={inputClass} value={rule.severity} onChange={(e) => setRule({ ...rule, severity: e.target.value as Rule['severity'] })}>
                <option value="BLOCKER">BLOCKER — bloquant</option><option value="WARNING">WARNING — avertissement</option><option value="INFO">INFO — conseil</option>
              </select>
            </Field>
            <Field label="Criticité (résultat incertain « à confirmer »)">
              <select className={inputClass} value={rule.uncertainSeverity} onChange={(e) => setRule({ ...rule, uncertainSeverity: e.target.value as Rule['severity'] })}>
                <option value="BLOCKER">BLOCKER</option><option value="WARNING">WARNING</option><option value="INFO">INFO</option>
              </select>
            </Field>
            <div className="pt-6"><Toggle checked={rule.enabled} onChange={(v) => setRule({ ...rule, enabled: v })} label="Règle active" /></div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 dark:border-night-700">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-electric-600">Si</div>
            <ConditionsEditor value={rule.conditions} onChange={(conditions) => setRule({ ...rule, conditions })} />
          </div>
          <div className="rounded-md border border-slate-200 p-3 dark:border-night-700">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-electric-600">Alors vérifier</div>
            <CheckEditor check={rule.check} profile={profile} onChange={(check) => setRule({ ...rule, check })} />
          </div>
          <div className="rounded-md border border-slate-200 p-3 dark:border-night-700">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-electric-600">Sinon</div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Message affiché"><input className={inputClass} value={rule.message} onChange={(e) => setRule({ ...rule, message: e.target.value })} /></Field>
              <Field label="Correction attendue"><input className={inputClass} value={rule.fixHint} onChange={(e) => setRule({ ...rule, fixHint: e.target.value })} /></Field>
              <Field label="Consignes associées" hint="Identifiants séparés par des virgules"><input className={inputClass} value={toCsvList(rule.guidelineIds)} onChange={(e) => setRule({ ...rule, guidelineIds: fromCsvList(e.target.value) })} /></Field>
              <Field label="Description"><input className={inputClass} value={rule.description} onChange={(e) => setRule({ ...rule, description: e.target.value })} /></Field>
            </div>
            <p className="mt-2 text-xs text-slate-500">En mode blocage, une anomalie BLOCKER bloque l'escalade et affiche ce message ; WARNING et INFO sont affichés sans bloquer.</p>
          </div>
        </div>
      )}
      {tab === 'exceptions' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">Une exception rend la règle « non applicable » lorsque ses conditions sont remplies. Toute exception doit être explicitement validée.</p>
          {rule.exceptions.map((ex, i) => (
            <div key={ex.id} className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-night-700">
              <div className="grid gap-2 md:grid-cols-3">
                <Field label="Description"><input className={inputClass} value={ex.description} onChange={(e) => setRule({ ...rule, exceptions: rule.exceptions.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) })} /></Field>
                <Field label="Validée par"><input className={inputClass} value={ex.approvedBy} onChange={(e) => setRule({ ...rule, exceptions: rule.exceptions.map((x, j) => (j === i ? { ...x, approvedBy: e.target.value } : x)) })} /></Field>
                <Field label="Date de validation"><input type="date" className={inputClass} value={ex.approvedAt} onChange={(e) => setRule({ ...rule, exceptions: rule.exceptions.map((x, j) => (j === i ? { ...x, approvedAt: e.target.value } : x)) })} /></Field>
              </div>
              <ConditionsEditor value={ex.conditions} onChange={(conditions) => setRule({ ...rule, exceptions: rule.exceptions.map((x, j) => (j === i ? { ...x, conditions } : x)) })} />
              <Button size="sm" variant="ghost" onClick={() => setRule({ ...rule, exceptions: rule.exceptions.filter((_, j) => j !== i) })}><Trash2 size={12} /> Supprimer l'exception</Button>
            </div>
          ))}
          <Button size="sm" onClick={() => setRule({ ...rule, exceptions: [...rule.exceptions, { id: `ex-${Date.now()}`, description: '', approvedBy: '', approvedAt: '', conditions: { ...emptyConditions(), actions: [] } }] })}><Plus size={12} /> Ajouter une exception</Button>
        </div>
      )}
      {tab === 'test' && <RuleTester rule={rule} profile={profile} />}
      {error && <div className="mt-3 rounded bg-block-50 p-2 text-sm text-block-700">{error}</div>}
      <div className="mt-4 flex gap-2"><Button variant="primary" onClick={submit}>Valider la règle</Button><Button variant="ghost" onClick={onCancel}>Annuler</Button></div>
    </Card>
  );
}

export function Rules() {
  const { profile, save } = useAdmin();
  const [editing, setEditing] = useState<{ rule: Rule; index: number } | null>(null);
  useEffect(() => setEditing(null), [profile?.id]);
  if (!profile) return null;

  const persist = (rules: Rule[], label: string) => void save({ ...profile, rules }, label);
  const newRule = (): Rule => ({
    id: `${profile.id}-regle-${Date.now().toString(36)}`, name: '', description: '', enabled: true, severity: 'BLOCKER', uncertainSeverity: 'WARNING',
    conditions: emptyConditions(), check: { type: 'required', field: 'title' }, message: '', fixHint: '', guidelineIds: [], exceptions: [],
  });

  if (editing) {
    return (
      <RuleEditor initial={editing.rule} profile={profile} onCancel={() => setEditing(null)} onSave={(r) => {
        const rules = [...profile.rules];
        if (editing.index >= 0) rules[editing.index] = r;
        else rules.push(r);
        persist(rules, editing.index >= 0 ? `Règle modifiée : ${r.name}` : `Règle créée : ${r.name}`);
        setEditing(null);
      }} />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600 dark:text-slate-300">{profile.rules.length} règle(s) · référentiel version {profile.version}. Toute modification est versionnée et restaurable.</p>
        <Button variant="primary" onClick={() => setEditing({ rule: newRule(), index: -1 })}><Plus size={14} /> Nouvelle règle</Button>
      </div>
      <div className="space-y-2" data-testid="rules-list">
        {profile.rules.map((r, i) => (
          <div key={r.id} className={`flex items-start gap-3 rounded-lg border bg-white p-3 dark:bg-night-900 ${r.enabled ? 'border-slate-200 dark:border-night-700' : 'border-dashed border-slate-300 opacity-60'}`}>
            <div className="pt-0.5"><Toggle checked={r.enabled} onChange={(v) => persist(profile.rules.map((x, j) => (j === i ? { ...x, enabled: v } : x)), `${v ? 'Activation' : 'Désactivation'} : ${r.name}`)} label="" /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{r.name}</span><SeverityBadge severity={r.severity} />{r.criterion && <span className="rounded bg-electric-50 px-1.5 py-0.5 text-[10px] text-electric-700 dark:bg-electric-800/30 dark:text-electric-200">Critère : {FIELD_LABELS[r.criterion]}</span>}{r.exceptions.length > 0 && <span className="text-[10px] text-warn-700">{r.exceptions.length} exception(s)</span>}</div>
              <div className="mt-0.5 text-xs text-slate-500"><span className="font-semibold">{describeRule(r)}</span> → {CHECK_LABELS[r.check.type]}{'field' in r.check ? ` (${FIELD_LABELS[r.check.field]})` : ''}</div>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setEditing({ rule: r, index: i })} aria-label="Modifier"><Pencil size={13} /></Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing({ rule: { ...structuredClone(r), id: `${r.id}-copie-${Date.now().toString(36)}`, name: `${r.name} (copie)` }, index: -1 })} aria-label="Dupliquer"><Copy size={13} /></Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing({ rule: r, index: i })} aria-label="Tester"><FlaskConical size={13} /></Button>
              <Button size="sm" variant="ghost" onClick={() => confirm(`Supprimer la règle « ${r.name} » ?`) && persist(profile.rules.filter((_, j) => j !== i), `Règle supprimée : ${r.name}`)} aria-label="Supprimer"><Trash2 size={13} /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
