import { useEffect, useRef, useState } from 'react';
import { Copy, Download, KeyRound, Plus, Trash2, Upload } from 'lucide-react';
import { useAdmin, download, readFile, fromLines, toLines } from '../store';
import { Button, Card, Field, Toggle, inputClass } from '@/ui/kit';
import { ClientProfileSchema, ITSM_KINDS, type ClientProfile } from '@/core/types';
import { cloneRulesFrom, createBlankProfile } from '@/clients';
import { deleteClient, getClient } from '@/storage/store';
import { isPatternAcceptable, toOriginPermission } from '@/security/urls';
import { deepSanitize } from '@/security/sanitize';
import { addAudit } from '@/stats/audit';

const ITSM_LABELS: Record<string, string> = { easyvista: 'EasyVista', glpi: 'GLPI (préversion)', servicenow: 'ServiceNow (préversion)', jira: 'Jira Service Management (préversion)', isilog: 'Isilog (préversion)', zendesk: 'Zendesk (préversion)' };

export function Clients() {
  const { profile, clients, save, select, reload, notify } = useAdmin();
  const [draft, setDraft] = useState<ClientProfile | null>(profile);
  const [creating, setCreating] = useState(false);
  const [newClient, setNewClient] = useState({ id: '', code: '', name: '', itsm: 'easyvista', cloneFrom: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(profile), [profile]);
  if (!draft || !profile) return null;

  const set = (patch: Partial<ClientProfile>) => setDraft({ ...draft, ...patch });
  const urlIssues = draft.urlPatterns.map((p) => ({ p, v: isPatternAcceptable(p) }));

  const create = async () => {
    try {
      let p = createBlankProfile(newClient.id.trim().toLowerCase(), newClient.code.trim().toUpperCase(), newClient.name.trim(), newClient.itsm as ClientProfile['itsm']);
      if (newClient.cloneFrom) {
        const src = await getClient(newClient.cloneFrom);
        if (src) p = cloneRulesFrom(src, p);
      }
      if (clients.some((c) => c.id === p.id)) throw new Error('Identifiant déjà utilisé.');
      if (await save(p, 'Création du client')) {
        select(p.id);
        setCreating(false);
        await reload();
      }
    } catch (e) {
      notify('error', e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, '') : String(e));
    }
  };

  const requestPermissions = async () => {
    const origins = [...new Set(draft.urlPatterns.map(toOriginPermission).filter((x): x is string => !!x))].filter((o) => !/^http:\/\/(127\.0\.0\.1|localhost):5175/.test(o));
    if (!origins.length) return notify('error', 'Aucune URL client à autoriser (les URL du simulateur sont déjà autorisées).');
    try {
      const ok = await chrome.permissions.request({ origins });
      notify(ok ? 'success' : 'error', ok ? 'Autorisation accordée : ITSM Guardian sera actif sur ces URL uniquement.' : 'Autorisation refusée.');
      await chrome.runtime.sendMessage({ type: 'ig:syncScripts' });
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
    }
  };

  const importProfile = async (file: File) => {
    try {
      const raw = JSON.parse(await readFile(file));
      const parsed = ClientProfileSchema.safeParse(deepSanitize(raw));
      if (!parsed.success) throw new Error('Fichier invalide : ' + parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')} — ${i.message}`).join(' ; '));
      const p = parsed.data;
      const existing = clients.find((c) => c.id === p.id);
      if (existing && !confirm(`Le client ${p.code} existe déjà : remplacer sa configuration (la version actuelle sera archivée) ?`)) return;
      // Par sécurité, un profil importé démarre en mode observation.
      if (await save({ ...p, enforcementMode: 'observation' }, 'Import JSON')) {
        await addAudit(p.id, { client: p.code, type: 'import', details: `Import ${file.name}` });
        select(p.id);
      }
    } catch (e) {
      notify('error', e instanceof Error ? e.message : String(e));
    }
  };

  const setMode = (mode: ClientProfile['enforcementMode']) => {
    if (mode === 'blocking' && !confirm('Activer le mode blocage ? À n\'activer qu\'après validation du pilote en mode observation et autorisation du responsable.')) return;
    set({ enforcementMode: mode });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setCreating((v) => !v)}><Plus size={14} /> Nouveau client</Button>
        <Button onClick={() => download(`itsm-guardian-${draft.code}-v${draft.version}.json`, JSON.stringify(profile, null, 2))}><Download size={14} /> Exporter le profil (JSON)</Button>
        <Button onClick={() => fileRef.current?.click()}><Upload size={14} /> Importer un profil</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void importProfile(e.target.files[0])} />
      </div>

      {creating && (
        <Card title="Nouveau client">
          <div className="grid gap-3 md:grid-cols-5">
            <Field label="Identifiant" hint="minuscules, ex. teract"><input className={inputClass} value={newClient.id} onChange={(e) => setNewClient({ ...newClient, id: e.target.value })} /></Field>
            <Field label="Code" hint="ex. TERACT"><input className={inputClass} value={newClient.code} onChange={(e) => setNewClient({ ...newClient, code: e.target.value })} /></Field>
            <Field label="Nom"><input className={inputClass} value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} /></Field>
            <Field label="ITSM">
              <select className={inputClass} value={newClient.itsm} onChange={(e) => setNewClient({ ...newClient, itsm: e.target.value })}>
                {ITSM_KINDS.map((k) => <option key={k} value={k}>{ITSM_LABELS[k]}</option>)}
              </select>
            </Field>
            <Field label="Reprendre le référentiel de" hint="facultatif (règles, consignes)">
              <select className={inputClass} value={newClient.cloneFrom} onChange={(e) => setNewClient({ ...newClient, cloneFrom: e.target.value })}>
                <option value="">— Aucun (profil vierge) —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-3 flex gap-2"><Button variant="primary" onClick={() => void create()}>Créer</Button><Button variant="ghost" onClick={() => setCreating(false)}>Annuler</Button></div>
          <p className="mt-2 text-xs text-slate-500">Un nouveau client est créé désactivé, en mode observation, sans URL ni sélecteur. Ses données sont strictement séparées des autres clients.</p>
        </Card>
      )}

      <Card title="Clients configurés">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Client</th><th>Code</th><th>ITSM</th><th>Statut</th><th>Version</th><th></th></tr></thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id} className="border-t border-slate-100 dark:border-night-800">
                <td className="py-2 font-medium">{c.name}</td><td>{c.code}</td><td>{ITSM_LABELS[c.itsm]}</td>
                <td>{c.enabled ? (c.status === 'pilot' ? 'Pilote' : 'Actif') : 'Désactivé'}</td><td>v{c.version}</td>
                <td className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => select(c.id)}>Modifier</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title={`Paramètres — ${draft.name}`}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Nom"><input className={inputClass} value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Code"><input className={inputClass} value={draft.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></Field>
          <Field label="ITSM">
            <select className={inputClass} value={draft.itsm} onChange={(e) => set({ itsm: e.target.value as ClientProfile['itsm'] })}>
              {ITSM_KINDS.map((k) => <option key={k} value={k}>{ITSM_LABELS[k]}</option>)}
            </select>
          </Field>
          <Field label="Statut">
            <select className={inputClass} value={draft.status} onChange={(e) => set({ status: e.target.value as ClientProfile['status'] })}>
              <option value="pilot">Client pilote</option><option value="active">Actif</option><option value="inactive">Inactif</option>
            </select>
          </Field>
          <Field label="Langue"><select className={inputClass} value={draft.language} onChange={(e) => set({ language: e.target.value as 'fr' })}><option value="fr">Français</option><option value="en">Anglais</option></select></Field>
          <div className="pt-6"><Toggle checked={draft.enabled} onChange={(v) => set({ enabled: v })} label="Client activé" description="Désactivé : l'extension reste inactive sur ses URL." /></div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="URL autorisées (une par ligne)" hint="Format : https://hote/chemin* — l'extension ne fonctionne que sur ces URL. Les URL du simulateur local sont préautorisées.">
            <textarea className={`${inputClass} min-h-[100px] font-mono text-xs`} value={toLines(draft.urlPatterns)} onChange={(e) => set({ urlPatterns: fromLines(e.target.value) })} />
          </Field>
          <div className="space-y-2 text-sm">
            {urlIssues.map(({ p, v }) => (
              <div key={p} className={v.ok ? (v.reason ? 'text-warn-700' : 'text-ok-700') : 'text-block-700'}>
                {v.ok ? '✓' : '✗'} <span className="font-mono text-xs">{p}</span> {v.reason && `— ${v.reason}`}
              </div>
            ))}
            <Button onClick={() => void requestPermissions()}><KeyRound size={14} /> Autoriser l'accès à ces URL</Button>
            <p className="text-xs text-slate-500">Le navigateur demande une autorisation explicite par domaine (permissions minimales). À faire après enregistrement.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <Toggle checked={draft.features.preEscalationControl} onChange={(v) => set({ features: { ...draft.features, preEscalationControl: v } })} label="Contrôle avant escalade" />
            <Toggle checked={draft.features.qualificationAssistant} onChange={(v) => set({ features: { ...draft.features, qualificationAssistant: v } })} label="Assistant de qualification" />
            <Toggle checked={draft.features.classification} onChange={(v) => set({ features: { ...draft.features, classification: v } })} label="Classification Incident/Demande" />
            <Toggle checked={draft.features.writingAssistant} onChange={(v) => set({ features: { ...draft.features, writingAssistant: v } })} label="Assistance rédactionnelle" />
          </div>
          <div className="space-y-3">
            <Field label="Mode d'application" hint="Observation : aucune action bloquée, contrôles journalisés. Blocage : à activer après validation du pilote.">
              <select className={inputClass} value={draft.enforcementMode} onChange={(e) => setMode(e.target.value as ClientProfile['enforcementMode'])} data-testid="admin-mode">
                <option value="observation">Observation</option><option value="blocking">Blocage</option>
              </select>
            </Field>
            <Field label="Champ obligatoire non détectable">
              <select className={inputClass} value={draft.unverifiablePolicy} onChange={(e) => set({ unverifiablePolicy: e.target.value as 'block' | 'warn' })}>
                <option value="block">Bloquant (recommandé)</option><option value="warn">Avertissement</option>
              </select>
            </Field>
          </div>
        </div>

        <h4 className="mt-6 text-sm font-semibold">Classification</h4>
        <div className="mt-2 grid gap-4 md:grid-cols-3">
          <Toggle checked={draft.classification.requireConfirmationOnMismatch} onChange={(v) => set({ classification: { ...draft.classification, requireConfirmationOnMismatch: v } })} label="Exiger une validation en cas d'incohérence" description="Sinon l'incohérence est une non-conformité directe." />
          <Field label="Seuil de signalement (score heuristique)"><input type="number" min={0} max={100} className={inputClass} value={draft.classification.mismatchThreshold} onChange={(e) => set({ classification: { ...draft.classification, mismatchThreshold: Number(e.target.value) } })} /></Field>
        </div>

        <h4 className="mt-6 text-sm font-semibold">Formats et politiques de champs</h4>
        <div className="mt-2 grid gap-4 md:grid-cols-3">
          <Field label="Localisation : mots-clés acceptés (un par ligne)"><textarea className={`${inputClass} min-h-[90px] text-xs`} value={toLines(draft.locationPolicy.keywords)} onChange={(e) => set({ locationPolicy: { ...draft.locationPolicy, keywords: fromLines(e.target.value) } })} /></Field>
          <Field label="Localisation : sites connus (un par ligne)"><textarea className={`${inputClass} min-h-[90px] text-xs`} value={toLines(draft.locationPolicy.knownSites)} onChange={(e) => set({ locationPolicy: { ...draft.locationPolicy, knownSites: fromLines(e.target.value) } })} /></Field>
          <Field label="Localisation : motifs regex (un par ligne)"><textarea className={`${inputClass} min-h-[90px] font-mono text-xs`} value={toLines(draft.locationPolicy.patterns)} onChange={(e) => set({ locationPolicy: { ...draft.locationPolicy, patterns: fromLines(e.target.value) } })} /></Field>
          <div className="space-y-2">
            <Toggle checked={draft.phonePolicy.allowFrench} onChange={(v) => set({ phonePolicy: { ...draft.phonePolicy, allowFrench: v } })} label="Rappel : numéros français" />
            <Toggle checked={draft.phonePolicy.allowInternational} onChange={(v) => set({ phonePolicy: { ...draft.phonePolicy, allowInternational: v } })} label="Rappel : numéros internationaux" />
            <Toggle checked={draft.phonePolicy.allowInternalExtensions} onChange={(v) => set({ phonePolicy: { ...draft.phonePolicy, allowInternalExtensions: v } })} label="Rappel : postes internes" />
          </div>
          <div className="space-y-2">
            <Toggle checked={draft.equipmentPolicy.allowNotApplicable} onChange={(v) => set({ equipmentPolicy: { ...draft.equipmentPolicy, allowNotApplicable: v } })} label="Matériel : « Non applicable » autorisé" description="Exception à valider par le responsable du pilote." />
          </div>
          <Field label="Matériel : motifs d'identifiant (regex, un par ligne)"><textarea className={`${inputClass} min-h-[70px] font-mono text-xs`} value={toLines(draft.equipmentPolicy.patterns)} onChange={(e) => set({ equipmentPolicy: { ...draft.equipmentPolicy, patterns: fromLines(e.target.value) } })} /></Field>
        </div>

        <h4 className="mt-6 text-sm font-semibold">Dérogations</h4>
        <div className="mt-2 grid gap-4 md:grid-cols-3">
          <Toggle checked={draft.derogation.enabled} onChange={(v) => set({ derogation: { ...draft.derogation, enabled: v } })} label="Autoriser les dérogations" description="À n'activer qu'après validation de la politique client. Validation déclarative, non authentifiée dans le MVP." />
          <Field label="Motifs prédéfinis (un par ligne)"><textarea className={`${inputClass} min-h-[70px] text-xs`} value={toLines(draft.derogation.reasons)} onChange={(e) => set({ derogation: { ...draft.derogation, reasons: fromLines(e.target.value) } })} /></Field>
          <Field label="Validité (minutes)"><input type="number" min={1} max={1440} className={inputClass} value={draft.derogation.validityMinutes} onChange={(e) => set({ derogation: { ...draft.derogation, validityMinutes: Number(e.target.value) } })} /></Field>
        </div>

        <h4 className="mt-6 text-sm font-semibold">Conservation des données locales</h4>
        <div className="mt-2 grid gap-4 md:grid-cols-3">
          <Field label="Statistiques (jours)"><input type="number" min={1} max={730} className={inputClass} value={draft.retention.statsDays} onChange={(e) => set({ retention: { ...draft.retention, statsDays: Number(e.target.value) } })} /></Field>
          <Field label="Journal d'audit (jours)"><input type="number" min={1} max={730} className={inputClass} value={draft.retention.auditDays} onChange={(e) => set({ retention: { ...draft.retention, auditDays: Number(e.target.value) } })} /></Field>
        </div>
        <Field label="Notes"><textarea className={`${inputClass} mt-4 min-h-[60px] text-xs`} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>

        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void save(draft, 'Paramètres du client')} data-testid="admin-save-client">Enregistrer</Button>
          <Button variant="ghost" onClick={() => setDraft(profile)}>Annuler les modifications</Button>
          <Button variant="ghost" onClick={() => { const copy = { ...draft, id: `${draft.id}-copie`.slice(0, 40), code: `${draft.code}2`.slice(0, 12), name: `${draft.name} (copie)`, enabled: false, urlPatterns: [] }; void save(copy, 'Duplication du client').then((ok) => ok && select(copy.id)); }}><Copy size={14} /> Dupliquer</Button>
          <Button variant="danger" onClick={async () => { if (confirm(`Supprimer définitivement ${draft.name} et toutes ses données locales ?`)) { await deleteClient(draft.id); await reload(); } }}><Trash2 size={14} /> Supprimer</Button>
        </div>
      </Card>
    </div>
  );
}
