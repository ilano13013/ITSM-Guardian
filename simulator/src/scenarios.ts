/**
 * Scénarios de démonstration — DONNÉES ENTIÈREMENT FICTIVES.
 * Aucun nom, numéro ou site ne correspond à des données réelles de client.
 */
export interface SimTicket {
  number: string;
  scenario: string;
  expected: string;
  type: 'Incident' | 'Demande' | '';
  requester: string;
  beneficiary: string;
  title: string;
  location: string;
  callback: string;
  equipment: string;
  context: string;
  description: string;
  tasks: string;
  analysis: string;
  subject: string;
  category: string;
  subcategory: string;
  status: string;
  priority: string;
  urgency: string;
  impact: string;
  group: string;
  comments: string;
  /** Scénario 7 : la structure HTML du champ Localisation change. */
  alteredLocationMarkup?: boolean;
}

const base = {
  requester: 'Camille Martin (fictif)',
  beneficiary: 'Camille Martin (fictif)',
  status: 'En cours',
  urgency: 'Moyenne',
  impact: 'Utilisateur',
  priority: 'P3 - Normale',
  comments: '',
};

export const SCENARIOS: SimTicket[] = [
  {
    ...base,
    number: 'INC-004582',
    scenario: '1 — Incident Outlook incomplet',
    expected: 'Escalade bloquée : localisation, numéro de rappel et analyse manquants.',
    type: 'Incident',
    title: "Outlook — Impossible d'envoyer ou de recevoir des messages",
    location: '',
    callback: '',
    equipment: 'PC-LYO-04521',
    context: "Depuis ce matin 9h, au démarrage d'Outlook. Aucun changement récent sur le poste.",
    description: "L'utilisateur ne parvient plus à envoyer ni recevoir de messages dans Outlook. Le message « Déconnecté » s'affiche dans la barre d'état. Le webmail fonctionne.",
    tasks: '- Redémarrage du poste\n- Vérification de la connectivité réseau\n- Test du webmail',
    analysis: '',
    subject: 'Messagerie - Outlook',
    category: 'Logiciel',
    subcategory: 'Messagerie',
    group: 'N2 - Support de proximité',
  },
  {
    ...base,
    number: 'INC-004583',
    scenario: '2 — Demande mal classifiée (Visio)',
    expected: 'Type recommandé : Demande — invitation à corriger ou confirmer la classification.',
    type: 'Incident',
    title: 'Installation de Microsoft Visio',
    location: 'Agence de Nantes, bureau 12',
    callback: '02 40 11 22 85',
    equipment: 'PC-NTE-01187',
    context: 'Besoin pour la réalisation de schémas de chantier à partir de la semaine prochaine. Validation du responsable obtenue.',
    description: "L'utilisateur souhaite installer Microsoft Visio sur son ordinateur professionnel.",
    tasks: '- Vérification du catalogue logiciel\n- Vérification de la disponibilité des licences',
    analysis: 'Logiciel non présent sur le poste. Une licence est disponible, installation à planifier par le N2.',
    subject: "Logiciel - Demande d'installation",
    category: 'Logiciel',
    subcategory: 'Bureautique',
    group: 'N2 - Applications',
  },
  {
    ...base,
    number: 'INC-004584',
    scenario: '3 — Incident VPN',
    expected: 'Type recommandé : Incident — questions de qualification VPN proposées.',
    type: 'Incident',
    title: 'VPN — Connexion impossible',
    location: 'Télétravail (domicile)',
    callback: '06 71 23 45 89',
    equipment: '',
    context: '',
    description: "L'utilisateur ne parvient plus à se connecter au VPN depuis ce matin. Le service fonctionnait normalement hier.",
    tasks: '',
    analysis: '',
    subject: 'Accès distant - VPN',
    category: 'Réseau',
    subcategory: 'VPN',
    group: 'N3 - Réseau et sécurité',
  },
  {
    ...base,
    number: 'INC-004585',
    scenario: '4 — Ticket conforme',
    expected: 'Escalade autorisée.',
    type: 'Incident',
    title: "Outlook — Impossible d'envoyer ou de recevoir des messages",
    location: 'Agence de Lyon, bâtiment B, bureau 204',
    callback: '04 72 18 45 90',
    equipment: 'PC-LYO-04521 (portable)',
    context: "Depuis ce matin 9h, au démarrage d'Outlook. Aucun changement récent sur le poste. Seul l'utilisateur est concerné.",
    description: "L'utilisateur ne parvient plus à envoyer ni recevoir de messages dans Outlook. Le message d'erreur « Déconnecté du serveur » s'affiche. Le webmail fonctionne. Impact : traitement des commandes fournisseurs bloqué.",
    tasks: "- Redémarrage du poste\n- Vérification de la connectivité réseau\n- Test d'accès au webmail\n- Démarrage d'Outlook en mode sans échec",
    analysis: "Le redémarrage n'a pas permis de rétablir la connexion. Le webmail fonctionne, ce qui exclut un problème de compte. Le profil Outlook local semble corrompu : recréation du profil à investiguer par le N2.",
    subject: 'Messagerie - Outlook',
    category: 'Logiciel',
    subcategory: 'Messagerie',
    group: 'N2 - Support de proximité',
  },
  {
    ...base,
    number: 'INC-004586',
    scenario: '5 — Contournement de qualification',
    expected: 'Contenus manifestement insuffisants détectés.',
    type: 'Incident',
    title: '...',
    location: '   ',
    callback: '0000000000',
    equipment: 'xxxxxx',
    context: 'RAS',
    description: 'Ça ne marche pas.',
    tasks: 'fait',
    analysis: 'voir ci-dessus',
    subject: 'Poste de travail - Système',
    category: 'Matériel',
    subcategory: 'Poste de travail',
    group: 'N2 - Support de proximité',
  },
  {
    ...base,
    number: 'INC-004587',
    scenario: '6 — Classification ambiguë',
    expected: 'Type indéterminé et question complémentaire.',
    type: 'Incident',
    title: 'Logiciel de métré — installation',
    location: 'Chantier Tour Horizon, base vie',
    callback: '06 44 18 27 63',
    equipment: 'PC-CHT-00912',
    context: 'Signalé ce matin par le conducteur de travaux.',
    description: "L'utilisateur souhaite installer le logiciel de métré car celui-ci ne fonctionne plus.",
    tasks: '- Vérification de la présence du logiciel dans le catalogue',
    analysis: 'Situation à clarifier avec l\'utilisateur avant traitement.',
    subject: "Logiciel - Demande d'installation",
    category: 'Logiciel',
    subcategory: 'Application métier',
    group: 'N2 - Applications',
  },
  {
    ...base,
    number: 'INC-004588',
    scenario: '7 — Champ non détecté',
    expected: 'Localisation « Non vérifiable » : diagnostic et politique configurée (bloquant par défaut).',
    type: 'Incident',
    title: "Imprimante — Impossible d'imprimer depuis le poste",
    location: 'Agence de Bordeaux, 1er étage',
    callback: '05 56 20 31 44',
    equipment: 'Imprimante PRN-BDX-07',
    context: "Depuis hier après-midi, à chaque impression. D'autres utilisateurs de l'étage sont concernés.",
    description: "Les utilisateurs du 1er étage ne parviennent plus à imprimer sur l'imprimante PRN-BDX-07. Les documents restent en file d'attente. L'écran de l'imprimante n'affiche aucune erreur.",
    tasks: "- Vérification de l'état de l'imprimante\n- Vérification de la file d'attente d'impression\n- Test depuis un autre poste",
    analysis: "Le test depuis un autre poste échoue également : le problème semble lié à l'imprimante ou au serveur d'impression. Redémarrage du spouleur à investiguer par le N2.",
    subject: 'Impression',
    category: 'Matériel',
    subcategory: 'Imprimante',
    group: 'N2 - Support de proximité',
    alteredLocationMarkup: true,
  },
];

export function blankTicket(n: number): SimTicket {
  return {
    ...base,
    number: `INC-00${4600 + n}`,
    scenario: 'Nouveau ticket',
    expected: 'Saisie libre.',
    type: '',
    title: '', location: '', callback: '', equipment: '', context: '', description: '', tasks: '', analysis: '',
    subject: '', category: '', subcategory: '', group: '',
  };
}
