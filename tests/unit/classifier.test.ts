import { describe, expect, it } from 'vitest';
import { classifyTicket } from '@/core/classification/classifier';

describe('Classification Incident / Demande', () => {
  it('exemple A : accès à une application jamais utilisée → Demande', () => {
    const r = classifyTicket({ description: 'L\'utilisateur souhaite accéder à une application qu\'il n\'a jamais utilisée.' });
    expect(r.recommended).toBe('DEMANDE');
    expect(r.justification.length).toBeGreaterThan(0);
  });

  it('exemple B : ne parvient plus à accéder à une application quotidienne → Incident', () => {
    const r = classifyTicket({ description: 'L\'utilisateur ne parvient plus à accéder à une application utilisée quotidiennement.' });
    expect(r.recommended).toBe('INCIDENT');
  });

  it('exemple C : installer un logiciel car il ne fonctionne plus → Indéterminé + question', () => {
    const r = classifyTicket({ description: 'L\'utilisateur souhaite installer un logiciel car celui-ci ne fonctionne plus.' });
    expect(r.recommended).toBe('INDETERMINE');
    expect(r.questions).toContain('Le logiciel était-il déjà installé et fonctionnel sur le poste ?');
  });

  it('scénario Visio → Demande', () => {
    const r = classifyTicket({ description: 'L\'utilisateur souhaite installer Microsoft Visio sur son ordinateur professionnel.' });
    expect(r.recommended).toBe('DEMANDE');
    expect(r.confidence).toBeGreaterThanOrEqual(55);
  });

  it('scénario VPN → Incident', () => {
    const r = classifyTicket({ description: 'L\'utilisateur ne parvient plus à se connecter au VPN depuis ce matin. Le service fonctionnait normalement hier.' });
    expect(r.recommended).toBe('INCIDENT');
    expect(r.confidence).toBeGreaterThan(60);
  });

  it('description absente → Indéterminé avec information manquante', () => {
    const r = classifyTicket({ description: '' });
    expect(r.recommended).toBe('INDETERMINE');
    expect(r.missingInfo.length).toBeGreaterThan(0);
  });

  it('description ambiguë → Indéterminé', () => {
    const r = classifyTicket({ description: 'Appel de l\'utilisateur concernant Excel et son fichier de suivi.' });
    expect(r.recommended).toBe('INDETERMINE');
    expect(r.questions.length).toBeGreaterThan(0);
  });

  it.each([
    ['Outlook ne fonctionne plus depuis ce matin', 'INCIDENT'],
    ['Le poste ne démarre plus, écran noir', 'INCIDENT'],
    ['L\'imprimante du 2e étage est en panne', 'INCIDENT'],
    ['L\'application métier affiche un message d\'erreur à l\'ouverture', 'INCIDENT'],
    ['La connexion réseau est interrompue sur tout le plateau', 'INCIDENT'],
    ['Création d\'un compte utilisateur pour un nouvel arrivant le 5 janvier', 'DEMANDE'],
    ['Demande d\'ajout au groupe Active Directory GG_Compta', 'DEMANDE'],
    ['L\'utilisateur a besoin d\'un nouvel écran', 'DEMANDE'],
    ['Attribution d\'une licence Power BI supplémentaire', 'DEMANDE'],
    ['Demande d\'information sur la procédure de télétravail', 'DEMANDE'],
  ])('%s → %s', (description, expected) => {
    expect(classifyTicket({ description }).recommended).toBe(expected);
  });

  it('présente un score heuristique borné et des signaux', () => {
    const r = classifyTicket({ description: 'Outlook plante avec un message d\'erreur depuis hier, il fonctionnait avant.' });
    expect(r.confidence).toBeGreaterThan(0);
    expect(r.confidence).toBeLessThanOrEqual(95);
    expect(r.signals.every((s) => s.type === 'INCIDENT')).toBe(true);
  });

  it('prend en compte la catégorie qualifiée du référentiel', () => {
    const r = classifyTicket(
      { description: 'Microsoft Project pour le poste de l\'utilisateur, merci.' , category: 'Demande de logiciel' },
      { categories: [{ name: 'Demande de logiciel', subcategories: [], expectedType: 'DEMANDE' }] },
    );
    expect(r.scores.request).toBeGreaterThan(0);
  });
});
