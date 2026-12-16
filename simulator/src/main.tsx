/**
 * Simulateur ITSM local pour le développement et la démonstration d'ITSM Guardian.
 *
 * AVERTISSEMENT : ce simulateur NE reproduit PAS l'interface EasyVista réelle.
 * Il fournit un formulaire de ticket générique (données fictives) avec des
 * comportements dynamiques représentatifs : SPA sans rechargement, listes
 * dépendantes, champ de texte enrichi, bloc affiché à la demande, changement
 * de structure HTML (scénario 7).
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './sim.css';
import dmb from '../../src/clients/dmb.profile.json';
import { SCENARIOS, blankTicket, type SimTicket } from './scenarios';

const SUBJECTS: string[] = dmb.subjects;
const CATEGORIES: { name: string; subcategories: string[] }[] = dmb.categories;
const GROUPS: string[] = dmb.assignmentGroups;

interface LogEntry { id: number; at: string; text: string; tone: 'save' | 'escalate' | 'transfer' }

function useHashTicket(tickets: SimTicket[]): [string, (n: string) => void] {
  const read = () => decodeURIComponent(location.hash.replace(/^#\/ticket\//, '')) || tickets[0].number;
  const [n, setN] = useState(read);
  useEffect(() => {
    const fn = () => setN(read());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  });
  return [n, (num) => { location.hash = `#/ticket/${encodeURIComponent(num)}`; }];
}

function Text({ field, label, value, onChange, multiline, rows = 3, id }: { field: string; label: string; value: string; onChange: (v: string) => void; multiline?: boolean; rows?: number; id: string }) {
  return (
    <div className="sim-field" data-sim-field={field}>
      <label htmlFor={id} className="sim-label">{label}</label>
      {multiline ? (
        <textarea id={id} name={field} rows={rows} className="sim-input" value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} name={field} className="sim-input" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function Select({ field, label, value, onChange, options, id }: { field: string; label: string; value: string; onChange: (v: string) => void; options: string[]; id: string }) {
  return (
    <div className="sim-field" data-sim-field={field}>
      <label htmlFor={id} className="sim-label">{label}</label>
      <select id={id} name={field} className="sim-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">-- Sélectionner --</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

/** Éditeur de texte enrichi (contenteditable, non contrôlé). */
function RichText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current && ref.current.innerText !== value) ref.current.innerText = value;
  }, [value]);
  return (
    <div className="sim-field" data-sim-field="description">
      <span className="sim-label" id="sim-description-label">Description</span>
      <div className="mb-1 flex gap-1 rounded-t border border-b-0 border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-500" aria-hidden>
        <b>G</b> <i>I</i> <u>S</u> · Liste · Lien
      </div>
      <div
        id="sim-description"
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-labelledby="sim-description-label"
        className="sim-input min-h-[90px] rounded-t-none"
        onInput={(e) => onChange((e.target as HTMLDivElement).innerText)}
      />
    </div>
  );
}

function TicketForm({ initial, onLog }: { initial: SimTicket; onLog: (t: LogEntry['tone'], text: string) => void }) {
  const [t, setT] = useState<SimTicket>(initial);
  const [showAssign, setShowAssign] = useState(true);
  const [transferOpen, setTransferOpen] = useState(false);
  const set = (k: keyof SimTicket) => (v: string) => setT((prev) => ({ ...prev, [k]: v, ...(k === 'category' ? { subcategory: '' } : {}) }));
  const subcats = CATEGORIES.find((c) => c.name === t.category)?.subcategories ?? [];

  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <div className="flex items-start justify-between rounded-md border border-slate-200 bg-white p-4">
        <div>
          <div className="text-xs uppercase text-slate-500">Ticket</div>
          <div id="sim-ticket-number" data-sim-field="ticketNumber" className="font-mono text-lg font-semibold text-slate-800">{t.number}</div>
          <div className="text-xs text-slate-500">Scénario : {t.scenario}</div>
        </div>
        <div className="flex gap-2">
          <button type="button" id="sim-btn-save" data-sim-action="save" className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => onLog('save', `Ticket ${t.number} enregistré.`)}>
            Enregistrer
          </button>
          <button type="button" id="sim-btn-transfer" data-sim-action="transfer" className="rounded bg-slate-600 px-3 py-1.5 text-sm text-white hover:bg-slate-700" onClick={() => { setTransferOpen(true); onLog('transfer', `Ticket ${t.number} transféré vers « ${t.group || '(aucun groupe)'} ».`); }}>
            Transférer
          </button>
          <button type="button" id="sim-btn-escalate" data-sim-action="escalate" className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800" onClick={() => onLog('escalate', `Ticket ${t.number} escaladé vers « ${t.group || 'N2'} ».`)}>
            <span aria-hidden>⇪ </span><span>Escalader</span>
          </button>
        </div>
      </div>
      {transferOpen && (
        <div role="dialog" className="rounded-md border border-slate-300 bg-white p-3 text-sm shadow">
          Transfert effectué (simulation). <button type="button" className="ml-2 text-teal-700 underline" onClick={() => setTransferOpen(false)}>Fermer</button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-4 md:grid-cols-3">
        <Select field="ticketType" id="sim-type" label="Type" value={t.type} onChange={set('type')} options={['Incident', 'Demande']} />
        <Text field="requester" id="sim-requester" label="Demandeur" value={t.requester} onChange={set('requester')} />
        <Text field="beneficiary" id="sim-beneficiary" label="Bénéficiaire" value={t.beneficiary} onChange={set('beneficiary')} />
        <div className="md:col-span-3"><Text field="title" id="sim-title" label="Titre" value={t.title} onChange={set('title')} /></div>
        {t.alteredLocationMarkup ? (
          // Scénario 7 : nouvelle structure HTML (identifiant, attribut et libellé modifiés).
          <div className="sim-field-v2" data-sim-field="site">
            <label htmlFor="sim-site-v2" className="sim-label">Site / Lieu</label>
            <input id="sim-site-v2" name="site_v2" className="sim-input" value={t.location} onChange={(e) => set('location')(e.target.value)} />
          </div>
        ) : (
          <Text field="location" id="sim-location" label="Localisation" value={t.location} onChange={set('location')} />
        )}
        <Text field="callbackNumber" id="sim-callback" label="Numéro de rappel" value={t.callback} onChange={set('callback')} />
        <Text field="equipment" id="sim-equipment" label="Matériel" value={t.equipment} onChange={set('equipment')} />
      </section>

      <section className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-4 md:grid-cols-2">
        <div className="md:col-span-2"><Text field="context" id="sim-context" label="Contexte" value={t.context} onChange={set('context')} multiline rows={2} /></div>
        <div className="md:col-span-2"><RichText value={t.description} onChange={set('description')} /></div>
        <Text field="tasks" id="sim-tasks" label="Tâches" value={t.tasks} onChange={set('tasks')} multiline rows={5} />
        <Text field="analysis" id="sim-analysis" label="Analyse" value={t.analysis} onChange={set('analysis')} multiline rows={5} />
      </section>

      <section className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-4 md:grid-cols-3">
        <Select field="subject" id="sim-subject" label="Sujet" value={t.subject} onChange={set('subject')} options={SUBJECTS} />
        <Select field="category" id="sim-category" label="Catégorie" value={t.category} onChange={set('category')} options={CATEGORIES.map((c) => c.name)} />
        <Select field="subcategory" id="sim-subcategory" label="Sous-catégorie" value={t.subcategory} onChange={set('subcategory')} options={subcats} />
        <Select field="status" id="sim-status" label="Statut" value={t.status} onChange={set('status')} options={['Nouveau', 'En cours', 'En attente', 'Résolu']} />
        <Select field="priority" id="sim-priority" label="Priorité" value={t.priority} onChange={set('priority')} options={['P1 - Critique', 'P2 - Haute', 'P3 - Normale', 'P4 - Basse']} />
        <Select field="urgency" id="sim-urgency" label="Urgence" value={t.urgency} onChange={set('urgency')} options={['Haute', 'Moyenne', 'Basse']} />
        <Select field="impact" id="sim-impact" label="Impact" value={t.impact} onChange={set('impact')} options={['Entreprise', 'Site', 'Service', 'Utilisateur']} />
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-4">
        <button type="button" className="text-sm font-semibold text-teal-700" onClick={() => setShowAssign((v) => !v)} aria-expanded={showAssign}>
          {showAssign ? '▾' : '▸'} Affectation et commentaires
        </button>
        {showAssign && (
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Select field="assignmentGroup" id="sim-group" label="Groupe d'affectation" value={t.group} onChange={set('group')} options={GROUPS} />
            <Text field="comments" id="sim-comments" label="Commentaires" value={t.comments} onChange={set('comments')} multiline rows={2} />
          </div>
        )}
      </section>
    </form>
  );
}

function App() {
  const [extra, setExtra] = useState<SimTicket[]>([]);
  const tickets = [...SCENARIOS, ...extra];
  const [current, go] = useHashTicket(tickets);
  const ticket = tickets.find((t) => t.number === current) ?? tickets[0];
  const [log, setLog] = useState<LogEntry[]>([]);
  const seq = useRef(0);
  const onLog = (tone: LogEntry['tone'], text: string) => setLog((l) => [{ id: ++seq.current, at: new Date().toLocaleTimeString('fr-FR'), text, tone }, ...l].slice(0, 30));
  const counts = { save: log.filter((l) => l.tone === 'save').length, escalate: log.filter((l) => l.tone === 'escalate').length, transfer: log.filter((l) => l.tone === 'transfer').length };

  return (
    <div className="min-h-screen text-slate-800">
      <header className="flex items-center justify-between bg-teal-800 px-5 py-2.5 text-white">
        <div className="font-semibold">Simulateur ITSM <span className="ml-2 rounded bg-white/15 px-2 py-0.5 text-xs font-normal">Environnement de démonstration — données fictives</span></div>
        <div className="text-xs text-teal-100">Ne reproduit pas l'interface EasyVista réelle</div>
      </header>
      <div className="flex">
        <nav className="w-72 shrink-0 space-y-1 border-r border-slate-200 bg-white p-3" aria-label="Tickets">
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Scénarios</div>
          {tickets.map((t) => (
            <a key={t.number} href={`#/ticket/${t.number}`} onClick={(e) => { e.preventDefault(); go(t.number); }}
              className={`block rounded px-2 py-1.5 text-sm ${t.number === ticket.number ? 'bg-teal-50 font-medium text-teal-800' : 'hover:bg-slate-50'}`} data-ticket={t.number}>
              <span className="font-mono text-xs text-slate-500">{t.number}</span>
              <span className="block">{t.scenario}</span>
            </a>
          ))}
          <button type="button" className="mt-2 w-full rounded border border-dashed border-slate-300 px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            onClick={() => { const b = blankTicket(extra.length + 1); setExtra([...extra, b]); go(b.number); }}>
            + Nouveau ticket
          </button>
          <div className="mt-4 rounded bg-amber-50 p-2 text-xs text-amber-800"><strong>Résultat attendu :</strong> {ticket.expected}</div>
        </nav>
        <main className="min-w-0 flex-1 p-5">
          {/* Clé = numéro de ticket : changement de ticket sans rechargement de page (SPA). */}
          <TicketForm key={ticket.number} initial={ticket} onLog={onLog} />
          <section className="mt-4 rounded-md border border-slate-200 bg-white p-4" aria-label="Journal des actions">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              Journal des actions ITSM (simulées)
              <span className="text-xs font-normal text-slate-500" data-testid="sim-counts">
                Enregistrements : <b data-count="save">{counts.save}</b> · Escalades : <b data-count="escalate">{counts.escalate}</b> · Transferts : <b data-count="transfer">{counts.transfer}</b>
              </span>
            </div>
            <ul className="space-y-1 text-sm" data-testid="sim-log">
              {log.map((l) => <li key={l.id}><span className="text-xs text-slate-400">{l.at}</span> {l.text}</li>)}
              {!log.length && <li className="text-slate-400">Aucune action.</li>}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
