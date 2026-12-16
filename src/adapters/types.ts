/**
 * Contrat des adaptateurs ITSM.
 *
 * Un adaptateur traduit l'interface web d'un ITSM (EasyVista, GLPI, ServiceNow…)
 * en instantané de ticket générique et localise les actions (escalade, transfert,
 * sauvegarde). Le moteur de conformité ne dépend jamais d'un adaptateur.
 */
import type { ActionKey, FieldKey, ItsmKind, TicketSnapshot } from '@/core/types';
import type { ResolveDiagnostic } from './dom/selectors';

export interface FieldDiagnostic {
  key: FieldKey;
  configured: boolean;
  detected: boolean;
  usedSelector: string | null;
  /** Index du sélecteur utilisé : 0 = principal, > 0 = secours. */
  usedIndex: number;
  selectors: ResolveDiagnostic[];
  frameError?: string;
  /** Longueur de la valeur lue (le contenu n'est jamais conservé dans le diagnostic). */
  valueLength: number;
}

export interface ActionDiagnostic {
  key: ActionKey;
  configured: boolean;
  detected: boolean;
  usedSelector: string | null;
  selectors: ResolveDiagnostic[];
}

export interface SnapshotResult {
  snapshot: TicketSnapshot;
  diagnostics: FieldDiagnostic[];
}

export interface ItsmAdapter {
  readonly kind: ItsmKind;
  readonly displayName: string;
  /** Adaptateur pleinement pris en charge ou préparatoire. */
  readonly maturity: 'supported' | 'preview';
  readSnapshot(): SnapshotResult;
  /** Identifie l'action configurée correspondant à l'élément cliqué (ou à l'un de ses ancêtres). */
  matchAction(target: EventTarget | null): { key: ActionKey; element: Element } | null;
  diagnoseActions(): ActionDiagnostic[];
  getFieldElement(key: FieldKey): Element | null;
  /** Écrit une valeur — uniquement sur validation explicite du technicien. */
  writeField(key: FieldKey, value: string): boolean;
  focusField(key: FieldKey): boolean;
  /** Documents à observer (document principal + iframes de même origine configurées). */
  observedDocuments(): Document[];
}
