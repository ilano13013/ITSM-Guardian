import { describe, expect, it } from 'vitest';
import { assessText } from '@/core/text/quality';
import { assessPhone } from '@/core/text/phone';

const POLICY = { allowFrench: true, allowInternational: true, allowInternalExtensions: false, internalExtensionPattern: '^\\d{4,5}$' };

describe('Qualité des textes', () => {
  it.each(['', '   ', '\n\t '])('vide : %j', (v) => expect(assessText(v).level).toBe('empty'));
  it.each(['...', '…', '-', '???', '///'])('ponctuation seule : %s', (v) => expect(assessText(v).level).toBe('insufficient'));
  it.each(['aaaaaa', 'xxxxxxxx', 'zzzz zzzz'])('caractères répétés : %s', (v) => expect(assessText(v).level).toBe('insufficient'));
  it.each(['RAS', 'n/a', 'test', 'idem', 'voir ci-dessus', 'à compléter', 'Fait.'])('contournement : %s', (v) =>
    expect(assessText(v).level).toBe('insufficient'),
  );
  it.each(['Ça ne marche pas.', 'Problème PC', 'Bug logiciel', 'Merci de traiter', 'Problème informatique'])('générique : %s', (v) =>
    expect(assessText(v).level).toBe('insufficient'),
  );
  it.each(['qsdfqsdf', 'jkjkjkjk', 'azertyuiop'])('saisie aléatoire : %s', (v) => expect(assessText(v).level).toBe('insufficient'));
  it('trop court → suspect', () => expect(assessText('Outlook HS lol', { minLength: 30 }).level).toBe('suspicious'));
  it('texte correct → ok', () =>
    expect(assessText('L\'utilisateur ne parvient plus à ouvrir Outlook depuis ce matin.', { minLength: 20, minWords: 5 }).level).toBe('ok'),
  );
  it('valeur explicitement autorisée → ok', () => expect(assessText('N/A', { allowValues: ['N/A'] }).level).toBe('ok'));
});

describe('Numéro de rappel', () => {
  it.each(['06 71 23 45 89', '04.72.18.45.90', '+33 6 71 23 45 89', '0033 4 72 18 45 90', '+32 2 555 12 34', '+44 20 7946 0958'])('valide : %s', (v) =>
    expect(assessPhone(v, POLICY).status).toBe('valid'),
  );
  it.each(['0000000000', '06 00 00 00 00', '0123456789', '06 12 34 56 78', '1111111111'])('fictif ou suspect : %s', (v) =>
    expect(['suspicious', 'invalid']).toContain(assessPhone(v, POLICY).status),
  );
  it.each(['abc', 'voir fiche', '12', '06 12 34', '+33 12'])('invalide : %s', (v) => expect(assessPhone(v, POLICY).status).toBe('invalid'));
  it('vide', () => expect(assessPhone('  ', POLICY).status).toBe('empty'));
  it('poste interne : suspect par défaut, valide si autorisé', () => {
    expect(assessPhone('4521', POLICY).status).toBe('suspicious');
    expect(assessPhone('4521', { ...POLICY, allowInternalExtensions: true }).status).toBe('valid');
  });
  it('international refusé si la politique l\'interdit', () => {
    expect(assessPhone('+32 2 555 12 34', { ...POLICY, allowInternational: false }).status).toBe('invalid');
  });
});
