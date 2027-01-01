import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { addDays } from '../../../domain/localDate';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { formatDayLong, tNutrition } from '../../../i18n/nutritionText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { NutritionScreen } from '../NutritionScreen';
import { chooseAdd } from '../testing/chooseAdd';

/** D-1422 (Q-235 B) : l'assiette en cours se garde en mémoire, sans question, et se retrouve au retour. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005b7' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
const YESTERDAY = '2026-11-08' as LocalDate;
let db: TestDb;
let container: AppContainer;
const nav = () => useNavigationStore.getState();

beforeAll(async () => {
  await import('../NutritionScreen');
  await (await import('../catalogue/ciqualCatalogue')).loadCiqual();
});
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  await (await db.data.repos.foods()).create({ source: 'custom', barcode: null, name: 'Riz test', brand: null, per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbG: 28, fiberG: 0.4 }, fetchedAt: null });
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.close();
});

/** Coquille réduite : l'onglet Nutrition est démonté dès qu'un autre est affiché, comme dans l'app. */
function Shell() {
  return useNavigationStore((s) => s.route.tab) === 'nutrition' ? <NutritionScreen /> : null;
}
const show = (c = container) =>
  render(
    <AppContainerProvider container={c}>
      <Shell />
    </AppContainerProvider>,
  );
const plate = () => screen.findByRole('region', { name: tNutrition('plateTitle') });
const noPlate = () => expect(screen.queryByRole('region', { name: tNutrition('plateTitle') })).toBeNull();
const logged = async () => (await (await db.data.repos.mealEntries()).listBetween('2000-01-01' as LocalDate, '2100-01-01' as LocalDate)).map((e) => [e.date, e.foodName, e.grams]);
async function compose(): Promise<void> {
  await chooseAdd('Rechercher un aliment');
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'riz test' } });
  fireEvent.click(await screen.findByRole('button', { name: /Riz test/ }));
  fireEvent.change(await screen.findByRole('textbox', { name: tNutrition('quantityLabel') }), { target: { value: '150' } });
  fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));
  await plate();
}
const away = (): void => {
  act(() => nav().goToTab('today'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(nav().route.tab).toBe('today');
};
const back = async (): Promise<void> => {
  act(() => nav().goToTab('nutrition'));
  await screen.findByTestId('journal');
};
const open = async (): Promise<void> => {
  act(() => nav().navigate({ tab: 'nutrition' }));
  show();
  await screen.findByTestId('journal');
};

describe('D-1422 : assiette en cours gardée', () => {
  it('autre onglet, puis autre section : aucune question, l’assiette est là au retour ; rien n’est écrit', async () => {
    await open();
    await compose();
    away();
    await back();
    expect(within(await plate()).getByText('Riz test')).toBeInTheDocument();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'strategy' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'journal' }));
    expect(within(await plate()).getByText('Riz test')).toBeInTheDocument();
    expect(await logged()).toEqual([]);
    expect(await db.driver.select("SELECT COUNT(*) AS n FROM sync_outbox WHERE table_name = 'meal_entry'")).toEqual([{ n: 0 }]);
  });

  it('ajoutée au journal après un aller-retour : écrite une fois, puis vide, aussi au retour suivant', async () => {
    await open();
    await compose();
    away();
    await back();
    fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateCommit') }));
    await waitFor(async () => expect(await logged()).toEqual([[TODAY, 'Riz test', 150]]));
    await waitFor(noPlate);
    away();
    await back();
    await chooseAdd('Rechercher un aliment');
    await screen.findByRole('searchbox', { name: 'Nom de l’aliment' });
    noPlate();
  });

  it('« Vider » : rien ne revient', async () => {
    await open();
    await compose();
    fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateClear') }));
    noPlate();
    away();
    await back();
    await chooseAdd('Rechercher un aliment');
    await screen.findByRole('searchbox', { name: 'Nom de l’aliment' });
    noPlate();
  });

  it('assiette d’un autre jour : le jour revient avec elle et l’ajout s’y fait ; « + Repas » d’Aujourd’hui ouvre le jour même', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('previousDay') }));
    await screen.findByText(formatDayLong(YESTERDAY));
    await compose();
    away();
    await back();
    await plate();
    expect(screen.getByText(formatDayLong(YESTERDAY))).toBeInTheDocument();
    away();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'journal', search: true }));
    await plate();
    expect(screen.getByText(formatDayLong(TODAY))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
    fireEvent.click(screen.getByRole('button', { name: tNutrition('previousDay') }));
    await screen.findByText(formatDayLong(YESTERDAY));
    await chooseAdd('Rechercher un aliment');
    await plate();
    // La route garde « search » dans l'onglet : revenir n'est pas un nouveau « + Repas », le jour de l'assiette prime.
    away();
    await back();
    expect(screen.getByText(formatDayLong(YESTERDAY))).toBeInTheDocument();
    fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateCommit') }));
    await waitFor(async () => expect(await logged()).toEqual([[YESTERDAY, 'Riz test', 150]]));
  });

  it('minuit passé dans un autre onglet : l’assiette garde son jour (C-097)', async () => {
    await open();
    await compose();
    away();
    db.clock.advance(24 * 3_600_000);
    await back();
    await plate();
    expect(screen.getByText(formatDayLong(TODAY))).toBeInTheDocument();
    expect(screen.queryByText(formatDayLong(addDays(TODAY, 1)))).toBeNull();
  });

  it('recherche fermée avec une assiette : au retour elle reste fermée, l’assiette est dedans', async () => {
    await open();
    await compose();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
    away();
    await back();
    noPlate();
    await chooseAdd('Rechercher un aliment');
    expect(within(await plate()).getByText('Riz test')).toBeInTheDocument();
  });

  it('coquille iPhone remplacée par celle du PC : l’assiette suit ; app relancée (autre conteneur) : elle est perdue', async () => {
    await open();
    await compose();
    cleanup();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    show();
    expect(within(await plate()).getByText('Riz test')).toBeInTheDocument();
    cleanup();
    show(createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data }));
    await chooseAdd('Rechercher un aliment');
    await screen.findByRole('searchbox', { name: 'Nom de l’aliment' });
    noPlate();
  });
});
