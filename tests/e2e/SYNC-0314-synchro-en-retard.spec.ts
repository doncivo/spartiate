import { expect, test, type Page } from '@playwright/test';
import { APP_READY_TIMEOUT_MS } from './helpers/app';
import { closeRoom, failAfter, openSyncDetails, openSyncedPage, syncNow, syncStatusLine, type SyncedPage } from './helpers/sync';

/**
 * SYNC-0314 (constat d'Ali du 30/11, PC 0.31.3) : Plus › Appareils et synchro avec une synchro en retard de plus de 24 h. Sur le PC, le
 * libellé « Appareils et synchro » de la liste s'écrivait une lettre par ligne, « Synchroniser » était vertical et la phrase d'attente
 * prolongée, répétée, débordait de la liste sur le panneau. Le test met l'app dans cet état (synchro réussie, puis iCloud qui ne livre plus :
 * `scan` en `cloud-pending` à chaque appel, horloge avancée de 25 h), mesure la mise en page, et joint une capture (PC 1 440 px, iPhone 440 px).
 * Jamais lancé en local (consigne d'Ali) : la CI (projets `pc` et `iphone`) tranche.
 */

const LONG = /^Synchro incomplète depuis plus de 24 h, en attente d’iCloud/;
const SHORT = 'Synchro incomplète depuis plus de 24 h';

let opened: SyncedPage[] = [];
let room = '';

test.afterEach(async () => {
  await Promise.all(opened.map((p) => p.context.close()));
  opened = [];
  if (room) await closeRoom(room);
  room = '';
});

interface Box {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly lineHeight: number;
}

/** Boîte d'un élément et hauteur de sa ligne de texte (une ligne = hauteur sous 1,6 ligne). */
async function box(page: Page, selector: string): Promise<Box> {
  await expect(page.locator(selector).first()).toBeVisible();
  return page.locator(selector).first().evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4;
    return { width: rect.width, height: rect.height, left: rect.left, right: rect.right, lineHeight };
  });
}

/** Aucun bouton ni titre visible n'est réduit à une colonne de lettres (plus haut que trois lignes et moins large que deux caractères). */
async function lettersPerLine(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('button, h1, h2, h3, .ct-settings__listItem > span, .ct-settings__row > span'))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || (el.textContent ?? '').trim().length < 3) return false;
        const style = getComputedStyle(el);
        const size = Number.parseFloat(style.fontSize);
        const line = Number.parseFloat(style.lineHeight) || size * 1.4;
        return rect.height > line * 3 && rect.width < size * 2;
      })
      .map((el) => (el.textContent ?? '').trim()),
  );
}

/** Synchro réussie à T0, puis iCloud qui ne livre plus : `scan` en `cloud-pending` à chaque appel, horloge avancée de 25 h. */
async function lateSync(synced: SyncedPage): Promise<void> {
  const { page } = synced;
  await openSyncDetails(page);
  await syncNow(page);
  await failAfter(room, synced.device, 'scan', 0, 'cloud-pending', true);
  await page.clock.fastForward('25:00:00');
  const button = page.getByRole('button', { name: 'Synchroniser', exact: true });
  await expect(button).toBeEnabled({ timeout: APP_READY_TIMEOUT_MS });
  await button.click();
  await expect(syncStatusLine(page).first()).toHaveText(LONG, { timeout: APP_READY_TIMEOUT_MS });
}

test('PC : synchro en retard, Plus › Appareils et synchro lisible (libellé, bouton, phrase sans débordement)', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'PC seulement');
  room = `sync0314-pc-${String(testInfo.workerIndex)}-${testInfo.testId}-${String(testInfo.repeatEachIndex)}`;
  const pc = await openSyncedPage(browser, room, 'pc', 'first', 'pc', async (page) => {
    await page.clock.install({ time: new Date('2026-11-20T05:51:00Z') });
  });
  opened.push(pc);
  const page = pc.page;
  await lateSync(pc);

  // Liste de Plus : libellé sur une ligne, valeur courte, tenue dans la liste (jamais sur le panneau).
  const entry = page.getByRole('group', { name: 'Réglages' }).getByRole('button', { name: /^Sources et synchro/ }); // PLUS-0324 : la ligne porte le résumé de la synchro
  await expect(entry.locator('.ct-settings__value')).toHaveText(SHORT);
  const list = await box(page, '.ct-settings__list');
  const label = await box(page, '.ct-settings__rowButton[aria-current="true"] > span:first-child');
  const value = await box(page, '.ct-settings__rowButton[aria-current="true"] > .ct-settings__value');
  expect(label.height).toBeLessThan(label.lineHeight * 1.6);
  expect(label.width).toBeGreaterThan(100);
  expect(value.right).toBeLessThanOrEqual(list.right + 0.5);

  // Carte d'état du panneau : phrase complète, « Synchroniser » horizontal et dans la carte.
  const card = await box(page, '.ct-sync__stateCard');
  const sync = await box(page, '.ct-sync__stateCard .ct-sync__lineActions button');
  expect(sync.width).toBeGreaterThan(sync.height);
  expect(sync.right).toBeLessThanOrEqual(card.right + 0.5);
  expect(sync.left).toBeGreaterThan(list.right);

  // Carte de la barre latérale : forme courte (la phrase complète n'est montrée qu'une fois dans l'écran, plus le bandeau).
  await expect(page.locator('.ct-sidebar-card__state')).toHaveText(SHORT);
  expect(await lettersPerLine(page)).toEqual([]);

  await testInfo.attach('pc-synchro-en-retard', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});

test('iPhone : synchro en retard, Appareils et synchro lisible, ligne de Plus courte', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone', 'iPhone seulement');
  room = `sync0314-iphone-${String(testInfo.workerIndex)}-${testInfo.testId}-${String(testInfo.repeatEachIndex)}`;
  const phone = await openSyncedPage(browser, room, 'iphone', 'first', 'iphone', async (page) => {
    await page.clock.install({ time: new Date('2026-11-20T05:51:00Z') });
  });
  opened.push(phone);
  const page = phone.page;
  await lateSync(phone);

  const card = await box(page, '.ct-sync__stateCard');
  const sync = await box(page, '.ct-sync__stateCard .ct-sync__lineActions button');
  expect(sync.width).toBeGreaterThan(sync.height);
  expect(sync.right).toBeLessThanOrEqual(card.right + 0.5);
  expect(await lettersPerLine(page)).toEqual([]);
  const overflow = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
  await testInfo.attach('iphone-synchro-en-retard', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });

  // Retour à Plus : la ligne « Appareils et synchro » porte la forme courte.
  await page.getByRole('button', { name: 'Retour à Réglages' }).click();
  // Nom accessible exact : la phrase longue commence par la forme courte, `toContainText` passerait avec elle (revue).
  await expect(page.getByRole('button', { name: /^Sources et synchro/ })).toHaveAccessibleName(`Sources et synchro : ${SHORT}`);
  expect(await lettersPerLine(page)).toEqual([]);
  await testInfo.attach('iphone-plus-synchro-en-retard', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});
