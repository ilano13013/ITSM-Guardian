import type { ActionDiagnostic, FieldDiagnostic } from '@/adapters/types';
import { KEYS, readValue, writeValue } from './store';

/** Diagnostic d'association des champs (aucune valeur de ticket, uniquement des métadonnées). */
export interface StoredDiagnostics {
  at: string;
  url: string;
  fields: FieldDiagnostic[];
  actions: ActionDiagnostic[];
}

export const readDiagnostics = (clientId: string) => readValue<StoredDiagnostics>(KEYS.diagnostics(clientId));
export const writeDiagnostics = (clientId: string, d: StoredDiagnostics) => writeValue(KEYS.diagnostics(clientId), d);
