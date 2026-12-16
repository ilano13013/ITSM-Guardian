/**
 * Contrôleur du content script : orchestre l'adaptateur ITSM, les moteurs
 * (conformité, classification, assistance), l'intercepteur et l'interface.
 *
 * L'état est exposé via subscribe/getState (compatible useSyncExternalStore).
 */
import type { ActionKey, ClientProfile, EvaluationResult, FieldKey, TicketSnapshot, TicketType } from '@/core/types';
import { FIELD_LABELS } from '@/core/types';
import { evaluate, resolveTicketType } from '@/core/compliance/engine';
import { adviseQualification, type QualificationAdvice } from '@/core/assistant/qualification';
import { ConfigurableDomAdapter, createAdapter } from '@/adapters/configurable';
import type { ActionDiagnostic, FieldDiagnostic } from '@/adapters/types';
import { generateActionSelectorCandidates, generateSelectorCandidates } from '@/adapters/dom/selectors';
import { ActionInterceptor } from './interceptor';
import { getSalt, saveClient, saveSettings, type Settings } from '@/storage/store';
import { writeDiagnostics } from '@/storage/diagnostics';
import { buildEvent, getEvents, lastAttempt, recordEvent, type Outcome } from '@/stats/stats';
import { activeDerogation, addAudit, getAudit, type AuditEntry } from '@/stats/audit';
import { pseudonymize } from '@/security/hash';
import { createLogger } from '@/logging/logger';

const log = createLogger('content');

export interface Confirmation {
  ruleId: string;
  fingerprint: string;
}

export interface ModalState {
  action: ActionKey;
  evaluation: EvaluationResult;
  retry: () => void;
}

export interface PickerState {
  target: { type: 'field'; key: FieldKey } | { type: 'action'; key: ActionKey };
}

export interface Toast {
  id: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export interface GuardianState {
  profile: ClientProfile;
  settings: Settings;
  snapshot: TicketSnapshot;
  diagnostics: FieldDiagnostic[];
  actionDiagnostics: ActionDiagnostic[];
  /** Évaluation « avant escalade » en temps réel. */
  evaluation: EvaluationResult;
  advice: QualificationAdvice;
  ticketNumber: string;
  confirmations: Confirmation[];
  acknowledgements: string[];
  modal: ModalState | null;
  picker: PickerState | null;
  toasts: Toast[];
  originals: Partial<Record<FieldKey, string>>;
  derogationActive: AuditEntry | null;
  lastCheckAt: string;
}

type Listener = () => void;

export class GuardianController {
  private state: GuardianState;
  private listeners = new Set<Listener>();
  private adapter: ConfigurableDomAdapter;
  private interceptor: ActionInterceptor;
  private observers: MutationObserver[] = [];
  private observedDocs = new Set<Document>();
  private timer: number | null = null;
  private firstScheduled = 0;
  private toastSeq = 0;
  private salt = '';
  private ticketHash = '';
  private checkedTickets = new Set<string>();
  private audit: AuditEntry[] = [];
  private lastMismatch: { ticket: string; recommended: TicketType } | null = null;
  private readonly inputHandler = () => this.schedule();
  private destroyed = false;

  constructor(
    profile: ClientProfile,
    settings: Settings,
    private hostElement: Element | null = null,
  ) {
    this.adapter = createAdapter(profile, document);
    const { snapshot, diagnostics } = this.adapter.readSnapshot();
    const evaluation = evaluate(profile, snapshot, { action: 'escalate' });
    this.state = {
      profile,
      settings,
      snapshot,
      diagnostics,
      actionDiagnostics: this.adapter.diagnoseActions(),
      evaluation,
      advice: adviseQualification(profile, snapshot, evaluation, evaluation.selectedType),
      ticketNumber: snapshot.ticketNumber?.value ?? '',
      confirmations: [],
      acknowledgements: [],
      modal: null,
      picker: null,
      toasts: [],
      originals: {},
      derogationActive: null,
      lastCheckAt: new Date().toISOString(),
    };
    this.interceptor = new ActionInterceptor({
      matchAction: (t) => (this.state.picker ? null : this.adapter.matchAction(t)),
      isIntercepted: (k) => k !== 'save' && !!this.state.profile.actions.find((a) => a.key === k)?.intercept,
      mode: () => (!this.state.profile.features.preEscalationControl ? 'disabled' : this.state.profile.enforcementMode),
      decide: (k) => this.decide(k),
      onBlocked: (k, retry) => this.onBlocked(k, retry),
      onAllowed: (k) => this.toast('success', `${k === 'escalate' ? 'Escalade' : 'Transfert'} autorisé(e) : contrôles bloquants satisfaits.`),
      onObserved: (k, d) =>
        d.allowed
          ? this.toast('info', 'Mode observation : action conforme, aucun blocage.')
          : this.toast('warning', `Mode observation : cette ${k === 'escalate' ? 'escalade' : 'action'} aurait été bloquée (${this.lastDecision?.blockers.length ?? 0} anomalie(s) bloquante(s)).`),
    });
  }

  private lastDecision: EvaluationResult | null = null;

  /* ---------------- Cycle de vie ---------------- */

  async start(): Promise<void> {
    this.salt = await getSalt();
    this.audit = await getAudit(this.state.profile.id);
    this.attachToDocuments();
    await this.onTicketMaybeChanged();
    this.refresh();
    window.addEventListener('hashchange', this.inputHandler);
    window.addEventListener('popstate', this.inputHandler);
    log.info(`Actif pour le client ${this.state.profile.code} (${this.state.profile.enforcementMode}).`);
  }

  destroy(): void {
    this.destroyed = true;
    this.interceptor.detachAll();
    this.observers.forEach((o) => o.disconnect());
    for (const d of this.observedDocs) {
      d.defaultView?.removeEventListener('input', this.inputHandler, true);
      d.defaultView?.removeEventListener('change', this.inputHandler, true);
    }
    window.removeEventListener('hashchange', this.inputHandler);
    window.removeEventListener('popstate', this.inputHandler);
    if (this.timer) window.clearTimeout(this.timer);
  }

  /** Observe le document principal et les iframes de même origine configurées. */
  private attachToDocuments(): void {
    for (const doc of this.adapter.observedDocuments()) {
      if (this.observedDocs.has(doc)) continue;
      this.observedDocs.add(doc);
      const win = doc.defaultView;
      if (win) {
        this.interceptor.attach(win);
        win.addEventListener('input', this.inputHandler, true);
        win.addEventListener('change', this.inputHandler, true);
      }
      const obs = new MutationObserver((records) => {
        // Ignore les mutations de notre propre interface.
        if (this.hostElement && records.every((r) => this.hostElement!.contains(r.target))) return;
        this.schedule();
      });
      obs.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ['value', 'class', 'style', 'hidden', 'disabled', 'selected', 'id', 'name'] });
      this.observers.push(obs);
    }
  }

  /** Limitation des traitements : anti-rebond de 250 ms, au plus une seconde d'attente. */
  schedule(): void {
    if (this.destroyed) return;
    const now = Date.now();
    if (!this.firstScheduled) this.firstScheduled = now;
    if (this.timer) window.clearTimeout(this.timer);
    const wait = now - this.firstScheduled > 1000 ? 0 : 250;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.firstScheduled = 0;
      this.refresh();
    }, wait);
  }

  /* ---------------- État ---------------- */

  getState = (): GuardianState => this.state;

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private set(patch: Partial<GuardianState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Empreinte des valeurs dont dépend une règle : une confirmation devient caduque si elles changent. */
  private fingerprint(ruleId: string, snapshot: TicketSnapshot = this.state.snapshot): string {
    const rule = this.state.profile.rules.find((r) => r.id === ruleId);
    if (!rule) return '';
    const fields: FieldKey[] =
      rule.check.type === 'classification' || rule.check.type === 'consistency'
        ? ['ticketType', 'title', 'description', 'context', 'category', 'subject']
        : 'field' in rule.check
          ? [rule.check.field]
          : [];
    return fields.map((f) => snapshot[f]?.value ?? '').join('\u0001');
  }

  private validConfirmations(snapshot: TicketSnapshot): string[] {
    return this.state.confirmations.filter((c) => c.fingerprint === this.fingerprint(c.ruleId, snapshot)).map((c) => c.ruleId);
  }

  private evaluateFor(action: ActionKey | null, snapshot = this.state.snapshot): EvaluationResult {
    return evaluate(this.state.profile, snapshot, {
      action,
      confirmations: this.validConfirmations(snapshot),
      acknowledgements: this.state.acknowledgements,
    });
  }

  refresh(): void {
    if (this.destroyed) return;
    this.attachToDocuments(); // de nouvelles iframes peuvent être apparues
    const { snapshot, diagnostics } = this.adapter.readSnapshot();
    const ticketNumber = snapshot.ticketNumber?.value?.trim() ?? '';
    if (ticketNumber !== this.state.ticketNumber) {
      // Changement de ticket : réinitialise les validations propres au ticket.
      this.set({ ticketNumber, confirmations: [], acknowledgements: [], originals: {}, modal: null });
      void this.onTicketMaybeChanged();
    }
    const evaluation = this.evaluateFor('escalate', snapshot);
    const advice = adviseQualification(this.state.profile, snapshot, evaluation, evaluation.selectedType);
    this.trackTypeCorrection(evaluation);
    const modal = this.state.modal ? { ...this.state.modal, evaluation: this.evaluateFor(this.state.modal.action, snapshot) } : null;
    this.set({
      snapshot,
      diagnostics,
      actionDiagnostics: this.adapter.diagnoseActions(),
      evaluation,
      advice,
      modal,
      lastCheckAt: new Date().toISOString(),
    });
  }

  private async onTicketMaybeChanged(): Promise<void> {
    const num = this.state.ticketNumber;
    this.ticketHash = num ? await pseudonymize(`${this.state.profile.id}:${num}`, this.salt) : '';
    const derog = this.ticketHash ? activeDerogation(this.audit, this.ticketHash) ?? null : null;
    this.set({ derogationActive: derog });
    if (this.ticketHash && !this.checkedTickets.has(this.ticketHash) && this.state.settings.statsEnabled) {
      this.checkedTickets.add(this.ticketHash);
      const ev = buildEvent({ client: this.state.profile.code, ticket: this.ticketHash, kind: 'check' }, this.state.evaluation, this.state.snapshot.category?.value ?? '', this.state.snapshot.subject?.value ?? '');
      void recordEvent(this.state.profile.id, ev, this.state.profile.retention.statsDays);
    }
  }

  private trackTypeCorrection(evaluation: EvaluationResult): void {
    const c = evaluation.classification;
    if (!c || !this.ticketHash) return;
    if (c.recommended !== 'INDETERMINE' && evaluation.selectedType && c.recommended !== evaluation.selectedType) {
      this.lastMismatch = { ticket: this.ticketHash, recommended: c.recommended };
    } else if (this.lastMismatch && this.lastMismatch.ticket === this.ticketHash && evaluation.selectedType === this.lastMismatch.recommended) {
      this.lastMismatch = null;
      if (this.state.settings.statsEnabled) {
        const ev = buildEvent({ client: this.state.profile.code, ticket: this.ticketHash, kind: 'typeCorrection' }, evaluation, this.state.snapshot.category?.value ?? '', this.state.snapshot.subject?.value ?? '');
        void recordEvent(this.state.profile.id, ev, this.state.profile.retention.statsDays);
      }
    }
  }

  /* ---------------- Décision d'escalade ---------------- */

  private decide(action: ActionKey): { allowed: boolean } {
    const { snapshot } = this.adapter.readSnapshot();
    const evaluation = this.evaluateFor(action, snapshot);
    this.lastDecision = evaluation;
    const derog = this.ticketHash ? activeDerogation(this.audit, this.ticketHash) : undefined;
    const allowed = evaluation.escalationAllowed || !!derog;
    const mode = this.state.profile.enforcementMode;
    const outcome: Outcome =
      mode === 'observation' ? (evaluation.escalationAllowed ? 'observed_allowed' : 'observed_would_block') : evaluation.escalationAllowed ? 'allowed' : derog ? 'derogation' : 'blocked';
    void this.recordAttempt(action, evaluation, outcome);
    return { allowed };
  }

  private async recordAttempt(action: ActionKey, evaluation: EvaluationResult, outcome: Outcome): Promise<void> {
    if (!this.state.settings.statsEnabled || !this.ticketHash) return;
    try {
      const events = await getEvents(this.state.profile.id);
      const prev = lastAttempt(events, this.ticketHash);
      const ev = buildEvent({ client: this.state.profile.code, ticket: this.ticketHash, kind: 'attempt', action, outcome }, evaluation, this.state.snapshot.category?.value ?? '', this.state.snapshot.subject?.value ?? '');
      ev.firstAttempt = !prev;
      if (prev) ev.correctedCount = prev.failedRules.filter((r) => !ev.failedRules.includes(r)).length;
      await recordEvent(this.state.profile.id, ev, this.state.profile.retention.statsDays);
    } catch (e) {
      log.warn(`Statistique non enregistrée : ${e instanceof Error ? e.message : e}`);
    }
  }

  private onBlocked(action: ActionKey, retry: () => void): void {
    const evaluation = this.lastDecision ?? this.evaluateFor(action);
    this.set({ modal: { action, evaluation, retry } });
  }

  /** « Relancer le contrôle » depuis la fenêtre de refus : rejoue l'action si tout est conforme. */
  retryFromModal(): void {
    const m = this.state.modal;
    if (!m) return;
    const { snapshot } = this.adapter.readSnapshot();
    const evaluation = this.evaluateFor(m.action, snapshot);
    if (evaluation.escalationAllowed) {
      void this.recordAttempt(m.action, evaluation, 'allowed');
      this.set({ modal: null });
      m.retry();
    } else {
      this.set({ modal: { ...m, evaluation } });
      this.toast('warning', `${evaluation.blockers.length} anomalie(s) bloquante(s) restent à corriger.`);
    }
  }

  closeModal(): void {
    this.set({ modal: null });
  }

  /* ---------------- Actions du technicien ---------------- */

  confirmRule(ruleId: string): void {
    const fingerprint = this.fingerprint(ruleId);
    this.set({ confirmations: [...this.state.confirmations.filter((c) => c.ruleId !== ruleId), { ruleId, fingerprint }] });
    this.refresh();
  }

  acknowledge(guidelineId: string): void {
    if (!this.state.acknowledgements.includes(guidelineId)) this.set({ acknowledgements: [...this.state.acknowledgements, guidelineId] });
    this.refresh();
  }

  focusField(key: FieldKey): void {
    if (!this.adapter.focusField(key)) this.toast('warning', `Le champ « ${FIELD_LABELS[key]} » n'est pas détecté dans l'interface.`);
  }

  /** Insère un texte validé par le technicien ; conserve l'original pour restauration. */
  applyText(key: FieldKey, text: string): boolean {
    const current = this.state.snapshot[key]?.value ?? '';
    const ok = this.adapter.writeField(key, text);
    if (!ok) {
      this.toast('error', `Impossible de modifier « ${FIELD_LABELS[key]} » (champ non détecté, en lecture seule ou valeur hors liste).`);
      return false;
    }
    if (this.state.originals[key] === undefined) this.set({ originals: { ...this.state.originals, [key]: current } });
    this.toast('success', `« ${FIELD_LABELS[key]} » mis à jour. Vérifiez puis enregistrez le ticket dans l'ITSM.`);
    this.refresh();
    return true;
  }

  restoreOriginal(key: FieldKey): void {
    const original = this.state.originals[key];
    if (original === undefined) return;
    if (this.adapter.writeField(key, original)) {
      const { [key]: _removed, ...rest } = this.state.originals;
      void _removed;
      this.set({ originals: rest });
      this.toast('info', `Texte original de « ${FIELD_LABELS[key]} » restauré.`);
      this.refresh();
    }
  }

  /** Correction du type (validée par le technicien) : sélectionne la valeur configurée correspondante. */
  setTicketType(type: TicketType): void {
    const values = type === 'INCIDENT' ? this.state.profile.ticketTypeValues.incident : this.state.profile.ticketTypeValues.request;
    for (const v of values) {
      if (this.adapter.writeField('ticketType', v)) {
        this.toast('success', `Type modifié en « ${v} ». Vérifiez la catégorisation puis enregistrez.`);
        this.refresh();
        return;
      }
    }
    this.toast('error', 'Le type ne peut pas être modifié depuis ITSM Guardian (champ non modifiable ou valeur introuvable). Modifiez-le directement dans l\'ITSM.');
  }

  async requestDerogation(input: { reason: string; justification: string; declaredBy: string }): Promise<void> {
    const p = this.state.profile;
    if (!p.derogation.enabled) return;
    const expiresAt = new Date(Date.now() + p.derogation.validityMinutes * 60000).toISOString();
    const entry = await addAudit(
      p.id,
      { client: p.code, type: 'derogation', ticket: this.ticketHash, reason: input.reason, justification: input.justification.slice(0, 1000), declaredBy: input.declaredBy.slice(0, 200), expiresAt },
      p.retention.auditDays,
    );
    this.audit.push(entry);
    const m = this.state.modal;
    this.set({ derogationActive: entry, modal: null });
    if (m) {
      void this.recordAttempt(m.action, m.evaluation, 'derogation');
      m.retry();
    }
    this.toast('warning', 'Dérogation enregistrée (déclarative, non authentifiée) et tracée dans le journal local.');
  }

  /* ---------------- Interface ---------------- */

  toast(tone: Toast['tone'], text: string): void {
    const id = ++this.toastSeq;
    this.set({ toasts: [...this.state.toasts.slice(-3), { id, tone, text }] });
    window.setTimeout(() => this.set({ toasts: this.state.toasts.filter((t) => t.id !== id) }), tone === 'error' || tone === 'warning' ? 7000 : 4000);
  }

  dismissToast(id: number): void {
    this.set({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    const s = await saveSettings(patch);
    this.set({ settings: s });
  }

  /** Mise à jour du profil depuis le stockage (modification dans la console). */
  setProfile(profile: ClientProfile): void {
    this.adapter.setProfile(profile);
    this.set({ profile });
    this.refresh();
  }

  setSettings(settings: Settings): void {
    this.set({ settings });
  }

  /* ---------------- Configuration visuelle ---------------- */

  startPicker(target: PickerState['target']): void {
    this.set({ picker: { target } });
  }

  cancelPicker(): void {
    this.set({ picker: null });
  }

  candidatesFor(el: Element): string[] {
    const t = this.state.picker?.target;
    return t?.type === 'action' ? generateActionSelectorCandidates(el) : generateSelectorCandidates(el);
  }

  /** Enregistre l'association visuelle dans le profil client (version archivée). */
  async saveMapping(target: PickerState['target'], selectors: string[], frames: string[] = []): Promise<void> {
    const p = structuredClone(this.state.profile);
    if (target.type === 'field') {
      const existing = p.fields.find((f) => f.key === target.key);
      const fallbacks = existing ? existing.selectors.filter((s) => !selectors.includes(s)) : [];
      const merged = [...selectors, ...fallbacks].slice(0, 10);
      const mapping = { key: target.key, selectors: merged, frames, kind: existing?.kind ?? 'auto', source: 'visual' as const, updatedAt: new Date().toISOString() };
      p.fields = [...p.fields.filter((f) => f.key !== target.key), mapping];
    } else {
      const existing = p.actions.find((a) => a.key === target.key);
      const merged = [...selectors, ...(existing?.selectors.filter((s) => !selectors.includes(s)) ?? [])].slice(0, 10);
      p.actions = [
        ...p.actions.filter((a) => a.key !== target.key),
        { key: target.key, label: existing?.label ?? '', selectors: merged, frames, intercept: target.key !== 'save', source: 'visual' as const },
      ];
    }
    const saved = await saveClient(p, `Association visuelle : ${target.type === 'field' ? FIELD_LABELS[target.key] : target.key}`);
    await addAudit(p.id, { client: p.code, type: 'config', details: `Association visuelle ${target.type}:${target.key}` }, p.retention.auditDays);
    this.set({ picker: null });
    this.setProfile(saved);
    this.toast('success', 'Association enregistrée dans le profil client.');
  }

  /** Sauvegarde du diagnostic (sans valeurs) pour la console d'administration. */
  async persistDiagnostics(): Promise<void> {
    const payload = {
      at: new Date().toISOString(),
      url: location.origin + location.pathname,
      fields: this.state.diagnostics,
      actions: this.state.actionDiagnostics,
    };
    await writeDiagnostics(this.state.profile.id, payload);
    this.toast('success', 'Diagnostic enregistré pour la console d\'administration.');
  }
}

export { resolveTicketType };
