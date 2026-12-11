import { expect, test, type Page } from '@playwright/test';
import { openPlusEntry } from './helpers/settings';
import { openToday } from './helpers/today';

/**
 * BL-136 (SHELL-0311) : les autres sous-écrans de Plus / Réglages (Corps, Export et import, Journaux) ne débordent pas
 * horizontalement, ni sur le PC au zoom Windows de 150 % (sous 1 024 px CSS), ni sur l'iPhone, avec le vrai agent utilisateur iPhone
 * (la détection du système lit l'agent : sans lui, le projet `iphone` testait la disposition « autre », pas celle de l'iPhone).
 * Jamais lancé en local (consigne d'Ali) : la CI (projets `pc` et `iphone`) tranche. Les agents utilisateurs sont posés par spec, comme
 * `I-06.spec.ts` : poser l'agent iPhone sur tout le projet `iphone` changerait le système détecté pour toutes les specs existantes.
 */
const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PC_SIZES = [
  { name: '1 280 × 720 à 150 %', width: 837, height: 393 },
  { name: '1 366 × 768 à 150 %', width: 895, height: 425 },
] as const;
/** Sous-écrans de Plus ouverts par la palette Ctrl+K (PC) ; Synchronisation et Apparence sont déjà couverts par BL-119. `title` : titre de niveau 1 propre à l'écran (chargé à la demande), attendu avant toute mesure. */
const PALETTE_SCREENS = [
  { command: 'Plus : corps', title: 'Profil et poids' },
  { command: 'Plus : export et import', title: 'Export et import' },
  { command: 'Plus : journaux', title: 'Journaux' },
] as const;
/** Sous-écrans de Plus ouverts par leur ligne de la liste (iPhone), avec leur titre. */
// PLUS-0324 : Export et import s'ouvre depuis Données ; Journaux depuis À propos (openPlusEntry suit le chemin, comme I-04 et lot-f-qa).
const PLUS_ROWS: readonly { readonly row: RegExp; readonly then?: string; readonly via?: boolean; readonly title: string }[] = [
  { row: /^Profil et poids/, title: 'Profil et poids' },
  { row: /^Export et import/, via: true, title: 'Export et import' },
  { row: /^À propos/, then: 'Ouvrir l’écran des journaux', title: 'Journaux' },
];

/** Mesure le débordement ; échoue (NaN) si la zone centrale est absente, jamais une mesure à vide. */
async function overflow(page: Page): Promise<{ doc: number; main: number }> {
  await expect(page.locator('.ct-app-shell__main')).toHaveCount(1);
  return page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    const main = document.querySelector<HTMLElement>('.ct-app-shell__main');
    return { doc: root.scrollWidth - root.clientWidth, main: main ? main.scrollWidth - main.clientWidth : Number.NaN };
  });
}

test.describe('PC à 150 % : autres sous-écrans de Réglages', () => {
  test.use({ userAgent: WINDOWS_UA });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'disposition du PC Windows');
    await page.clock.setFixedTime(new Date('2026-11-18T11:00:00Z'));
  });

  for (const size of PC_SIZES) {
    test(`${size.name} : Corps, Export et import, Journaux sans débordement horizontal`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openToday(page);
      for (const { command, title } of PALETTE_SCREENS) {
        await page.keyboard.press('Control+k');
        await page.getByRole('combobox', { name: 'Chercher une commande' }).fill(command.replace('Plus : ', ''));
        await page.getByRole('option', { name: command }).click();
        await expect(page.getByRole('dialog', { name: 'Palette de commandes' })).toHaveCount(0);
        await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toContainText('Plus');
        await expect(page.locator('.ct-app-shell')).toHaveAttribute('data-layout', 'pc');
        // Écran chargé à la demande : son titre est le signal à attendre avant de mesurer.
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        const name = command;
        const o = await overflow(page);
        expect(o.doc, `${name} : document plus large que la fenêtre`).toBeLessThanOrEqual(0);
        expect(o.main, `${name} : zone centrale plus large que sa place`).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe('iPhone, agent utilisateur iPhone : sous-écrans de Plus', () => {
  test.use({ userAgent: IPHONE_UA });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'iphone', 'iPhone seulement');
    await page.clock.setFixedTime(new Date('2026-11-18T11:00:00Z'));
  });

  test('le navigateur annonce bien un iPhone', async ({ page }) => {
    await openToday(page);
    expect(await page.evaluate(() => navigator.userAgent)).toContain('iPhone');
  });

  for (const { row, then, via, title } of PLUS_ROWS) {
    test(`${title} : s'ouvre depuis Plus, sans débordement horizontal`, async ({ page }) => {
      await openToday(page);
      await page.getByRole('navigation').getByText('Plus', { exact: true }).click();
      // « À propos et diagnostic » n'est pas une ligne à ouvrir sur l'iPhone (contenu déjà dans Plus) : openPlusEntry échoue si une ligne du chemin manque.
      if (then || via) await openPlusEntry(page, row);
      else await page.getByRole('button', { name: row }).first().click();
      if (then) await page.getByRole('button', { name: then }).click();
      // Écran chargé à la demande : son titre est le signal à attendre avant de mesurer.
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      const o = await overflow(page);
      expect(o.doc, 'document plus large que la fenêtre de l’iPhone').toBeLessThanOrEqual(0);
      expect(o.main, 'zone centrale plus large que sa place').toBeLessThanOrEqual(1);
    });
  }
});
