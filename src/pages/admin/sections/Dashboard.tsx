import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Database, Download, Trash2 } from 'lucide-react';
import { useAdmin, download } from '../store';
import { Button, Card, Field, inputClass } from '@/ui/kit';
import { FIELD_LABELS } from '@/core/types';
import { computeKpis, eventsToCsv, filterEvents, generateDemoEvents, getEvents, type StatEvent, type StatsFilter } from '@/stats/stats';
import { KEYS, writeList } from '@/storage/store';

/** Palette : une teinte de marque pour les séries uniques, catégories 1/2 pour Incident/Demande, statuts réservés aux issues. */
const BRAND = '#2F6BFF';
const CAT = { INCIDENT: '#257de0', DEMANDE: '#f47230' } as Record<string, string>;
const STATUS = { allowed: '#16A34A', blocked: '#DC2626', observed: '#D97706', derogation: '#7C3AED' };
const AXIS = { fontSize: 11, fill: '#64748b' };

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-night-700 dark:bg-night-900" title={hint}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="text-[10px] leading-tight text-slate-400">{hint}</div>}
    </div>
  );
}

export function Dashboard() {
  const { profile, notify } = useAdmin();
  const [events, setEvents] = useState<StatEvent[]>([]);
  const [filter, setFilter] = useState<StatsFilter>({ includeDemo: true });

  const load = useCallback(async () => {
    if (profile) setEvents(await getEvents(profile.id));
  }, [profile]);
  useEffect(() => void load(), [load]);

  const filtered = useMemo(() => filterEvents(events, filter), [events, filter]);
  const k = useMemo(() => computeKpis(filtered), [filtered]);
  const categories = useMemo(() => [...new Set(events.map((e) => e.category).filter(Boolean))].sort(), [events]);
  const subjects = useMemo(() => [...new Set(events.map((e) => e.subject ?? '').filter(Boolean))].sort(), [events]);
  const rules = useMemo(() => [...new Set(events.flatMap((e) => e.failedRules))].sort(), [events]);
  const ruleName = (id: string) => profile?.rules.find((r) => r.id === id)?.name ?? id;
  const hasDemo = events.some((e) => e.demo);

  if (!profile) return null;

  const outcomes = [
    { name: 'Autorisées', value: k.allowed, color: STATUS.allowed },
    { name: 'Bloquées', value: k.blocked, color: STATUS.blocked },
    { name: 'Auraient été bloquées (observation)', value: k.observedWouldBlock, color: STATUS.observed },
    { name: 'Dérogations', value: k.derogations, color: STATUS.derogation },
  ];
  const fields = k.byField.slice(0, 9).map((f) => ({ name: FIELD_LABELS[f.field], value: f.count }));
  const types = k.byType.map((t) => ({ name: t.type === 'INCIDENT' ? 'Incident' : t.type === 'DEMANDE' ? 'Demande' : t.type, value: t.count, color: CAT[t.type] ?? '#94a3b8' }));

  const seedDemo = async () => {
    const real = events.filter((e) => !e.demo);
    await writeList(KEYS.stats(profile.id), [...real, ...generateDemoEvents(profile.code)]);
    await load();
    notify('success', 'Données de démonstration fictives générées (marquées « démo », purgeables).');
  };
  const purgeDemo = async () => {
    await writeList(KEYS.stats(profile.id), events.filter((e) => !e.demo));
    await load();
    notify('success', 'Données de démonstration supprimées.');
  };

  return (
    <div className="space-y-5">
      {/* Filtres : une seule ligne au-dessus des graphiques */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-night-700 dark:bg-night-900">
        <Field label="Du"><input type="date" className={inputClass} value={filter.from ?? ''} onChange={(e) => setFilter({ ...filter, from: e.target.value || undefined })} /></Field>
        <Field label="Au"><input type="date" className={inputClass} value={filter.to ?? ''} onChange={(e) => setFilter({ ...filter, to: e.target.value || undefined })} /></Field>
        <Field label="Type">
          <select className={inputClass} value={filter.ticketType ?? ''} onChange={(e) => setFilter({ ...filter, ticketType: e.target.value as StatsFilter['ticketType'] })}>
            <option value="">Tous</option><option value="INCIDENT">Incident</option><option value="DEMANDE">Demande</option>
          </select>
        </Field>
        <Field label="Catégorie">
          <select className={inputClass} value={filter.category ?? ''} onChange={(e) => setFilter({ ...filter, category: e.target.value })}>
            <option value="">Toutes</option>{categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Sujet">
          <select className={inputClass} value={filter.subject ?? ''} onChange={(e) => setFilter({ ...filter, subject: e.target.value })}>
            <option value="">Tous</option>{subjects.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Non-conformité">
          <select className={inputClass} value={filter.rule ?? ''} onChange={(e) => setFilter({ ...filter, rule: e.target.value })}>
            <option value="">Toutes</option>{rules.map((r) => <option key={r} value={r}>{ruleName(r)}</option>)}
          </select>
        </Field>
        <Field label="Criticité">
          <select className={inputClass} value={filter.severity ?? ''} onChange={(e) => setFilter({ ...filter, severity: e.target.value as StatsFilter['severity'] })}>
            <option value="">Toutes</option><option value="blocked">Avec anomalie bloquante</option><option value="compliant">Sans anomalie bloquante</option>
          </select>
        </Field>
        <label className="flex items-center gap-1.5 pb-2 text-sm"><input type="checkbox" checked={!!filter.includeDemo} onChange={(e) => setFilter({ ...filter, includeDemo: e.target.checked })} /> Inclure la démo</label>
        <div className="ml-auto flex gap-2 pb-0.5">
          <Button onClick={() => download(`itsm-guardian-${profile.code}-statistiques.csv`, eventsToCsv(filtered), 'text/csv')}><Download size={14} /> CSV</Button>
          {hasDemo ? <Button variant="ghost" onClick={() => void purgeDemo()}><Trash2 size={14} /> Purger la démo</Button> : <Button variant="ghost" onClick={() => void seedDemo()} data-testid="seed-demo"><Database size={14} /> Données de démo</Button>}
        </div>
      </div>

      {hasDemo && filter.includeDemo && <div className="rounded-md bg-warn-50 px-3 py-2 text-sm text-warn-700">Affichage incluant des <strong>données fictives de démonstration</strong>.</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8" data-testid="kpis">
        <Kpi label="Tickets contrôlés" value={k.ticketsChecked} />
        <Kpi label="Tentatives d'escalade" value={k.attempts} />
        <Kpi label="Escalades autorisées" value={k.allowed} />
        <Kpi label="Escalades bloquées" value={k.blocked} hint={k.observedWouldBlock ? `+ ${k.observedWouldBlock} en observation` : undefined} />
        <Kpi label="Conformité au 1er contrôle" value={`${k.firstCheckComplianceRate}%`} />
        <Kpi label="Conformité avant escalade" value={`${k.preEscalationComplianceRate}%`} />
        <Kpi label="Anomalies corrigées" value={k.correctedAnomalies} hint="Constatées lors d'une tentative ultérieure" />
        <Kpi label="Couverture moyenne" value={`${k.avgCoverage}%`} />
        <Kpi label="Classifications incohérentes" value={k.classificationMismatches} />
        <Kpi label="Corrections Incident/Demande" value={k.typeCorrections} />
        <Kpi label="Dérogations" value={k.derogations} />
        <Kpi label="Score moyen" value={`${k.avgScore}%`} />
      </div>

      {k.attempts === 0 ? (
        <Card><p className="text-sm text-slate-500">Aucune tentative d'escalade enregistrée pour ces filtres. Utilisez le simulateur ou générez des données de démonstration.</p></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Évolution de la conformité avant escalade (%)">
            <div className="h-56">
              <ResponsiveContainer>
                <LineChart data={k.timeline} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={AXIS} tickFormatter={(d: string) => d.slice(5)} />
                  <YAxis domain={[0, 100]} tick={AXIS} />
                  <Tooltip formatter={(v: number) => [`${v}%`, 'Conformité']} labelFormatter={(d: string) => new Date(d).toLocaleDateString('fr-FR')} />
                  <Line type="monotone" dataKey="rate" stroke={BRAND} strokeWidth={2} dot={false} activeDot={{ r: 5 }} name="Conformité" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Issues des tentatives">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={outcomes} layout="vertical" margin={{ top: 4, right: 24, left: 40, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={AXIS} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" tick={AXIS} width={170} />
                  <Tooltip />
                  <Bar dataKey="value" name="Tentatives" radius={[0, 4, 4, 0]} barSize={16} label={{ position: 'right', fontSize: 11, fill: '#475569' }}>
                    {outcomes.map((o) => <Cell key={o.name} fill={o.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500">Une escalade bloquée n'est pas une non-conformité définitivement évitée : les corrections sont comptées lorsqu'une tentative ultérieure est observée.</p>
          </Card>
          <Card title="Champs les plus souvent en anomalie">
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={fields} layout="vertical" margin={{ top: 4, right: 24, left: 20, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={AXIS} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" tick={AXIS} width={140} />
                  <Tooltip />
                  <Bar dataKey="value" name="Anomalies" fill={BRAND} radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Répartition Incidents / Demandes (tentatives)">
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={types} margin={{ top: 16, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={AXIS} />
                  <YAxis tick={AXIS} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="value" name="Tentatives" radius={[4, 4, 0, 0]} barSize={48} label={{ position: 'top', fontSize: 11, fill: '#475569' }}>
                    {types.map((t) => <Cell key={t.name} fill={t.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Statistiques par catégorie">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Catégorie</th><th className="text-right">Tentatives</th><th className="text-right">Bloquées</th><th className="text-right">Conformité</th></tr></thead>
              <tbody>
                {k.byCategory.map((c) => (
                  <tr key={c.category} className="border-t border-slate-100 dark:border-night-800">
                    <td className="py-1.5">{c.category}</td><td className="text-right tabular-nums">{c.attempts}</td><td className="text-right tabular-nums">{c.blocked}</td>
                    <td className="text-right tabular-nums">{c.attempts ? Math.round(((c.attempts - c.blocked) / c.attempts) * 100) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title="Répartition des non-conformités (règles)">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Règle</th><th className="text-right">Occurrences</th></tr></thead>
              <tbody>
                {k.byRule.slice(0, 12).map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 dark:border-night-800"><td className="py-1.5">{ruleName(r.id)}</td><td className="text-right tabular-nums">{r.count}</td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
      <p className="text-xs text-slate-500">
        Statistiques locales, pseudonymisées (référence de ticket hachée), sans contenu de ticket ni donnée personnelle. Les statistiques individuelles par technicien ne sont pas
        collectées : elles nécessiteraient une validation préalable (RGPD, information des salariés, instances représentatives).
      </p>
    </div>
  );
}
