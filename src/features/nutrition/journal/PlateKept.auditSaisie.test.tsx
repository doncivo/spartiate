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
  vi.restoreAllMocks();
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
/** Résultat de recherche (pas le « retirer » de l'assiette, qui porte aussi le nom). */
const hit = (name: RegExp): Promise<HTMLElement> =>
  waitFor(() => {
    const found = screen.queryAllByRole('button', { name }).find((b) => b.hasAttribute('data-hit'));
    if (found === undefined) throw new Error('aucun résultat');
    return found;
  });
async function compose(): Promise<void> {
  await chooseAdd('Rechercher un aliment');
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'riz test' } });
  fireEvent.click(await hit(/Riz test/));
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

  /** Le lendemain du jour de composition, l'app restée ouverte. */
  const nextDay = (): void => void db.clock.advance(24 * 3_600_000);
  const TOMORROW = addDays(TODAY, 1);
  const shownDay = (date: LocalDate) => expect(screen.getByText(formatDayLong(date))).toBeInTheDocument();
  const commit = async (): Promise<void> => void fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateCommit') }));
  async function quickAdd(): Promise<void> {
    fireEvent.change(await screen.findByLabelText(tNutrition('kcalLabel')), { target: { value: '450' } });
    fireEvent.click(screen.getByRole('button', { name: tNutrition('add') }));
  }

  it('composée la veille, minuit passé, ouverte par « + Repas » : écrite à son jour', async () => {
    await open();
    await compose();
    away();
    nextDay();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'journal', search: true }));
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([[TODAY, 'Riz test', 150]]));
  });

  it('« Ajout rapide » le lendemain s’écrit au jour même et ne change pas le jour de l’assiette', async () => {
    await open();
    await compose();
    away();
    nextDay();
    act(() => nav().navigate({ tab: 'nutrition', screen: 'journal', quick: true }));
    await quickAdd();
    await waitFor(async () => expect(await logged()).toEqual([[TOMORROW, 'Ajout rapide', null]]));
    await chooseAdd('Rechercher un aliment');
    await commit();
    await waitFor(async () => expect(await logged()).toContainEqual([TODAY, 'Riz test', 150]));
  });

  it('recherche ouverte ou fermée au départ, le lendemain : Journal au jour même, ajouts au jour même, assiette toujours là', async () => {
    for (const closed of [false, true]) {
      if (closed) fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
      else {
        await open();
        await compose();
      }
      away();
      if (!closed) nextDay();
      await back();
      shownDay(TOMORROW);
      noPlate();
      await chooseAdd('Ajout rapide');
      await quickAdd();
      await waitFor(async () => expect((await logged()).filter(([date]) => date === TOMORROW)).toHaveLength(closed ? 2 : 1));
      await chooseAdd('Rechercher un aliment');
      await plate();
    }
    expect((await logged()).every(([date]) => date === TOMORROW)).toBe(true);
  });

  it('assiette composée pour hier : au retour le Journal est au jour même ; revenu à hier, elle s’y écrit', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('previousDay') }));
    await screen.findByText(formatDayLong(YESTERDAY));
    await compose();
    away();
    await back();
    shownDay(TODAY);
    fireEvent.click(screen.getByRole('button', { name: tNutrition('previousDay') }));
    await screen.findByText(formatDayLong(YESTERDAY));
    await chooseAdd('Rechercher un aliment');
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([[YESTERDAY, 'Riz test', 150]]));
  });

  it('un autre aliment ajouté le lendemain rejoint l’assiette sans changer son jour ; vidée, la suivante prend le nouveau jour', async () => {
    await open();
    await compose();
    away();
    nextDay();
    await back();
    await compose();
    fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateClear') }));
    fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
    await compose();
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([[TOMORROW, 'Riz test', 150]]));
  });

  describe('ajout au journal lent', () => {
    /** Écritures retenues jusqu'à `finish`, puis faites ou refusées. */
    function slowWrites() {
      const original = db.data.repos.mealEntries.bind(db.data.repos);
      const waiting: ((ok: boolean) => void)[] = [];
      vi.spyOn(db.data.repos, 'mealEntries').mockImplementation(async () => {
        const repo = await original();
        return {
          ...repo,
          createMany: async (drafts) => {
            if (!(await new Promise<boolean>((resolve) => waiting.push(resolve)))) throw new Error('écriture simulée en échec');
            return repo.createMany(drafts);
          },
        };
      });
      return { count: () => waiting.length, finish: async (ok: boolean) => act(async () => waiting.at(-1)?.(ok)) };
    }
    const button = async () => within(await plate()).getByRole('button', { name: tNutrition('plateCommit') });

    it('parti puis revenu pendant l’écriture : bouton bloqué, une seule entrée, montrée dans le Journal', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      away();
      await back();
      expect(await button()).toBeDisabled();
      fireEvent.click(await button());
      await writes.finish(true);
      await waitFor(noPlate);
      expect(writes.count()).toBe(1);
      expect(await logged()).toEqual([[TODAY, 'Riz test', 150]]);
      expect(await within(await screen.findByRole('list', { name: tNutrition('entriesLabel') })).findByText('Riz test')).toBeInTheDocument();
    });

    it('aliment et grammes ajoutés pendant l’écriture : gardés ; seul ce qui est écrit quitte l’assiette', async () => {
      await (await db.data.repos.foods()).create({ source: 'custom', barcode: null, name: 'Sauce test', brand: null, per100g: { kcal: 100, proteinG: 1, fatG: 8, carbG: 6, fiberG: null }, fetchedAt: null });
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      for (const [query, name, grams] of [
        ['sauce test', /Sauce test/, '20'],
        ['riz test', /Riz test/, '50'],
      ] as const) {
        fireEvent.change(await screen.findByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: query } });
        fireEvent.click(await hit(name));
        fireEvent.change(await screen.findByRole('textbox', { name: tNutrition('quantityLabel') }), { target: { value: grams } });
        fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));
        await plate();
      }
      await writes.finish(true);
      await waitFor(async () => expect(await button()).toBeEnabled());
      fireEvent.click(await button());
      await waitFor(() => expect(writes.count()).toBe(2));
      await writes.finish(true);
      await waitFor(noPlate);
      expect((await logged()).map(([, name, grams]) => `${String(name)} ${String(grams)}`).sort()).toEqual(['Riz test 150', 'Riz test 50', 'Sauce test 20']);
    });

    it('échec après un aller-retour : dit, assiette intacte, bouton revenu', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      away();
      await back();
      await writes.finish(false);
      expect(await within(await plate()).findByText(tNutrition('writeError'))).toBeInTheDocument();
      expect(await button()).toBeEnabled();
      expect(within(await plate()).getByText('Riz test')).toBeInTheDocument();
      expect(await logged()).toEqual([]);
    });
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
