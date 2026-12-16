import { useAdmin, download } from '../store';
import { Button, Card, Toggle } from '@/ui/kit';
import { factoryReset, purgeCollectedData, listClients, getClient } from '@/storage/store';
import { addAudit } from '@/stats/audit';
import { getLogs } from '@/logging/logger';

export function Security() {
  const { settings, updateSettings, profile, reload, notify } = useAdmin();
  if (!settings || !profile) return null;

  const exportAll = async () => {
    const clients = await Promise.all((await listClients()).map((c) => getClient(c.id)));
    download('itsm-guardian-configurations.json', JSON.stringify({ exportedAt: new Date().toISOString(), clients: clients.filter(Boolean) }, null, 2));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Paramètres de l'extension">
        <div className="space-y-4">
          <Toggle checked={settings.adminMode} onChange={(v) => void updateSettings({ adminMode: v })} label="Mode administrateur dans le panneau" description="Affiche l'onglet Config (association visuelle, diagnostic) sur les pages ITSM. À réserver aux Team Leaders." />
          <Toggle checked={settings.statsEnabled} onChange={(v) => void updateSettings({ statsEnabled: v })} label="Statistiques locales" description="Événements pseudonymisés, sans contenu de ticket." />
          <div className="text-sm">
            Thème :{' '}
            <select className="rounded border border-slate-300 px-2 py-1 dark:border-night-600 dark:bg-night-800" value={settings.theme} onChange={(e) => void updateSettings({ theme: e.target.value as 'system' })}>
              <option value="system">Système</option><option value="light">Clair</option><option value="dark">Sombre</option>
            </select>
          </div>
        </div>
        <p className="mt-4 rounded-md bg-slate-100 p-3 text-xs text-slate-600 dark:bg-night-800 dark:text-slate-300">
          La console locale sert à la configuration ; elle ne constitue pas un contrôle d'accès sécurisé. Toute personne disposant du navigateur peut l'ouvrir. La gestion
          des rôles et l'authentification (Microsoft Entra ID) sont prévues avec le backend centralisé.
        </p>
      </Card>
      <Card title="Données locales">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={async () => { if (confirm(`Purger les statistiques, l'audit et les diagnostics de ${profile.name} ?`)) { await purgeCollectedData(profile.id); await addAudit(profile.id, { client: profile.code, type: 'purge', details: 'Purge des données collectées' }); notify('success', 'Données collectées purgées.'); } }}>Purger les données de {profile.code}</Button>
            <Button onClick={async () => { if (confirm('Purger les données collectées de TOUS les clients ?')) { await purgeCollectedData(); notify('success', 'Données collectées purgées pour tous les clients.'); } }}>Purger tous les clients</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void exportAll()}>Exporter toutes les configurations</Button>
            <Button onClick={() => download('itsm-guardian-journal-technique.json', JSON.stringify(getLogs(), null, 2))}>Journal technique</Button>
          </div>
          <Button variant="danger" onClick={async () => { if (confirm('Réinitialiser complètement ITSM Guardian (profils, versions, statistiques) ?')) { await factoryReset(); await reload(); notify('success', 'Réinitialisation effectuée.'); } }}>Réinitialisation complète</Button>
        </div>
      </Card>
      <Card title="Garanties de sécurité" className="lg:col-span-2">
        <ul className="grid list-disc gap-x-8 gap-y-1 pl-5 text-sm md:grid-cols-2">
          <li>Aucun transfert de données vers Internet ; aucune télémétrie ; aucune API IA externe.</li>
          <li>Politique CSP des pages de l'extension : <code>connect-src 'self'</code> (aucune connexion sortante possible).</li>
          <li>Activation limitée aux URL explicitement configurées et autorisées par domaine.</li>
          <li>Aucun stockage d'identifiants, de mots de passe ou de cookies de session.</li>
          <li>Pas de contournement des permissions EasyVista : seules les actions du technicien sont observées.</li>
          <li>Contenu intégral des tickets jamais conservé ; statistiques pseudonymisées et agrégées.</li>
          <li>Configurations importées validées par schéma et assainies (HTML, scripts, prototypes).</li>
          <li>Interface isolée en Shadow DOM, texte toujours échappé (aucune injection HTML).</li>
          <li>Purge des données et politique de conservation configurable par client.</li>
          <li>Le contenu des tickets est traité comme une donnée non fiable, jamais comme une instruction.</li>
        </ul>
      </Card>
    </div>
  );
}
