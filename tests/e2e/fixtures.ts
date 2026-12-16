import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EXT = resolve(process.cwd(), 'dist/extension');
export const SIM = 'http://127.0.0.1:5175/';

/** Contexte Chromium avec l'extension compilée chargée (non empaquetée). */
export const test = base.extend<{ context: BrowserContext; extensionId: string; page: Page; external: string[] }>({
  context: async ({}, use) => {
    const dir = mkdtempSync(resolve(tmpdir(), 'igpw-'));
    const context = await chromium.launchPersistentContext(dir, {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker');
    await use(new URL(sw.url()).host);
  },
  external: async ({ context }, use) => {
    // Toute requête hors hôtes locaux / extension est enregistrée (doit rester vide).
    const external: string[] = [];
    context.on('request', (r) => {
      const u = r.url();
      if (!/^(chrome-extension:|data:|blob:|about:|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/)/.test(u)) external.push(u);
    });
    await use(external);
  },
  page: async ({ context, extensionId }, use) => {
    void extensionId; // garantit l'initialisation du service worker
    const page = await context.newPage();
    await use(page);
  },
});

export const expect = test.expect;

export async function openTicket(page: Page, number: string) {
  await page.goto(`${SIM}#/ticket/${number}`);
  await page.locator('itsm-guardian-root').waitFor({ state: 'attached' });
  await expect(page.locator('[data-testid="ig-ticket"]')).toHaveText(number, { timeout: 10_000 });
}

/** Passe le profil DMB en mode blocage via la console d'administration. */
export async function setBlockingMode(context: BrowserContext, extensionId: string, mode: 'blocking' | 'observation' = 'blocking') {
  const admin = await context.newPage();
  admin.on('dialog', (d) => void d.accept());
  await admin.goto(`chrome-extension://${extensionId}/admin.html#clients`);
  await admin.getByTestId('admin-mode').selectOption(mode);
  await admin.getByTestId('admin-save-client').click();
  await expect(admin.getByRole('status')).toContainText('enregistré');
  await admin.close();
}
