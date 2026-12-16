import { useEffect, useState } from 'react';
import { Activity, Building2, CheckCircle2, ListChecks, PlugZap, ShieldAlert } from 'lucide-react';
import { useAdmin } from '../store';
import { Card } from '@/ui/kit';
import { computeKpis, filterEvents, getEvents, type Kpis } from '@/stats/stats';
import { readDiagnostics } from '@/storage/diagnostics';

function Stat({ label, value, sub, icon }: { label: string; value: string | number; sub?: string; icon: JSX.Element }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-night-700 dark:bg-night-900">
      <div className="flex items-center justify-between text-sm text-slate-500">
        {label}
        <span className="text-electric-500">{icon}</span>
      </div>
      <div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Overview() {
  const { clients, profile } = useAdmin();
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [diag, setDiag] = useState<Awaited<ReturnType<typeof readDiagnostics>>>(null);

  useEffect(() => {
    if (!profile) return;
    void getEvents(profile.id).then((ev) => setKpis(computeKpis(filterEvents(ev, { includeDemo: true }))));
    void readDiagnostics(profile.id).then(setDiag);
  }, [profile]);

  if (!profile) return <div>Aucun client configuré.</div>;
  const activeRules = profile.rules.filter((r) => r.enabled);
  const fieldsDetected = diag?.fields.filter((f) => f.detected).length ?? 0;
  const fieldsConfigured = diag?.fields.filter((f) => f.configured).length ?? 0;
  const simulatorOnly = profile.fields.length > 0 && profile.fields.every((f) => f.source === 'simulator');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Clients configurés" value={clients.length} sub={`${clients.filter((c) => c.enabled).length} actif(s)`} icon={<Building2 size={18} />} />
        <Stat label="Règles actives" value={activeRules.length} sub={`${activeRules.filter((r) => r.severity === 'BLOCKER').length} bloquante(s)`} icon={<ListChecks size={18} />} />
        <Stat label="Version du référentiel" value={`v${profile.version}`} sub={profile.updatedAt ? new Date(profile.updatedAt).toLocaleString('fr-FR') : ''} icon={<Activity size={18} />} />
        <Stat label="Conformité avant escalade" value={kpis ? `${kpis.preEscalationComplianceRate}%` : '—'} sub={kpis ? `${kpis.attempts} tentative(s)` : ''} icon={<CheckCircle2 size={18} />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="État de l'intégration" icon={<PlugZap size={14} />}>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span>ITSM</span><strong>{profile.itsm === 'easyvista' ? 'EasyVista (adaptateur configurable)' : `${profile.itsm} (préversion)`}</strong></li>
            <li className="flex justify-between"><span>URL autorisées</span><strong>{profile.urlPatterns.length}</strong></li>
            <li className="flex justify-between"><span>Champs associés</span><strong>{profile.fields.filter((f) => f.selectors.length).length}</strong></li>
            <li className="flex justify-between"><span>Actions associées</span><strong>{profile.actions.filter((a) => a.selectors.length).length}/3</strong></li>
            <li className="flex justify-between"><span>Dernier diagnostic</span><strong>{diag ? `${fieldsDetected}/${fieldsConfigured} champs détectés — ${new Date(diag.at).toLocaleString('fr-FR')}` : 'Aucun'}</strong></li>
            <li className="flex justify-between"><span>API EasyVista / backend</span><strong className="text-slate-500">Non connecté (prévu phase 8)</strong></li>
          </ul>
          {simulatorOnly && (
            <div className="mt-3 rounded-md bg-warn-50 p-3 text-sm text-warn-700">
              Les sélecteurs actuels proviennent du <strong>simulateur</strong>. Avant le pilote réel, associez les champs sur l'EasyVista de {profile.name} (mode
              observation, après inspection autorisée).
            </div>
          )}
        </Card>
        <Card title="Fonctionnalités et politique" icon={<ShieldAlert size={14} />}>
          <ul className="space-y-2 text-sm">
            {[
              ['Contrôle avant escalade', profile.features.preEscalationControl],
              ['Assistant de qualification', profile.features.qualificationAssistant],
              ['Classification Incident/Demande', profile.features.classification],
              ['Assistance rédactionnelle', profile.features.writingAssistant],
              ['Dérogations', profile.derogation.enabled],
            ].map(([l, v]) => (
              <li key={String(l)} className="flex justify-between">
                <span>{l}</span>
                <strong className={v ? 'text-ok-700' : 'text-slate-500'}>{v ? 'Activé' : 'Désactivé'}</strong>
              </li>
            ))}
            <li className="flex justify-between"><span>Mode</span><strong>{profile.enforcementMode === 'blocking' ? 'Blocage' : 'Observation'}</strong></li>
            <li className="flex justify-between"><span>Champ non détecté</span><strong>{profile.unverifiablePolicy === 'block' ? 'Bloquant' : 'Avertissement'}</strong></li>
          </ul>
        </Card>
      </div>
      {kpis && kpis.attempts > 0 && (
        <Card title="Indicateurs qualité (synthèse)">
          <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-5">
            <div><div className="text-slate-500">Tickets contrôlés</div><div className="text-lg font-semibold">{kpis.ticketsChecked}</div></div>
            <div><div className="text-slate-500">Escalades bloquées</div><div className="text-lg font-semibold">{kpis.blocked}</div></div>
            <div><div className="text-slate-500">Escalades autorisées</div><div className="text-lg font-semibold">{kpis.allowed}</div></div>
            <div><div className="text-slate-500">Anomalies corrigées</div><div className="text-lg font-semibold">{kpis.correctedAnomalies}</div></div>
            <div><div className="text-slate-500">Couverture moyenne</div><div className="text-lg font-semibold">{kpis.avgCoverage}%</div></div>
          </div>
        </Card>
      )}
    </div>
  );
}
