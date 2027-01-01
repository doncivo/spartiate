import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { chooseAdd } from './testing/chooseAdd';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tNutrition } from '../../i18n/nutritionText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { NutritionScreen } from './NutritionScreen';

/** AUDIT-0.34, UI-6 : changer d'onglet ou de section avec une assiette ou une recette en cours demande d'abord. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005b6' as DeviceId;
let db: TestDb;

function open(screenId: 'journal' | 'recipes' = 'recipes') {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: screenId } as Route));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
}
const region = () => screen.findByRole('region', { name: 'Nutrition' });

// NUTRI-0322 : Mes recettes est une ligne › du Plan, chargée à la demande (import dynamique) : les modules sont lus une fois avant les cas.
beforeAll(async () => {
  await import('./NutritionScreen');
  await import('./recipes/RecipesView');
  await (await import('./catalogue/ciqualCatalogue')).loadCiqual();
});

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

async function seedFoods(): Promise<void> {
  const foods = await db.data.repos.foods();
  await foods.create({ source: 'custom', barcode: null, name: 'Riz test', brand: null, per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbG: 28, fiberG: 0.4 }, fetchedAt: null });
  await foods.create({ source: 'custom', barcode: null, name: 'Sauce test', brand: null, per100g: { kcal: 100, proteinG: 1, fatG: 8, carbG: 6, fiberG: null }, fetchedAt: null });
}

/** Demande de quitter l'écran (barre d'onglets, Ctrl+1 à 5, ou section) : question, « Continuer » garde tout, « Quitter » change d'écran. */
async function expectGuard(leave: () => void, left: () => boolean, kept: () => void): Promise<void> {
  act(leave);
  const dialog = await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
  expect(left()).toBe(false);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(left()).toBe(false);
  kept();
  act(leave);
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
  expect(left()).toBe(true);
  expect(screen.queryByRole('alertdialog')).toBeNull();
}
const nav = () => useNavigationStore.getState();

describe('AUDIT-0.34 UI-6 : Nutrition, travail en cours', () => {
  it('assiette non vide : autre section et autre onglet demandent ; l’assiette est gardée', async () => {
    await seedFoods();
    open('journal');
    await region();
    await chooseAdd('Rechercher un aliment');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'riz test' } });
    fireEvent.click(await screen.findByRole('button', { name: /Riz test/ }));
    fireEvent.change(await screen.findByRole('textbox', { name: tNutrition('quantityLabel') }), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));
    await screen.findByRole('region', { name: tNutrition('plateTitle') });
    // Journal déjà affiché (route sans écran, ou nommé) : aucune question.
    for (const route of [{ tab: 'nutrition' }, { tab: 'nutrition', screen: 'journal' }] as const) act(() => nav().navigate(route));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'strategy' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer la saisie' }));
    await expectGuard(
      () => nav().goToTab('today'),
      () => nav().route.tab === 'today',
      () => expect(within(screen.getByRole('region', { name: tNutrition('plateTitle') })).getByText('Riz test')).toBeInTheDocument(),
    );
  });

  it('« Annuler » d’une recette (Q-205 B) : question seulement si quelque chose a changé', async () => {
    open('recipes');
    const r = await region();
    const cancel = () => fireEvent.click(within(r).getByRole('button', { name: 'Annuler' }));
    fireEvent.click(await within(r).findByRole('button', { name: 'Nouvelle recette' }));
    await within(r).findByLabelText('Nom de la recette');
    cancel();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(await within(r).findByRole('button', { name: 'Nouvelle recette' }));
    fireEvent.change(await within(r).findByLabelText('Nom de la recette'), { target: { value: 'Bol' } });
    cancel();
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' })).getByRole('button', { name: 'Continuer la saisie' }));
    expect(within(r).getByLabelText('Nom de la recette')).toHaveValue('Bol');
    cancel();
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
    expect(await within(r).findByRole('button', { name: 'Nouvelle recette' })).toBeInTheDocument();
    expect(within(r).queryByLabelText('Nom de la recette')).toBeNull();
  });

  it('recette en cours : demande, y compris pendant le choix d’un ingrédient ; formulaire intact : rien', async () => {
    open('recipes');
    const r = await region();
    fireEvent.click(await within(r).findByRole('button', { name: 'Nouvelle recette' }));
    act(() => nav().goToTab('today'));
    expect(nav().route.tab).toBe('today');
    act(() => nav().goToTab('nutrition'));
    fireEvent.click(await within(r).findByRole('button', { name: 'Nouvelle recette' }));
    fireEvent.change(await within(r).findByLabelText('Nom de la recette'), { target: { value: 'Bol' } });
    fireEvent.click(within(r).getByRole('button', { name: 'Ajouter un ingrédient' }));
    await screen.findByRole('searchbox', { name: 'Chercher un ingrédient' });
    await expectGuard(
      () => nav().goToTab('today'),
      () => nav().route.tab === 'today',
      () => expect(screen.getByRole('searchbox', { name: 'Chercher un ingrédient' })).toBeInTheDocument(),
    );
  });
});
