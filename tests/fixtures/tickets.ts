import type { FieldKey, TicketSnapshot } from '@/core/types';

/** Construit un instantané de ticket fictif (tous les champs détectés par défaut). */
export function snap(values: Partial<Record<FieldKey, string>>, undetected: FieldKey[] = []): TicketSnapshot {
  const keys: FieldKey[] = [
    'ticketNumber', 'ticketType', 'title', 'location', 'callbackNumber', 'equipment', 'context', 'description',
    'tasks', 'analysis', 'subject', 'category', 'subcategory', 'priority', 'assignmentGroup',
  ];
  const s: TicketSnapshot = {};
  for (const k of keys) {
    s[k] = undetected.includes(k) ? { detected: false, value: null } : { detected: true, value: values[k] ?? '' };
  }
  for (const [k, v] of Object.entries(values)) {
    if (!s[k as FieldKey]) s[k as FieldKey] = { detected: true, value: v ?? '' };
  }
  return s;
}

export const COMPLIANT_INCIDENT = {
  ticketNumber: 'INC-000104',
  ticketType: 'Incident',
  title: 'Outlook — Impossible d\'envoyer ou de recevoir des messages',
  location: 'Agence de Lyon, bâtiment B, bureau 204',
  callbackNumber: '04 72 18 45 90',
  equipment: 'PC-LYO-04521 (portable Dell Latitude)',
  context: 'Depuis ce matin 9h, au démarrage d\'Outlook. Aucun changement récent sur le poste. Seul l\'utilisateur est concerné.',
  description: 'L\'utilisateur ne parvient plus à envoyer ni recevoir de messages dans Outlook. Le message d\'erreur « Déconnecté du serveur » s\'affiche. Le webmail fonctionne. Impact : impossibilité de traiter les commandes fournisseurs.',
  tasks: '- Redémarrage du poste\n- Vérification de la connectivité réseau\n- Test d\'accès au webmail\n- Démarrage d\'Outlook en mode sans échec',
  analysis: 'Le redémarrage n\'a pas permis de rétablir la connexion. Le webmail fonctionne, ce qui exclut un problème de compte. Le profil Outlook local semble corrompu : recréation du profil à investiguer par le N2.',
  subject: 'Messagerie - Outlook',
  category: 'Logiciel',
  subcategory: 'Messagerie',
  priority: 'P3 - Normale',
  assignmentGroup: 'N2 - Support de proximité',
};
