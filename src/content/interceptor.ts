/**
 * Intercepteur d'actions (escalade, transfert).
 *
 * Principe : écoute en phase de capture sur la fenêtre (avant les gestionnaires de
 * l'application hôte). Pour une action interceptée en mode blocage :
 *  1. l'événement est suspendu (preventDefault + stopImmediatePropagation) ;
 *  2. le contrôle de conformité est exécuté (synchrone) ;
 *  3. si l'action est conforme, elle est rejouée UNE seule fois (clic natif) ;
 *  4. sinon, la fenêtre de refus est affichée.
 *
 * Garanties :
 *  - la sauvegarde simple n'est JAMAIS interceptée ;
 *  - aucune double soumission (verrou + jeton de rejeu à usage unique) ;
 *  - en mode observation, l'action n'est jamais bloquée (évaluation et journalisation seules).
 *
 * Limite : ce blocage est local au navigateur et contournable (désactivation de
 * l'extension, autre poste, API). Seule une validation côté serveur/workflow EasyVista
 * peut rendre le contrôle incontournable.
 */
import type { ActionKey } from '@/core/types';

export interface InterceptDecision {
  allowed: boolean;
}

export interface InterceptorHooks {
  matchAction(target: EventTarget | null): { key: ActionKey; element: Element } | null;
  /** Actions configurées comme interceptables (la sauvegarde est exclue d'office). */
  isIntercepted(key: ActionKey): boolean;
  mode(): 'observation' | 'blocking' | 'disabled';
  /** Évaluation synchrone au moment de la tentative. */
  decide(key: ActionKey): InterceptDecision;
  onBlocked(key: ActionKey, retry: () => void): void;
  onAllowed(key: ActionKey): void;
  onObserved(key: ActionKey, decision: InterceptDecision): void;
}

export class ActionInterceptor {
  private bypass: WeakSet<Element> = new WeakSet();
  private busy = false;
  private windows = new Set<Window>();
  private readonly clickHandler = (e: Event) => this.handle(e);
  private readonly submitHandler = (e: Event) => this.handleSubmit(e as SubmitEvent);

  constructor(private hooks: InterceptorHooks) {}

  attach(win: Window): void {
    if (this.windows.has(win)) return;
    this.windows.add(win);
    win.addEventListener('click', this.clickHandler, true);
    win.addEventListener('submit', this.submitHandler, true);
  }

  detachAll(): void {
    for (const w of this.windows) {
      try {
        w.removeEventListener('click', this.clickHandler, true);
        w.removeEventListener('submit', this.submitHandler, true);
      } catch {
        /* fenêtre déjà détruite */
      }
    }
    this.windows.clear();
  }

  /**
   * Rejoue l'action d'origine une seule fois, en laissant passer l'événement.
   * Le rejeu est différé (tâche suivante) pour que la distribution de l'événement
   * d'origine soit terminée : HTMLElement.click() est ignoré s'il est imbriqué.
   */
  private replay(element: Element, done?: () => void): void {
    const win = element.ownerDocument.defaultView ?? window;
    win.setTimeout(() => {
      this.bypass.add(element);
      try {
        if (element.isConnected) (element as HTMLElement).click();
      } finally {
        // Si l'hôte a retiré l'élément ou empêché le clic, on nettoie le jeton.
        this.bypass.delete(element);
        done?.();
      }
    }, 0);
  }

  private handleSubmit(e: SubmitEvent): void {
    const submitter = e.submitter;
    if (!submitter) return;
    const match = this.hooks.matchAction(submitter);
    if (!match || match.key === 'save' || !this.hooks.isIntercepted(match.key)) return;
    // Le clic sur le bouton a déjà été contrôlé ; un submit sans clic préalable autorisé est suspendu.
    if (this.bypass.has(match.element)) return;
    if (this.hooks.mode() !== 'blocking') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private handle(e: Event): void {
    const match = this.hooks.matchAction(e.target);
    if (!match) return;
    const { key, element } = match;
    if (key === 'save' || !this.hooks.isIntercepted(key)) return; // Sauvegarde jamais bloquée.
    if (this.bypass.has(element)) {
      this.bypass.delete(element); // Jeton à usage unique : laisse passer le rejeu.
      return;
    }
    const mode = this.hooks.mode();
    if (mode === 'disabled') return;

    if (mode === 'observation') {
      // Ne jamais bloquer : évaluer puis notifier, sans retarder l'action.
      try {
        this.hooks.onObserved(key, this.hooks.decide(key));
      } catch {
        /* l'observation ne doit jamais perturber l'application hôte */
      }
      return;
    }

    e.preventDefault();
    e.stopImmediatePropagation();
    if (this.busy) return; // Double clic pendant le traitement ou le rejeu : ignoré.
    this.busy = true;
    let decision: InterceptDecision;
    try {
      decision = this.hooks.decide(key);
    } catch {
      // En cas d'erreur interne, on ne bloque pas le travail du technicien.
      decision = { allowed: true };
    }
    if (decision.allowed) {
      this.hooks.onAllowed(key);
      this.replay(element, () => (this.busy = false));
      return;
    }
    this.busy = false;
    let used = false;
    this.hooks.onBlocked(key, () => {
      if (used || this.busy) return;
      used = true;
      this.busy = true;
      this.hooks.onAllowed(key);
      this.replay(element, () => (this.busy = false));
    });
  }
}
