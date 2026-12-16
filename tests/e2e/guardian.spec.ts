import { test, expect, openTicket, setBlockingMode, SIM } from './fixtures';

const count = (page: import('@playwright/test').Page, k: string) => page.locator(`[data-count="${k}"]`);

test.describe('ITSM Guardian — extension chargée sur le simulateur', () => {
  test('le panneau détecte les champs et met à jour la conformité en temps réel', async ({ page, external }) => {
    await openTicket(page, 'INC-004582');
    const checklist = page.getByTestId('ig-checklist');
    await expect(checklist.locator('li[data-criterion]')).toHaveCount(9);
    await expect(checklist.locator('[data-criterion="location"]')).toHaveAttribute('data-status', 'NON_COMPLIANT');
    await expect(page.getByTestId('ig-escalation-status')).toContainText('3 anomalie(s)');

    await page.locator('#sim-location').fill('Agence de Lyon, bâtiment B, bureau 204');
    await expect(checklist.locator('[data-criterion="location"]')).toHaveAttribute('data-status', 'COMPLIANT');
    await expect(page.getByTestId('ig-escalation-status')).toContainText('2 anomalie(s)');
    expect(external).toEqual([]);
  });

  test('scénario 1 (mode blocage) : escalade bloquée, sauvegarde possible, puis autorisée après correction', async ({ page, context, extensionId, external }) => {
    await setBlockingMode(context, extensionId);
    await openTicket(page, 'INC-004582');

    await page.locator('#sim-btn-save').click();
    await expect(count(page, 'save')).toHaveText('1');

    await page.locator('#sim-btn-escalate').click();
    await expect(page.getByTestId('ig-modal-title')).toHaveText('Escalade refusée');
    const missing = page.getByTestId('ig-modal-missing');
    for (const label of ['Localisation', 'Numéro de rappel', "Analyse de l'incident"]) await expect(missing).toContainText(label);
    await expect(count(page, 'escalate')).toHaveText('0');

    await page.getByRole('button', { name: 'Revenir au ticket' }).first().click();
    await page.locator('#sim-location').fill('Agence de Lyon, bâtiment B, bureau 204');
    await page.locator('#sim-callback').fill('04 72 18 45 90');
    await page.locator('#sim-analysis').fill("Le redémarrage n'a pas permis de rétablir la connexion. Le webmail fonctionne : le profil Outlook local semble corrompu, recréation à investiguer.");
    await expect(page.getByTestId('ig-escalation-status')).toContainText('Escalade autorisée');

    await page.locator('#sim-btn-escalate').dblclick();
    await expect(count(page, 'escalate')).toHaveText('1');
    await page.waitForTimeout(500);
    await expect(count(page, 'escalate')).toHaveText('1'); // pas de double soumission
    expect(external).toEqual([]);
  });

  test('relance du contrôle depuis la fenêtre de refus', async ({ page, context, extensionId }) => {
    await setBlockingMode(context, extensionId);
    await openTicket(page, 'INC-004582');
    await page.locator('#sim-btn-escalate').click();
    await expect(page.getByTestId('ig-modal-title')).toHaveText('Escalade refusée');
    // Correction effectuée pendant que la fenêtre est ouverte (accessible via le formulaire en arrière-plan).
    await page.evaluate(() => {
      const set = (id: string, v: string) => {
        const el = document.getElementById(id) as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
        setter.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      set('sim-location', 'Agence de Lyon, bureau 204');
      set('sim-callback', '04 72 18 45 90');
      set('sim-analysis', "Le redémarrage n'a pas permis de rétablir l'accès. Cause probable : profil Outlook corrompu.");
    });
    await expect(page.getByTestId('ig-modal-title')).toHaveText('Contrôles satisfaits');
    await page.getByTestId('ig-modal-retry').click();
    await expect(count(page, 'escalate')).toHaveText('1');
  });

  test('scénario 2 : demande mal classifiée, correction du type validée par le technicien', async ({ page }) => {
    await openTicket(page, 'INC-004583');
    await expect(page.getByTestId('ig-recommended-type')).toHaveText('Demande');
    await expect(page.getByTestId('ig-selected-type')).toHaveText('Incident');
    await page.getByRole('tab', { name: /Assistant/ }).click();
    await expect(page.getByRole('alert')).toContainText('ce ticket semble correspondre à une demande');
    await page.getByRole('button', { name: /Corriger en Demande/ }).click();
    await expect(page.locator('#sim-type')).toHaveValue('Demande');
    await expect(page.getByTestId('ig-selected-type')).toHaveText('Demande');
  });

  test('scénario 3 : incident VPN, questions de qualification pertinentes', async ({ page }) => {
    await openTicket(page, 'INC-004584');
    await expect(page.getByTestId('ig-recommended-type')).toHaveText('Incident');
    await page.getByRole('tab', { name: /Assistant/ }).click();
    const a = page.getByTestId('ig-assistant');
    await expect(a).toContainText('Quel est le message d\'erreur ?');
    await expect(a).toContainText('Quel est le poste concerné ?');
    await expect(a).not.toContainText('Depuis quand le problème est-il présent ?'); // déjà renseigné (« depuis ce matin »)
    await page.locator('#sim-equipment').fill('PC-TLT-00321');
    await expect(a).not.toContainText('Quel est le poste concerné ?');
  });

  test('scénario 4 : ticket conforme, escalade autorisée en mode blocage', async ({ page, context, extensionId }) => {
    await setBlockingMode(context, extensionId);
    await openTicket(page, 'INC-004585');
    await expect(page.getByTestId('ig-escalation-status')).toContainText('Escalade autorisée');
    await expect(page.getByTestId('ig-coverage')).toHaveText('100%');
    await page.locator('#sim-btn-escalate').click();
    await expect(count(page, 'escalate')).toHaveText('1');
  });

  test('scénario 5 : contournement détecté', async ({ page }) => {
    await openTicket(page, 'INC-004586');
    const checklist = page.getByTestId('ig-checklist');
    for (const k of ['title', 'location', 'callbackNumber', 'equipment', 'context', 'description', 'tasks', 'analysis']) {
      await expect(checklist.locator(`[data-criterion="${k}"]`)).not.toHaveAttribute('data-status', 'COMPLIANT');
    }
  });

  test('scénario 6 : classification indéterminée avec question', async ({ page }) => {
    await openTicket(page, 'INC-004587');
    await expect(page.getByTestId('ig-recommended-type')).toHaveText('Indéterminé');
    await page.getByRole('tab', { name: /Assistant/ }).click();
    await expect(page.getByTestId('ig-assistant')).toContainText('Le logiciel était-il déjà installé et fonctionnel');
  });

  test('scénario 7 : champ non détecté → non vérifiable et bloquant', async ({ page }) => {
    await openTicket(page, 'INC-004588');
    await expect(page.getByTestId('ig-checklist').locator('[data-criterion="location"]')).toHaveAttribute('data-status', 'UNVERIFIABLE');
    await expect(page.getByTestId('ig-coverage')).not.toHaveText('100%');
    await expect(page.getByTestId('ig-escalation-status')).not.toContainText('autorisée');
  });

  test('changement de ticket sans rechargement', async ({ page }) => {
    await openTicket(page, 'INC-004585');
    await page.locator('[data-ticket="INC-004582"]').click();
    await expect(page.getByTestId('ig-ticket')).toHaveText('INC-004582');
    await expect(page.getByTestId('ig-escalation-status')).toContainText('3 anomalie(s)');
  });

  test('mode observation : aucune escalade bloquée', async ({ page }) => {
    await openTicket(page, 'INC-004582');
    await page.locator('#sim-btn-escalate').click();
    await expect(count(page, 'escalate')).toHaveText('1');
    await expect(page.getByTestId('ig-toast').first()).toContainText('aurait été bloquée');
  });

  test('assistant rédactionnel : prévisualisation puis insertion validée, restauration', async ({ page }) => {
    await openTicket(page, 'INC-004584');
    await page.locator('#sim-tasks').fill('reboot du pc; verif connexion internet');
    await page.getByRole('tab', { name: /Rédaction/ }).click();
    await page.locator('itsm-guardian-root select').first().selectOption('tasks');
    await page.getByRole('button', { name: 'Mettre en liste' }).click();
    await expect(page.getByTestId('ig-writing-preview')).toBeVisible();
    await expect(page.locator('#sim-tasks')).toHaveValue('reboot du pc; verif connexion internet'); // rien n'est inséré sans validation
    await page.getByRole('button', { name: 'Insérer' }).click();
    await expect(page.locator('#sim-tasks')).toHaveValue('- Redémarrage du poste\n- Vérification connexion internet');
    await page.getByRole('button', { name: "Restaurer l'original" }).click();
    await expect(page.locator('#sim-tasks')).toHaveValue('reboot du pc; verif connexion internet');
  });

  test('statistiques locales et dashboard', async ({ page, context, extensionId }) => {
    await openTicket(page, 'INC-004582');
    await page.locator('#sim-btn-escalate').click();
    await expect(count(page, 'escalate')).toHaveText('1');
    const admin = await context.newPage();
    await admin.goto(`chrome-extension://${extensionId}/admin.html#dashboard`);
    await expect(admin.getByTestId('kpis')).toContainText("Tentatives d'escalade1");
    await admin.getByTestId('seed-demo').click();
    await expect(admin.getByText('données fictives de démonstration')).toBeVisible();
  });

  test('inactif hors des URL autorisées', async ({ page, context, extensionId }) => {
    // Désactive le client puis vérifie l'absence de panneau.
    const admin = await context.newPage();
    await admin.goto(`chrome-extension://${extensionId}/admin.html#clients`);
    await admin.getByRole('switch', { name: 'Client activé' }).click();
    await admin.getByTestId('admin-save-client').click();
    await expect(admin.getByRole('status')).toContainText('enregistré');
    await page.goto(SIM);
    await page.waitForTimeout(1500);
    await expect(page.locator('itsm-guardian-root')).toHaveCount(0);
  });
});
