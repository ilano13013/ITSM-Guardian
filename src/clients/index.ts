/**
 * Profils clients livrés par défaut.
 * Les règles propres à chaque client résident dans des fichiers de configuration
 * indépendants (JSON) validés par le schéma : aucune règle client dans le moteur.
 */
import dmbRaw from './dmb.profile.json';
import { ClientProfileSchema, type ClientProfile, type ItsmKind } from '@/core/types';

export const DEFAULT_PROFILES: ClientProfile[] = [ClientProfileSchema.parse(dmbRaw)];

/** Crée un profil vierge (aucune règle par défaut, mode observation) pour un nouveau client. */
export function createBlankProfile(id: string, code: string, name: string, itsm: ItsmKind = 'easyvista'): ClientProfile {
  return ClientProfileSchema.parse({
    id,
    code,
    name,
    itsm,
    status: 'pilot',
    enabled: false,
    urlPatterns: [],
    features: {},
    classification: {},
    ticketTypeValues: { incident: ['Incident'], request: ['Demande'] },
    locationPolicy: {},
    phonePolicy: {},
    equipmentPolicy: {},
    derogation: {},
    retention: {},
    updatedAt: new Date().toISOString(),
  });
}

/** Duplique le référentiel de qualification d'un profil existant vers un nouveau client (sans URL ni sélecteurs). */
export function cloneRulesFrom(source: ClientProfile, target: ClientProfile): ClientProfile {
  return ClientProfileSchema.parse({
    ...target,
    rules: source.rules.map((r) => ({ ...r, id: r.id.replace(/^[a-z0-9]+-/, `${target.id}-`) })),
    guidelines: source.guidelines,
    playbooks: source.playbooks,
  });
}
