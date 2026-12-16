import { useState } from 'react';
import { BookOpen, Crosshair, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { GuardianController, GuardianState } from '../controller';
import { FIELD_LABELS } from '@/core/types';
import { Button, SeverityBadge, inputClass } from '@/ui/kit';

export function BlockModal({ ctl, state }: { ctl: GuardianController; state: GuardianState }) {
  const m = state.modal!;
  const ev = m.evaluation;
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [derog, setDerog] = useState(false);
  const [reason, setReason] = useState(state.profile.derogation.reasons[0] ?? '');
  const [justification, setJustification] = useState('');
  const [declaredBy, setDeclaredBy] = useState('');
  const policy = state.profile.derogation;
  const missing = ev.blockers.filter((b) => b.status === 'NON_COMPLIANT' || b.status === 'UNVERIFIABLE');
  const toConfirm = ev.blockers.filter((b) => b.status === 'TO_CONFIRM');
  const guidelineIds = [...new Set(ev.blockers.flatMap((b) => b.guidelineIds))];
  const guidelines = state.profile.guidelines.filter((g) => guidelineIds.includes(g.id));
  const allowed = ev.escalationAllowed;
  const canSubmitDerog = (!policy.requireJustification || justification.trim().length >= 15) && (!policy.requireManagerName || declaredBy.trim().length >= 3) && !!reason;

  return (
    <div className="pointer-events-auto fixed inset-0 z-[2147483600] flex items-center justify-center bg-night-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="ig-modal-title">
      <div className="ig-fade-in flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white text-night-900 shadow-2xl dark:bg-night-900 dark:text-slate-100">
        <header className={`flex items-start gap-3 px-5 py-4 text-white ${allowed ? 'bg-ok-600' : 'bg-block-600'}`}>
          {allowed ? <ShieldCheck size={28} /> : <ShieldAlert size={28} />}
          <div className="flex-1">
            <h2 id="ig-modal-title" className="text-lg font-semibold" data-testid="ig-modal-title">
              {allowed ? 'Contrôles satisfaits' : m.action === 'transfer' ? 'Transfert refusé' : 'Escalade refusée'}
            </h2>
            <p className="text-sm text-white/90">
              {allowed
                ? 'Tous les contrôles bloquants sont satisfaits. Vous pouvez poursuivre.'
                : `Votre ticket ne respecte pas les critères de qualification ${state.profile.name}.`}
            </p>
          </div>
          <button className="rounded p-1 hover:bg-white/20" onClick={() => ctl.closeModal()} aria-label="Revenir au ticket">
            <X size={18} />
          </button>
        </header>

        <div className="ig-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {missing.length > 0 && (
            <section>
              <h3 className="mb-1.5 font-semibold">Informations manquantes ou insuffisantes :</h3>
              <ul className="space-y-1.5" data-testid="ig-modal-missing">
                {missing.map((b) => (
                  <li key={b.ruleId} className="flex items-start gap-2 rounded-md border border-slate-200 p-2 dark:border-night-700">
                    <SeverityBadge severity={b.severity} />
                    <div className="flex-1">
                      <div className="font-medium">{b.field ? FIELD_LABELS[b.field] : b.ruleName}</div>
                      <div className="text-[12px] text-slate-600 dark:text-slate-300">{b.details[0]}</div>
                      {b.fixHint && <div className="text-[12px] italic text-slate-500">Correction : {b.fixHint}</div>}
                    </div>
                    {b.field && (
                      <Button size="sm" onClick={() => { ctl.closeModal(); ctl.focusField(b.field!); }}>
                        <Crosshair size={12} /> Corriger
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {toConfirm.length > 0 && (
            <section>
              <h3 className="mb-1.5 font-semibold">Incohérence ou validation requise :</h3>
              <ul className="space-y-1.5">
                {toConfirm.map((b) => (
                  <li key={b.ruleId} className="rounded-md border border-warn-500/40 bg-warn-50 p-2 dark:bg-warn-700/10">
                    <div className="font-medium">{b.ruleName}</div>
                    <div className="text-[12px]">{b.details[0]}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {b.confirmable && (
                        <Button size="sm" onClick={() => ctl.confirmRule(b.ruleId)}>
                          Je confirme la qualification actuelle
                        </Button>
                      )}
                      {ev.classification && b.ruleId.includes('classification') && ev.classification.recommended !== 'INDETERMINE' && (
                        <Button size="sm" variant="primary" onClick={() => ctl.setTicketType(ev.classification!.recommended as 'INCIDENT' | 'DEMANDE')}>
                          Corriger le type en {ev.classification.recommended === 'INCIDENT' ? 'Incident' : 'Demande'}
                        </Button>
                      )}
                      {b.field && (
                        <Button size="sm" variant="ghost" onClick={() => { ctl.closeModal(); ctl.focusField(b.field!); }}>
                          Aller au champ
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!allowed && <p className="font-medium">Veuillez corriger les éléments signalés avant de poursuivre.</p>}

          {showGuidelines && (
            <section className="rounded-md bg-slate-50 p-3 dark:bg-night-800">
              {guidelines.length ? guidelines.map((g) => (
                <div key={g.id} className="mb-2 last:mb-0">
                  <div className="font-semibold">{g.title}</div>
                  <div className="whitespace-pre-wrap text-[12px] text-slate-600 dark:text-slate-300">{g.content}</div>
                </div>
              )) : <div className="text-[12px] text-slate-500">Aucune consigne associée.</div>}
            </section>
          )}

          {derog && (
            <section className="space-y-2 rounded-md border border-warn-500/50 p-3">
              <div className="font-semibold">Demande de dérogation</div>
              <p className="text-[12px] text-slate-500">
                Validation déclarative tracée localement (non authentifiée dans cette version). Durée de validité : {policy.validityMinutes} min.
              </p>
              <select className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motif">
                {policy.reasons.map((r) => <option key={r}>{r}</option>)}
              </select>
              {policy.requireJustification && <textarea className={inputClass} placeholder="Justification (15 caractères minimum)" value={justification} onChange={(e) => setJustification(e.target.value)} aria-label="Justification" />}
              {policy.requireManagerName && <input className={inputClass} placeholder="Nom du Team Leader ayant validé" value={declaredBy} onChange={(e) => setDeclaredBy(e.target.value)} aria-label="Validation managériale" />}
              <Button variant="danger" disabled={!canSubmitDerog} onClick={() => void ctl.requestDerogation({ reason, justification, declaredBy })}>
                Escalader sous dérogation
              </Button>
            </section>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3 dark:border-night-700">
          <div className="flex gap-1.5">
            <Button variant="ghost" onClick={() => setShowGuidelines((v) => !v)}>
              <BookOpen size={14} /> Consignes
            </Button>
            {policy.enabled && !allowed && (
              <Button variant="ghost" onClick={() => setDerog((v) => !v)}>
                Dérogation
              </Button>
            )}
          </div>
          <div className="flex gap-1.5">
            <Button variant="secondary" onClick={() => ctl.closeModal()}>
              Revenir au ticket
            </Button>
            <Button variant="primary" onClick={() => ctl.retryFromModal()} data-testid="ig-modal-retry">
              <RefreshCw size={14} /> {allowed ? 'Poursuivre' : 'Relancer le contrôle'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
