import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useAdmin } from '../store';
import { Button, Card } from '@/ui/kit';
import { getAudit, addAudit, type AuditEntry } from '@/stats/audit';
import { getVersions, restoreVersion, type VersionEntry } from '@/storage/store';

const TYPE_LABELS: Record<string, string> = { derogation: 'Dérogation', config: 'Configuration', mode: 'Mode', purge: 'Purge', import: 'Import', restore: 'Restauration' };

export function AuditVersions() {
  const { profile, reload, notify } = useAdmin();
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [versions, setVersions] = useState<VersionEntry[]>([]);
  useEffect(() => {
    if (!profile) return;
    void getAudit(profile.id).then((a) => setAudit([...a].reverse()));
    void getVersions(profile.id).then(setVersions);
  }, [profile]);
  if (!profile) return null;

  const restore = async (v: number) => {
    if (!confirm(`Restaurer la version ${v} ? La configuration actuelle sera elle-même archivée.`)) return;
    try {
      const saved = await restoreVersion(profile.id, v);
      await addAudit(profile.id, { client: profile.code, type: 'restore', details: `Version ${v} restaurée (nouvelle version ${saved.version})` });
      await reload();
      notify('success', `Version ${v} restaurée.`);
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card title={`Versions du référentiel (${versions.length})`} icon={<History size={14} />}>
        <div className="mb-2 text-sm">Version actuelle : <strong>v{profile.version}</strong> — {new Date(profile.updatedAt || Date.now()).toLocaleString('fr-FR')}</div>
        {!versions.length && <p className="text-sm text-slate-500">Aucune version antérieure.</p>}
        <ul className="divide-y divide-slate-100 dark:divide-night-800">
          {versions.map((v) => (
            <li key={`${v.version}-${v.savedAt}`} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-12 font-mono font-semibold">v{v.version}</span>
              <span className="flex-1">
                {v.label}
                <span className="block text-xs text-slate-500">remplacée le {new Date(v.savedAt).toLocaleString('fr-FR')} · {v.profile.rules.length} règle(s) · mode {v.profile.enforcementMode}</span>
              </span>
              <Button size="sm" onClick={() => void restore(v.version)}><RotateCcw size={12} /> Restaurer</Button>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={`Journal d'audit local (${audit.length})`}>
        <p className="mb-2 text-xs text-slate-500">Les noms déclarés ne sont pas authentifiés dans le MVP local. Références de ticket pseudonymisées.</p>
        <ul className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto dark:divide-night-800">
          {audit.map((a) => (
            <li key={a.id} className="py-2 text-sm">
              <div className="flex justify-between"><strong>{TYPE_LABELS[a.type] ?? a.type}</strong><span className="text-xs text-slate-500">{new Date(a.ts).toLocaleString('fr-FR')}</span></div>
              {a.details && <div className="text-slate-600 dark:text-slate-300">{a.details}</div>}
              {a.type === 'derogation' && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Motif : {a.reason} · Validation déclarée : {a.declaredBy || '—'} · Ticket : <span className="font-mono">{a.ticket}</span> · Expire : {a.expiresAt ? new Date(a.expiresAt).toLocaleString('fr-FR') : '—'}
                  {a.justification && <div className="italic">« {a.justification} »</div>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
