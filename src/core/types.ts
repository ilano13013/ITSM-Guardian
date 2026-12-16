/**
 * Modèle de domaine ITSM Guardian.
 *
 * Toutes les structures de configuration sont décrites par des schémas Zod afin
 * de valider systématiquement les profils importés ou stockés (protection contre
 * les configurations corrompues ou malveillantes).
 *
 * Aucune règle propre à un client n'est définie ici : ce fichier ne décrit que
 * des structures génériques.
 */
import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Champs et actions                                                   */
/* ------------------------------------------------------------------ */

export const FIELD_KEYS = [
  'ticketNumber',
  'ticketType',
  'requester',
  'beneficiary',
  'title',
  'location',
  'callbackNumber',
  'equipment',
  'context',
  'description',
  'tasks',
  'analysis',
  'subject',
  'category',
  'subcategory',
  'status',
  'priority',
  'urgency',
  'impact',
  'assignmentGroup',
  'comments',
  'attachments',
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
export const FieldKeySchema = z.enum(FIELD_KEYS);

export const FIELD_LABELS: Record<FieldKey, string> = {
  ticketNumber: 'Numéro du ticket',
  ticketType: 'Type de ticket',
  requester: 'Demandeur',
  beneficiary: 'Bénéficiaire',
  title: 'Titre',
  location: 'Localisation',
  callbackNumber: 'Numéro de rappel',
  equipment: 'Matériel',
  context: "Contexte de l'incident",
  description: 'Description',
  tasks: 'Tâches',
  analysis: "Analyse de l'incident",
  subject: 'Sujet',
  category: 'Catégorie',
  subcategory: 'Sous-catégorie',
  status: 'Statut',
  priority: 'Priorité',
  urgency: 'Urgence',
  impact: 'Impact',
  assignmentGroup: "Groupe d'affectation",
  comments: 'Commentaires',
  attachments: 'Pièces jointes',
};

/** Champs considérés comme données personnelles : jamais journalisés ni exportés. */
export const SENSITIVE_FIELDS: FieldKey[] = ['requester', 'beneficiary', 'callbackNumber', 'location'];

export const ACTION_KEYS = ['escalate', 'transfer', 'save'] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];
export const ActionKeySchema = z.enum(ACTION_KEYS);
export const ACTION_LABELS: Record<ActionKey, string> = {
  escalate: 'Escalade',
  transfer: 'Transfert',
  save: 'Sauvegarde',
};

export const TicketTypeSchema = z.enum(['INCIDENT', 'DEMANDE']);
export type TicketType = z.infer<typeof TicketTypeSchema>;
export type RecommendedType = TicketType | 'INDETERMINE';

/* ------------------------------------------------------------------ */
/* Sélecteurs / association des champs                                  */
/* ------------------------------------------------------------------ */

/**
 * Un sélecteur est une chaîne préfixée par sa stratégie :
 *  - `css:<sélecteur CSS>` (par défaut si aucun préfixe) ; ` >>> ` traverse un shadow root ;
 *  - `label:<texte du libellé>` : recherche d'un libellé visible puis du contrôle associé ;
 *  - `xpath:<expression>`.
 */
export const SelectorSchema = z.string().min(1).max(500);

export const FieldKindSchema = z.enum(['auto', 'input', 'select', 'richtext', 'text']);

export const FieldMappingSchema = z.object({
  key: FieldKeySchema,
  /** Sélecteurs par ordre de priorité : le premier est le principal, les suivants sont des secours. */
  selectors: z.array(SelectorSchema).max(10).default([]),
  /** Chaîne de sélecteurs d'iframes (même origine) à traverser depuis le document principal. */
  frames: z.array(SelectorSchema).max(5).default([]),
  kind: FieldKindSchema.default('auto'),
  /** Origine de l'association : simulateur, association visuelle, saisie manuelle. */
  source: z.enum(['simulator', 'visual', 'manual']).default('manual'),
  updatedAt: z.string().optional(),
});
export type FieldMapping = z.infer<typeof FieldMappingSchema>;

export const ActionMappingSchema = z.object({
  key: ActionKeySchema,
  label: z.string().max(100).default(''),
  selectors: z.array(SelectorSchema).max(10).default([]),
  frames: z.array(SelectorSchema).max(5).default([]),
  /** Les sauvegardes ne sont jamais interceptées, quelle que soit cette valeur. */
  intercept: z.boolean().default(true),
  source: z.enum(['simulator', 'visual', 'manual']).default('manual'),
});
export type ActionMapping = z.infer<typeof ActionMappingSchema>;

/* ------------------------------------------------------------------ */
/* Règles                                                              */
/* ------------------------------------------------------------------ */

export const SeveritySchema = z.enum(['INFO', 'WARNING', 'BLOCKER']);
export type Severity = z.infer<typeof SeveritySchema>;

export const CheckStatusSchema = z.enum(['COMPLIANT', 'NON_COMPLIANT', 'TO_CONFIRM', 'NOT_APPLICABLE', 'UNVERIFIABLE']);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const STATUS_LABELS: Record<CheckStatus, string> = {
  COMPLIANT: 'Conforme',
  NON_COMPLIANT: 'Non conforme',
  TO_CONFIRM: 'À confirmer',
  NOT_APPLICABLE: 'Non applicable',
  UNVERIFIABLE: 'Non vérifiable',
};

export const ConditionOperatorSchema = z.enum(['equals', 'notEquals', 'contains', 'notContains', 'matches', 'isEmpty', 'isNotEmpty', 'in']);
export const FieldConditionSchema = z.object({
  field: FieldKeySchema,
  op: ConditionOperatorSchema,
  value: z.union([z.string().max(500), z.array(z.string().max(200)).max(200)]).optional(),
});
export type FieldCondition = z.infer<typeof FieldConditionSchema>;

/** Conditions d'application d'une règle (toutes doivent être satisfaites ; liste vide = toujours). */
export const RuleConditionsSchema = z.object({
  actions: z.array(ActionKeySchema).default([]),
  ticketTypes: z.array(TicketTypeSchema).default([]),
  categories: z.array(z.string().max(200)).default([]),
  subcategories: z.array(z.string().max(200)).default([]),
  subjects: z.array(z.string().max(200)).default([]),
  priorities: z.array(z.string().max(100)).default([]),
  assignmentGroups: z.array(z.string().max(200)).default([]),
  fields: z.array(FieldConditionSchema).default([]),
});
export type RuleConditions = z.infer<typeof RuleConditionsSchema>;

export const QUALITY_ANALYZERS = [
  'title',
  'location',
  'phone',
  'equipment',
  'context',
  'description',
  'tasks',
  'analysis',
  'subject',
  'freeText',
] as const;
export const QualityAnalyzerSchema = z.enum(QUALITY_ANALYZERS);
export type QualityAnalyzer = z.infer<typeof QualityAnalyzerSchema>;

export const CheckSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('required'), field: FieldKeySchema }),
  z.object({ type: z.literal('minLength'), field: FieldKeySchema, min: z.number().int().min(1).max(5000) }),
  z.object({ type: z.literal('pattern'), field: FieldKeySchema, pattern: z.string().max(500), flags: z.string().max(5).default('i') }),
  z.object({ type: z.literal('forbiddenValues'), field: FieldKeySchema, values: z.array(z.string().max(200)).max(500) }),
  z.object({ type: z.literal('allowedValues'), field: FieldKeySchema, values: z.array(z.string().max(200)).max(2000) }),
  z.object({ type: z.literal('quality'), field: FieldKeySchema, analyzer: QualityAnalyzerSchema }),
  z.object({
    type: z.literal('consistency'),
    kind: z.enum(['titleDescription', 'subjectContent', 'tasksVsAnalysis', 'categoryType']),
  }),
  z.object({
    type: z.literal('referential'),
    field: FieldKeySchema,
    source: z.enum(['subjects', 'categories', 'subcategories', 'assignmentGroups']),
  }),
  z.object({ type: z.literal('conditionalRequired'), field: FieldKeySchema, when: z.array(FieldConditionSchema).min(1) }),
  z.object({ type: z.literal('classification') }),
  z.object({ type: z.literal('acknowledgement'), guidelineId: z.string().max(100) }),
]);
export type Check = z.infer<typeof CheckSchema>;

export const RuleExceptionSchema = z.object({
  id: z.string().max(100),
  description: z.string().max(500),
  conditions: RuleConditionsSchema,
  /** Validation déclarative (aucune authentification dans le MVP local). */
  approvedBy: z.string().max(200).default(''),
  approvedAt: z.string().max(50).default(''),
});
export type RuleException = z.infer<typeof RuleExceptionSchema>;

export const RuleSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  description: z.string().max(1000).default(''),
  enabled: z.boolean().default(true),
  severity: SeveritySchema,
  /** Criticité appliquée aux résultats « À confirmer » (contrôles qualitatifs incertains). */
  uncertainSeverity: SeveritySchema.default('WARNING'),
  /** Le critère fait partie du référentiel de qualification affiché en checklist. */
  criterion: FieldKeySchema.optional(),
  conditions: RuleConditionsSchema,
  check: CheckSchema,
  message: z.string().max(500).default(''),
  fixHint: z.string().max(500).default(''),
  guidelineIds: z.array(z.string().max(100)).default([]),
  exceptions: z.array(RuleExceptionSchema).default([]),
});
export type Rule = z.infer<typeof RuleSchema>;

/* ------------------------------------------------------------------ */
/* Consignes, référentiels et assistance                                */
/* ------------------------------------------------------------------ */

export const GuidelineSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  kind: z.enum(['procedure', 'escalation', 'mandatoryQuestion', 'template', 'diagnostic', 'classification', 'category', 'group']),
  content: z.string().max(5000),
  /** Portée de la consigne (liste vide = toujours applicable). */
  scope: RuleConditionsSchema,
  enabled: z.boolean().default(true),
});
export type Guideline = z.infer<typeof GuidelineSchema>;

export const PlaybookQuestionSchema = z.object({
  id: z.string().max(100),
  text: z.string().max(300),
  /** Motifs (regex, insensibles à la casse et aux accents) indiquant que l'information est déjà présente. */
  answeredBy: z.array(z.string().max(300)).default([]),
  /** Champ qui, s'il est renseigné, répond à la question. */
  answeredByField: FieldKeySchema.optional(),
  onlyFor: z.array(TicketTypeSchema).default([]),
});
export type PlaybookQuestion = z.infer<typeof PlaybookQuestionSchema>;

export const PlaybookSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  /** Mots-clés (regex) de détection du sujet. */
  triggers: z.array(z.string().max(300)).min(1),
  questions: z.array(PlaybookQuestionSchema).default([]),
  /** Actions de diagnostic issues d'un référentiel validé : suggérées, jamais présentées comme réalisées. */
  suggestedTasks: z.array(z.string().max(300)).default([]),
  /** Libellé de sujet du référentiel client à proposer (doit exister dans `subjects`). */
  subjectHint: z.string().max(200).optional(),
  titleLabel: z.string().max(100).optional(),
  /** Types de ticket concernés (vide = tous). Ignoré si la classification est indéterminée. */
  ticketTypes: z.array(TicketTypeSchema).default([]),
});
export type Playbook = z.infer<typeof PlaybookSchema>;

export const CategorySchema = z.object({
  name: z.string().min(1).max(200),
  subcategories: z.array(z.string().max(200)).default([]),
  /** Type attendu pour la catégorie, si elle est spécifique. */
  expectedType: TicketTypeSchema.optional(),
});
export type Category = z.infer<typeof CategorySchema>;

export const ClassificationSignalSchema = z.object({
  pattern: z.string().max(300),
  type: TicketTypeSchema,
  weight: z.number().min(0).max(10),
  label: z.string().max(200),
});
export type ClassificationSignal = z.infer<typeof ClassificationSignalSchema>;

/* ------------------------------------------------------------------ */
/* Profil client                                                       */
/* ------------------------------------------------------------------ */

export const ITSM_KINDS = ['easyvista', 'glpi', 'servicenow', 'jira', 'isilog', 'zendesk'] as const;
export const ItsmKindSchema = z.enum(ITSM_KINDS);
export type ItsmKind = z.infer<typeof ItsmKindSchema>;

export const ClientProfileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().regex(/^[a-z0-9-]{2,40}$/),
  code: z.string().regex(/^[A-Z0-9]{2,12}$/),
  name: z.string().min(1).max(200),
  itsm: ItsmKindSchema,
  language: z.enum(['fr', 'en']).default('fr'),
  status: z.enum(['pilot', 'active', 'inactive']).default('pilot'),
  enabled: z.boolean().default(true),
  /** Motifs d'URL (format match pattern Chrome : https://hote/chemin*) où l'extension est autorisée. */
  urlPatterns: z.array(z.string().max(300)).max(20).default([]),
  features: z.object({
    preEscalationControl: z.boolean().default(true),
    qualificationAssistant: z.boolean().default(true),
    classification: z.boolean().default(true),
    writingAssistant: z.boolean().default(true),
  }),
  /** Observation : aucune action n'est bloquée. Blocage : à activer après validation du pilote. */
  enforcementMode: z.enum(['observation', 'blocking']).default('observation'),
  /** Politique appliquée à un champ obligatoire non détectable. */
  unverifiablePolicy: z.enum(['block', 'warn']).default('block'),
  classification: z.object({
    /** Exige une validation explicite du technicien en cas d'incohérence avant escalade. */
    requireConfirmationOnMismatch: z.boolean().default(true),
    /** Score heuristique minimal (0-100) pour signaler une incohérence. */
    mismatchThreshold: z.number().min(0).max(100).default(55),
    extraSignals: z.array(ClassificationSignalSchema).default([]),
  }),
  ticketTypeValues: z.object({
    incident: z.array(z.string().max(100)).default([]),
    request: z.array(z.string().max(100)).default([]),
  }),
  locationPolicy: z.object({
    keywords: z.array(z.string().max(100)).default([]),
    patterns: z.array(z.string().max(300)).default([]),
    knownSites: z.array(z.string().max(200)).default([]),
  }),
  phonePolicy: z.object({
    allowFrench: z.boolean().default(true),
    allowInternational: z.boolean().default(true),
    allowInternalExtensions: z.boolean().default(false),
    internalExtensionPattern: z.string().max(200).default('^\\d{4,5}$'),
  }),
  equipmentPolicy: z.object({
    allowNotApplicable: z.boolean().default(false),
    notApplicableValues: z.array(z.string().max(100)).default(['Non applicable', 'N/A']),
    /** N/A autorisé uniquement pour ces types (vide = tous si autorisé). */
    notApplicableTypes: z.array(TicketTypeSchema).default([]),
    patterns: z.array(z.string().max(300)).default([]),
  }),
  subjects: z.array(z.string().max(200)).max(2000).default([]),
  categories: z.array(CategorySchema).max(500).default([]),
  assignmentGroups: z.array(z.string().max(200)).max(500).default([]),
  rules: z.array(RuleSchema).max(500).default([]),
  guidelines: z.array(GuidelineSchema).max(500).default([]),
  playbooks: z.array(PlaybookSchema).max(200).default([]),
  fields: z.array(FieldMappingSchema).max(FIELD_KEYS.length).default([]),
  actions: z.array(ActionMappingSchema).max(10).default([]),
  derogation: z.object({
    enabled: z.boolean().default(false),
    reasons: z.array(z.string().max(200)).default([]),
    requireJustification: z.boolean().default(true),
    requireManagerName: z.boolean().default(true),
    validityMinutes: z.number().int().min(1).max(1440).default(60),
  }),
  retention: z.object({
    statsDays: z.number().int().min(1).max(730).default(90),
    auditDays: z.number().int().min(1).max(730).default(180),
  }),
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().default(''),
  notes: z.string().max(2000).default(''),
});
export type ClientProfile = z.infer<typeof ClientProfileSchema>;
export type ClientProfileInput = z.input<typeof ClientProfileSchema>;

/* ------------------------------------------------------------------ */
/* Ticket observé et résultats                                          */
/* ------------------------------------------------------------------ */

export interface FieldValue {
  /** Le champ a été localisé dans l'interface. */
  detected: boolean;
  /** Valeur textuelle normalisée (null si non détecté). */
  value: string | null;
}

export type TicketSnapshot = Partial<Record<FieldKey, FieldValue>>;

export interface EvaluationContext {
  action: ActionKey | null;
  /** Type actuellement sélectionné, normalisé à partir des valeurs configurées. */
  selectedType: TicketType | null;
  /** Confirmations explicites du technicien (identifiants de règle). */
  confirmations: string[];
  /** Consignes dont le technicien a accusé réception. */
  acknowledgements: string[];
}

export interface CheckResult {
  ruleId: string;
  ruleName: string;
  field?: FieldKey;
  criterion?: FieldKey;
  status: CheckStatus;
  /** Criticité effective du résultat (null si conforme / non applicable). */
  severity: Severity | null;
  message: string;
  details: string[];
  fixHint?: string;
  /** Le résultat peut être levé par une confirmation explicite du technicien. */
  confirmable?: boolean;
  guidelineIds: string[];
}

export interface ClassificationResult {
  recommended: RecommendedType;
  /** Score heuristique 0-100 (n'est PAS une probabilité statistique). */
  confidence: number;
  justification: string[];
  missingInfo: string[];
  questions: string[];
  scores: { incident: number; request: number };
  signals: { label: string; type: TicketType; weight: number }[];
}

export interface EvaluationResult {
  clientCode: string;
  action: ActionKey | null;
  applicable: CheckResult[];
  passed: CheckResult[];
  anomalies: CheckResult[];
  unverifiable: CheckResult[];
  blockers: CheckResult[];
  warnings: CheckResult[];
  infos: CheckResult[];
  /** Score de conformité (0-100) calculé uniquement sur les contrôles évaluables. */
  score: number;
  /** Part des contrôles applicables qui ont pu être évalués (0-100). */
  coverage: number;
  escalationAllowed: boolean;
  classification: ClassificationResult | null;
  selectedType: TicketType | null;
  evaluatedAt: string;
}
