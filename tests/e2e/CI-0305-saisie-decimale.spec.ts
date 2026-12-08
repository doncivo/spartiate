import { expect, test, type Page } from '@playwright/test';
import { openToday } from './helpers/today';

/**
 * CI-0305 (PRD § 23.1 e, C-095) : saisie décimale à la française de l'ajout rapide de Nutrition, jouée aussi dans WebKit (moteur de la
 * WebView iOS, projet `iphone-webkit`) en plus de `pc` et `iphone`. Le champ est un texte `inputmode="decimal"` (clavier numérique à
 * virgule sur l'iPhone) ; « 12,5 » est enregistré 12,5 g et affiché « 12,5 », jamais « inconnu ». Données synthétiques, base neuve.
 */
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true });

test('ajout rapide : « 12,5 » g de protéines est gardé et affiché avec la virgule', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-09T11:00:00Z'));
  await openToday(page);
  await nav(page, 'Nutrition').click();
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await page.getByRole('menuitem', { name: 'Ajout rapide' }).click();

  const protein = page.getByLabel('Protéines (g)');
  await expect(protein).toHaveAttribute('inputmode', 'decimal');
  await expect(protein).toHaveAttribute('type', 'text');
  await page.getByLabel('Calories (kcal)').fill('300');
  await protein.fill('12,5');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();

  const macros = page.locator('.ct-nutrition__macroline').first();
  await expect(macros).toBeVisible();
  await expect(macros).toContainText('12,5');
});
