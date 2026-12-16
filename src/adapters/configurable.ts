/**
 * Adaptateur DOM générique piloté par la configuration du profil client.
 *
 * L'adaptateur EasyVista s'appuie sur cette implémentation : les sélecteurs réels
 * d'EasyVista ne sont pas connus à l'avance et doivent être associés visuellement
 * par l'administrateur après inspection autorisée de l'interface.
 */
import type { ActionKey, ClientProfile, FieldKey, ItsmKind, TicketSnapshot } from '@/core/types';
import { FIELD_KEYS } from '@/core/types';
import type { ActionDiagnostic, FieldDiagnostic, ItsmAdapter, SnapshotResult } from './types';
import { querySelectorStrategy, readElementValue, resolveElement, resolveFrames, writeElementValue } from './dom/selectors';

const DISPLAY_NAMES: Record<ItsmKind, string> = {
  easyvista: 'EasyVista',
  glpi: 'GLPI',
  servicenow: 'ServiceNow',
  jira: 'Jira Service Management',
  isilog: 'Isilog',
  zendesk: 'Zendesk',
};

export class ConfigurableDomAdapter implements ItsmAdapter {
  readonly kind: ItsmKind;
  readonly displayName: string;
  readonly maturity: 'supported' | 'preview';

  constructor(
    private profile: ClientProfile,
    private doc: Document = document,
  ) {
    this.kind = profile.itsm;
    this.displayName = DISPLAY_NAMES[profile.itsm];
    this.maturity = profile.itsm === 'easyvista' ? 'supported' : 'preview';
  }

  setProfile(profile: ClientProfile): void {
    this.profile = profile;
  }

  private mapping(key: FieldKey) {
    return this.profile.fields.find((f) => f.key === key);
  }

  getFieldElement(key: FieldKey): Element | null {
    const m = this.mapping(key);
    if (!m || !m.selectors.length) return null;
    return resolveElement(this.doc, m.selectors, m.frames).element;
  }

  readSnapshot(): SnapshotResult {
    const snapshot: TicketSnapshot = {};
    const diagnostics: FieldDiagnostic[] = [];
    for (const key of FIELD_KEYS) {
      const m = this.mapping(key);
      if (!m || !m.selectors.length) {
        snapshot[key] = { detected: false, value: null };
        diagnostics.push({ key, configured: false, detected: false, usedSelector: null, usedIndex: -1, selectors: [], valueLength: 0 });
        continue;
      }
      const r = resolveElement(this.doc, m.selectors, m.frames);
      if (!r.element) {
        snapshot[key] = { detected: false, value: null };
        diagnostics.push({ key, configured: true, detected: false, usedSelector: null, usedIndex: -1, selectors: r.diagnostics, frameError: r.frameError, valueLength: 0 });
        continue;
      }
      const value = readElementValue(r.element, m.kind).slice(0, 20000);
      snapshot[key] = { detected: true, value };
      diagnostics.push({
        key,
        configured: true,
        detected: true,
        usedSelector: r.usedSelector,
        usedIndex: r.usedIndex,
        selectors: r.diagnostics,
        valueLength: value.length,
      });
    }
    return { snapshot, diagnostics };
  }

  matchAction(target: EventTarget | null): { key: ActionKey; element: Element } | null {
    if (!target || !(target as Node).nodeType) return null;
    const node = target as Node;
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    if (!el) return null;
    for (const a of this.profile.actions) {
      if (!a.selectors.length) continue;
      const f = resolveFrames(this.doc, a.frames);
      if (!f.doc || f.doc !== el.ownerDocument) continue;
      for (const sel of a.selectors) {
        let candidates: Element[] = [];
        try {
          candidates = querySelectorStrategy(f.doc, sel);
        } catch {
          continue;
        }
        const hit = candidates.find((c) => c === el || c.contains(el));
        if (hit) return { key: a.key, element: hit };
      }
    }
    return null;
  }

  diagnoseActions(): ActionDiagnostic[] {
    return (['escalate', 'transfer', 'save'] as ActionKey[]).map((key) => {
      const a = this.profile.actions.find((x) => x.key === key);
      if (!a || !a.selectors.length) return { key, configured: false, detected: false, usedSelector: null, selectors: [] };
      const r = resolveElement(this.doc, a.selectors, a.frames);
      return { key, configured: true, detected: !!r.element, usedSelector: r.usedSelector, selectors: r.diagnostics };
    });
  }

  writeField(key: FieldKey, value: string): boolean {
    const el = this.getFieldElement(key);
    return el ? writeElementValue(el, value) : false;
  }

  focusField(key: FieldKey): boolean {
    const el = this.getFieldElement(key) as HTMLElement | null;
    if (!el) return false;
    el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el.focus?.({ preventScroll: true });
    el.animate?.(
      [{ boxShadow: '0 0 0 0 rgba(47,107,255,0)' }, { boxShadow: '0 0 0 4px rgba(47,107,255,0.55)' }, { boxShadow: '0 0 0 0 rgba(47,107,255,0)' }],
      { duration: 1200, iterations: 2 },
    );
    return true;
  }

  observedDocuments(): Document[] {
    const docs = new Set<Document>([this.doc]);
    for (const m of [...this.profile.fields, ...this.profile.actions]) {
      if (m.frames.length) {
        const f = resolveFrames(this.doc, m.frames);
        if (f.doc) docs.add(f.doc);
      }
    }
    return [...docs];
  }
}

/** Fabrique d'adaptateurs : EasyVista pris en charge ; autres ITSM en préversion (même moteur configurable). */
export function createAdapter(profile: ClientProfile, doc: Document = document): ConfigurableDomAdapter {
  return new ConfigurableDomAdapter(profile, doc);
}
