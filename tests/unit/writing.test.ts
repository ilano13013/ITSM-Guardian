import { describe, expect, it } from 'vitest';
import { formatTasks, rewriteProfessional, structureAnalysis, suggestTitle } from '@/core/writing/assistant';

describe('Assistant rédactionnel', () => {
  it("reformule l'exemple de saisie technicien", () => {
    const r = rewriteProfessional('user arrive plus a ouvrir outlook depuis ce matin reboot fait mais marche pas');
    expect(r.suggestion).toBe(
      "L'utilisateur indique ne plus parvenir à ouvrir Outlook depuis ce matin. Un redémarrage du poste a été effectué, mais le dysfonctionnement persiste.",
    );
    expect(r.changed).toBe(true);
    expect(r.changes.length).toBeGreaterThan(0);
  });

  it("n'ajoute aucune information (pas de nouveau produit, pas de nouveaux chiffres)", () => {
    const r = rewriteProfessional('pb imprimante 2e etage depuis hier');
    expect(r.suggestion).toBe('Problème imprimante 2e étage depuis hier.');
    expect(r.suggestion).not.toMatch(/Outlook|VPN|\d{3,}/);
  });

  it('supprime les répétitions', () => {
    const r = rewriteProfessional('Le poste est lent lent. Le poste est lent lent.');
    expect(r.suggestion).toBe('Le poste est lent.');
  });

  it('ne modifie pas un texte déjà correct', () => {
    const t = "L'utilisateur ne parvient plus à ouvrir Outlook depuis ce matin.";
    expect(rewriteProfessional(t).changed).toBe(false);
  });

  it("conserve « il a » et « il y a »", () => {
    expect(rewriteProfessional('il y a un souci, il a ouvert le fichier').suggestion).toBe('Il y a un souci, il a ouvert le fichier.');
  });

  it('met en forme les tâches en liste sans en ajouter', () => {
    const r = formatTasks('reboot du pc; verif connexion reseau; test webmail');
    expect(r.suggestion.split('\n')).toHaveLength(3);
    expect(r.suggestion).toContain('- Vérification connexion réseau');
  });

  it("structure l'analyse à partir des phrases existantes", () => {
    const r = structureAnalysis("Le redémarrage n'a pas permis de rétablir l'accès. Le profil semble corrompu. Reste à recréer le profil.");
    expect(r.suggestion).toContain('Résultats des manipulations :');
    expect(r.suggestion).toContain('Hypothèses et causes :');
    expect(r.suggestion).toContain('Éléments restant à investiguer :');
    expect(r.suggestion).not.toContain('[à compléter]');
  });

  it('propose un titre à partir de la description', () => {
    expect(suggestTitle("L'utilisateur ne parvient plus à ouvrir Outlook depuis ce matin.")).toBe("Outlook — Impossible d'ouvrir");
    expect(suggestTitle("L'utilisateur ne parvient plus à se connecter au VPN depuis ce matin.")).toBe('VPN — Impossible de se connecter');
    expect(suggestTitle('trop court')).toBeNull();
  });
});
