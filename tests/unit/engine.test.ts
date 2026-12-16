import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILES, createBlankProfile } from '@/clients';
import { criterionStatus, evaluate, resolveTicketType } from '@/core/compliance/engine';
import { ClientProfileSchema, type ClientProfile, type FieldKey } from '@/core/types';
import { COMPLIANT_INCIDENT, snap } from '../fixtures/tickets';

const DMB = DEFAULT_PROFILES[0];
const NINE: FieldKey[] = ['title', 'location', 'callbackNumber', 'equipment', 'context', 'description', 'tasks', 'analysis', 'subject'];

function withProfile(patch: (p: ClientProfile) => void): ClientProfile {
  const p = structuredClone(DMB);
  patch(p);
  return ClientProfileSchema.parse(p);
}

describe('Profil DMB', () => {
  it('est valide et contient les neuf critères bloquants', () => {
    expect(DMB.code).toBe('DMB');
    expect(DMB.itsm).toBe('easyvista');
    const criteria = DMB.rules.filter((r) => r.criterion).map((r) => r.criterion);
    expect(new Set(criteria)).toEqual(new Set(NINE));
    expect(DMB.rules.filter((r) => r.criterion).every((r) => r.severity === 'BLOCKER')).toBe(true);
    expect(DMB.features).toEqual({ preEscalationControl: true, qualificationAssistant: true, classification: true, writingAssistant: true });
  });

  it('résout les types EasyVista configurés', () => {
    expect(resolveTicketType(DMB, 'Incident')).toBe('INCIDENT');
    expect(resolveTicketType(DMB, 'Demande de service')).toBe('DEMANDE');
    expect(resolveTicketType(DMB, '')).toBeNull();
  });
});

describe('Moteur de conformité — scénarios', () => {
  it('scénario 4 : ticket conforme → escalade autorisée', () => {
    const r = evaluate(DMB, snap(COMPLIANT_INCIDENT), { action: 'escalate' });
    expect(r.blockers.map((b) => `${b.ruleId}: ${b.details.join(' ')}`)).toEqual([]);
    expect(r.escalationAllowed).toBe(true);
    expect(r.coverage).toBe(100);
    for (const k of NINE) expect(criterionStatus(r, k).status).toBe('COMPLIANT');
    expect(r.score).toBeGreaterThanOrEqual(90);
  });

  it('scénario 1 : localisation, rappel et analyse manquants → escalade bloquée', () => {
    const r = evaluate(DMB, snap({ ...COMPLIANT_INCIDENT, location: '', callbackNumber: '', analysis: '' }), { action: 'escalate' });
    expect(r.escalationAllowed).toBe(false);
    expect(r.blockers.map((b) => b.criterion).sort()).toEqual(['analysis', 'callbackNumber', 'location']);
    expect(criterionStatus(r, 'location').status).toBe('NON_COMPLIANT');
  });

  it('scénario 2 : demande Visio saisie en incident → incohérence à confirmer, bloquante', () => {
    const t = { ...COMPLIANT_INCIDENT, description: "L'utilisateur souhaite installer Microsoft Visio sur son ordinateur professionnel.", title: 'Installation de Microsoft Visio', context: "Besoin pour la réalisation de plans de chantier à partir de la semaine prochaine.", subject: 'Logiciel - Demande d\'installation', analysis: 'Logiciel non présent sur le poste, licence à attribuer.' };
    const r = evaluate(DMB, snap(t), { action: 'escalate' });
    expect(r.classification?.recommended).toBe('DEMANDE');
    const cls = r.applicable.find((a) => a.ruleId === 'dmb-classification')!;
    expect(cls.status).toBe('TO_CONFIRM');
    expect(cls.severity).toBe('BLOCKER');
    expect(cls.details[0]).toContain('semble correspondre à une demande');
    expect(r.escalationAllowed).toBe(false);

    // Confirmation explicite du technicien → levée de l'incohérence.
    const r2 = evaluate(DMB, snap(t), { action: 'escalate', confirmations: ['dmb-classification'] });
    expect(r2.applicable.find((a) => a.ruleId === 'dmb-classification')!.status).toBe('COMPLIANT');

    // Correction du type → cohérent.
    const r3 = evaluate(DMB, snap({ ...t, ticketType: 'Demande' }), { action: 'escalate' });
    expect(r3.applicable.find((a) => a.ruleId === 'dmb-classification')!.status).toBe('COMPLIANT');
  });

  it('scénario 5 : contournement de qualification → contenus détectés comme insuffisants', () => {
    const r = evaluate(
      DMB,
      snap({ ...COMPLIANT_INCIDENT, title: '...', location: '     ', equipment: 'xxxxxx', context: 'RAS', tasks: 'fait', analysis: 'voir ci-dessus', description: 'Ça ne marche pas.' }),
      { action: 'escalate' },
    );
    for (const k of ['title', 'location', 'equipment', 'context', 'tasks', 'analysis', 'description'] as FieldKey[]) {
      expect(criterionStatus(r, k).status, k).toBe('NON_COMPLIANT');
    }
    expect(r.escalationAllowed).toBe(false);
  });

  it('scénario 7 : champ non détecté → non vérifiable, jamais conforme, bloquant selon politique', () => {
    const r = evaluate(DMB, snap(COMPLIANT_INCIDENT, ['location']), { action: 'escalate' });
    const loc = criterionStatus(r, 'location');
    expect(loc.status).toBe('UNVERIFIABLE');
    expect(r.passed.some((p) => p.criterion === 'location')).toBe(false);
    expect(r.coverage).toBeLessThan(100);
    expect(r.escalationAllowed).toBe(false);

    const lenient = withProfile((p) => (p.unverifiablePolicy = 'warn'));
    const r2 = evaluate(lenient, snap(COMPLIANT_INCIDENT, ['location']), { action: 'escalate' });
    expect(criterionStatus(r2, 'location').severity).toBe('WARNING');
    expect(r2.escalationAllowed).toBe(true);
  });

  it('le score ne remplace pas les règles bloquantes', () => {
    const r = evaluate(DMB, snap({ ...COMPLIANT_INCIDENT, callbackNumber: '' }), { action: 'escalate' });
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.escalationAllowed).toBe(false);
  });

  it('les règles conditionnées à une action ne s\'appliquent pas à la sauvegarde', () => {
    const r = evaluate(DMB, snap({}), { action: 'save' });
    expect(r.blockers).toHaveLength(0);
    expect(r.escalationAllowed).toBe(true);
  });

  it('le groupe d\'affectation n\'est exigé que pour un transfert', () => {
    const t = snap({ ...COMPLIANT_INCIDENT, assignmentGroup: '' });
    expect(evaluate(DMB, t, { action: 'escalate' }).escalationAllowed).toBe(true);
    const tr = evaluate(DMB, t, { action: 'transfer' });
    expect(tr.blockers.map((b) => b.ruleId)).toEqual(['dmb-assignment-group']);
  });

  it('consigne P1 : accusé de réception requis', () => {
    const t = snap({ ...COMPLIANT_INCIDENT, priority: 'P1 - Critique' });
    expect(evaluate(DMB, t, { action: 'escalate' }).blockers.map((b) => b.ruleId)).toEqual(['dmb-p1-ack']);
    expect(evaluate(DMB, t, { action: 'escalate', acknowledgements: ['g-p1'] }).escalationAllowed).toBe(true);
  });

  it('exception configurée → non applicable', () => {
    const p = withProfile((pp) => {
      const rule = pp.rules.find((r) => r.id === 'dmb-equipment')!;
      rule.exceptions.push({
        id: 'ex1',
        description: "Matériel non requis pour les demandes d'information",
        conditions: { actions: [], ticketTypes: [], categories: ["Demande d'information"], subcategories: [], subjects: [], priorities: [], assignmentGroups: [], fields: [] },
        approvedBy: 'Responsable pilote',
        approvedAt: '2026-12-01',
      });
    });
    const r = evaluate(p, snap({ ...COMPLIANT_INCIDENT, equipment: '', category: "Demande d'information" }), { action: 'escalate' });
    expect(criterionStatus(r, 'equipment').status).toBe('NOT_APPLICABLE');
  });

  it('« Non applicable » pour le matériel : refusé par défaut, accepté si la politique l\'autorise', () => {
    const t = snap({ ...COMPLIANT_INCIDENT, equipment: 'Non applicable' });
    expect(criterionStatus(evaluate(DMB, t, { action: 'escalate' }), 'equipment').status).toBe('NON_COMPLIANT');
    const p = withProfile((pp) => (pp.equipmentPolicy.allowNotApplicable = true));
    expect(criterionStatus(evaluate(p, t, { action: 'escalate' }), 'equipment').status).toBe('NOT_APPLICABLE');
  });

  it('analyse identique aux tâches → non conforme', () => {
    const r = evaluate(DMB, snap({ ...COMPLIANT_INCIDENT, analysis: COMPLIANT_INCIDENT.tasks }), { action: 'escalate' });
    expect(criterionStatus(r, 'analysis').status).toBe('NON_COMPLIANT');
  });

  it('sujet hors référentiel ou incohérent → à confirmer (non certain)', () => {
    const r = evaluate(DMB, snap({ ...COMPLIANT_INCIDENT, subject: 'Impression' }), { action: 'escalate' });
    const s = criterionStatus(r, 'subject');
    expect(s.status).toBe('TO_CONFIRM');
    expect(s.severity).toBe('WARNING');
  });

  it('confirmation d\'un contrôle qualitatif incertain', () => {
    const t = snap({ ...COMPLIANT_INCIDENT, location: 'Lyon' });
    const r = evaluate(DMB, t, { action: 'escalate' });
    expect(criterionStatus(r, 'location').status).toBe('TO_CONFIRM');
    const r2 = evaluate(DMB, t, { action: 'escalate', confirmations: ['dmb-location'] });
    expect(criterionStatus(r2, 'location').status).toBe('COMPLIANT');
  });

  it('un profil vierge n\'embarque aucune règle DMB', () => {
    const blank = createBlankProfile('teract', 'TERACT', 'TERACT');
    expect(blank.rules).toHaveLength(0);
    expect(blank.enforcementMode).toBe('observation');
    expect(evaluate(blank, snap({}), { action: 'escalate' }).escalationAllowed).toBe(true);
  });
});

describe('Règles génériques sans code', () => {
  const base = createBlankProfile('demo', 'DEMO', 'Démo');
  const mk = (check: ClientProfile['rules'][number]['check'], extra: Partial<ClientProfile['rules'][number]> = {}) =>
    ClientProfileSchema.parse({
      ...base,
      subjects: ['Messagerie'],
      rules: [{ id: 'r1', name: 'R1', severity: 'BLOCKER', conditions: {}, check, ...extra }],
    });

  it.each([
    [{ type: 'required', field: 'title' }, { title: '' }, 'NON_COMPLIANT'],
    [{ type: 'minLength', field: 'title', min: 10 }, { title: 'court' }, 'NON_COMPLIANT'],
    [{ type: 'pattern', field: 'equipment', pattern: '^PC-\\d+$', flags: 'i' }, { equipment: 'PC-123' }, 'COMPLIANT'],
    [{ type: 'forbiddenValues', field: 'location', values: ['Inconnue'] }, { location: 'inconnue' }, 'NON_COMPLIANT'],
    [{ type: 'allowedValues', field: 'priority', values: ['P1', 'P2'] }, { priority: 'P3' }, 'NON_COMPLIANT'],
    [{ type: 'referential', field: 'subject', source: 'subjects' }, { subject: 'Messagerie' }, 'COMPLIANT'],
    [{ type: 'referential', field: 'subject', source: 'subjects' }, { subject: 'Autre' }, 'NON_COMPLIANT'],
    [{ type: 'conditionalRequired', field: 'analysis', when: [{ field: 'priority', op: 'equals', value: 'P1' }] }, { priority: 'P2', analysis: '' }, 'NOT_APPLICABLE'],
    [{ type: 'conditionalRequired', field: 'analysis', when: [{ field: 'priority', op: 'equals', value: 'P1' }] }, { priority: 'P1', analysis: '' }, 'NON_COMPLIANT'],
    [{ type: 'pattern', field: 'title', pattern: '(', flags: 'i' }, { title: 'x' }, 'UNVERIFIABLE'],
  ] as const)('%o', (check, values, expected) => {
    const p = mk(check as never);
    const r = evaluate(p, snap(values as Record<string, string>), { action: 'escalate' });
    expect(r.applicable[0].status).toBe(expected);
  });

  it('conditions : type, catégorie, groupe, conditions de champ', () => {
    const p = mk({ type: 'required', field: 'analysis' }, {
      conditions: { actions: ['escalate'], ticketTypes: ['INCIDENT'], categories: ['Réseau'], subcategories: [], subjects: [], priorities: [], assignmentGroups: ['N3'], fields: [{ field: 'title', op: 'contains', value: 'vpn' }] },
    } as never);
    const ok = snap({ ticketType: 'Incident', category: 'réseau', assignmentGroup: 'N3', title: 'Panne VPN', analysis: '' });
    expect(evaluate(p, ok, { action: 'escalate' }).applicable).toHaveLength(1);
    expect(evaluate(p, ok, { action: 'transfer' }).applicable).toHaveLength(0);
    expect(evaluate(p, snap({ ticketType: 'Demande', category: 'Réseau', assignmentGroup: 'N3', title: 'VPN' }), { action: 'escalate' }).applicable).toHaveLength(0);
  });

  it('règle désactivée ignorée', () => {
    const p = mk({ type: 'required', field: 'title' }, { enabled: false } as never);
    expect(evaluate(p, snap({ title: '' }), { action: 'escalate' }).applicable).toHaveLength(0);
  });
});
