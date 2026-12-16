/**
 * Contrats d'intégration prévus pour l'industrialisation (phase 8).
 * Aucune implémentation n'est active dans le MVP : ITSM Guardian fonctionne sans
 * API EasyVista, sans backend et sans authentification centralisée.
 */
import type { ClientProfile, TicketSnapshot } from '@/core/types';
import type { StatEvent } from '@/stats/stats';

/** Accès à l'API REST EasyVista (lecture du ticket, référentiels), dans le respect des droits du technicien. */
export interface EasyVistaRestClient {
  getTicket(ticketNumber: string): Promise<TicketSnapshot>;
  listCatalogEntries(): Promise<string[]>;
  listAssignmentGroups(): Promise<string[]>;
}

/** Backend centralisé interne : configurations, statistiques agrégées, validation côté serveur. */
export interface GuardianBackend {
  fetchProfiles(): Promise<ClientProfile[]>;
  publishProfile(profile: ClientProfile): Promise<void>;
  pushAggregatedStats(events: StatEvent[]): Promise<void>;
  /** Validation serveur d'une escalade : seul moyen de rendre le contrôle incontournable. */
  validateEscalation(clientCode: string, snapshot: TicketSnapshot): Promise<{ allowed: boolean; reasons: string[] }>;
}

/** Authentification (Microsoft Entra ID) et rôles. */
export type Role = 'technician' | 'teamLeader' | 'operationsManager' | 'administrator';
export interface AuthProvider {
  currentUser(): Promise<{ id: string; displayName: string; roles: Role[] } | null>;
  /** Validation managériale authentifiée d'une dérogation. */
  approveDerogation(ticketRef: string, reason: string): Promise<{ approvedBy: string; signature: string }>;
}
