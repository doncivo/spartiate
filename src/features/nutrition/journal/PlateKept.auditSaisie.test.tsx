import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tNutrition } from '../../../i18n/nutritionText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { NutritionScreen } from '../NutritionScreen';
import { chooseAdd } from '../testing/chooseAdd';

/** D-1422 (Q-235 B) : l'assiette en cours se garde en mémoire, sans question, et se retrouve au retour. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005b7' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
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
async function pick(query: string, name: RegExp, grams: string): Promise<void> {
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: query } });
  fireEvent.click(await hit(name));
  fireEvent.change(await screen.findByRole('textbox', { name: tNutrition('quantityLabel') }), { target: { value: grams } });
}
async function addFood(query: string, name: RegExp, grams: string): Promise<void> {
  await pick(query, name, grams);
  fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));
  await plate();
}
async function compose(): Promise<void> {
  await chooseAdd('Rechercher un aliment');
  await addFood('riz test', /Riz test/, '150');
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
  const shownDay = (day: string) => expect(screen.getByText(day)).toBeInTheDocument();
  const commit = async (): Promise<void> => void fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateCommit') }));
  async function quickAdd(): Promise<void> {
    fireEvent.change(await screen.findByLabelText(tNutrition('kcalLabel')), { target: { value: '450' } });
    fireEvent.click(screen.getByRole('button', { name: tNutrition('add') }));
  }

  /** Ligne d'une assiette qui attend (D-1448) ; `day` écrit en dur : « lundi 9 ». */
  const resume = async (day: string): Promise<void> => void fireEvent.click(await screen.findByRole('button', { name: `Reprendre l’assiette du ${day}` }));
  const plusRepas = (): void => act(() => nav().navigate({ tab: 'nutrition', screen: 'journal', search: true }));
  const searchBox = () => screen.findByRole('searchbox', { name: 'Nom de l’aliment' });

  it('D-1448 : « + Repas » le lendemain s’ouvre vide au jour même ; « Reprendre » rouvre l’assiette à son jour', async () => {
    await open();
    await compose();
    away();
    nextDay();
    plusRepas();
    await searchBox();
    shownDay('mardi 10 novembre');
    noPlate();
    expect(screen.getByText('Assiette du lundi 9')).toBeInTheDocument();
    await resume('lundi 9');
    await plate();
    shownDay('lundi 9 novembre');
    expect(screen.queryByText('Assiette du lundi 9')).toBeNull();
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 150]]));
    await waitFor(noPlate);
    shownDay('mardi 10 novembre');
    expect(screen.queryByText(/^Assiette du/)).toBeNull();
  });

  it('D-1448 : une assiette par jour ; celle du mardi commencée pendant que celle du lundi attend, aucune perdue ni fusionnée', async () => {
    await open();
    await compose();
    away();
    nextDay();
    plusRepas();
    await searchBox();
    await addFood('riz test', /Riz test/, '80');
    expect(within(await plate()).getByLabelText('Quantité de Riz test (g)')).toHaveValue('80');
    await resume('lundi 9');
    await waitFor(() => expect(screen.getByLabelText('Quantité de Riz test (g)')).toHaveValue('150'));
    expect(screen.getByText('Assiette du mardi 10')).toBeInTheDocument();
    await resume('mardi 10');
    await waitFor(() => expect(screen.getByLabelText('Quantité de Riz test (g)')).toHaveValue('80'));
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([['2026-11-10', 'Riz test', 80]]));
    await resume('lundi 9');
    await commit();
    await waitFor(async () => expect((await logged()).sort()).toEqual([['2026-11-09', 'Riz test', 150], ['2026-11-10', 'Riz test', 80]]));
  });

  it('D-1448 : recherche ouverte ou fermée au départ, le lendemain : Journal et « Ajout rapide » au jour même, la ligne attend', async () => {
    for (const closed of [false, true]) {
      if (closed) {
        await resume('lundi 9');
        await plate();
        fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
      } else {
        await open();
        await compose();
      }
      away();
      if (!closed) nextDay();
      await back();
      shownDay('mardi 10 novembre');
      noPlate();
      await chooseAdd('Ajout rapide');
      await quickAdd();
      await waitFor(async () => expect(await logged()).toHaveLength(closed ? 2 : 1));
      expect(await screen.findByText('Assiette du lundi 9')).toBeInTheDocument();
    }
    expect((await logged()).map(([date]) => date)).toEqual(['2026-11-10', '2026-11-10']);
  });

  it('D-1448 : assiette composée pour hier : au retour le Journal est au jour même, la ligne la rouvre à hier', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('previousDay') }));
    await screen.findByText('dimanche 8 novembre');
    await compose();
    away();
    await back();
    shownDay('lundi 9 novembre');
    await resume('dimanche 8');
    await commit();
    await waitFor(async () => expect(await logged()).toEqual([['2026-11-08', 'Riz test', 150]]));
  });

  describe('D-1449 : saisie en cours gardée', () => {
    const quantity = () => screen.findByRole('textbox', { name: 'Quantité (g)' });

    it('aliment choisi et quantité tapée : retrouvés au retour, aussi sans assiette ; « Choisir un autre aliment » les oublie', async () => {
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '37');
      fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '08:15' } });
      away();
      await back();
      expect(await quantity()).toHaveValue('37');
      expect(screen.getByRole('heading', { name: 'Riz test' })).toBeInTheDocument();
      expect(screen.getByLabelText('Heure')).toHaveValue('08:15');
      fireEvent.click(screen.getByRole('button', { name: 'Choisir un autre aliment' }));
      await searchBox();
      away();
      await back();
      await chooseAdd('Rechercher un aliment');
      await searchBox();
      expect(screen.queryByRole('textbox', { name: 'Quantité (g)' })).toBeNull();
    });

    it('le lendemain : l’aliment en cours attend à son jour', async () => {
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '37');
      away();
      nextDay();
      plusRepas();
      await searchBox();
      await resume('lundi 9');
      expect(await quantity()).toHaveValue('37');
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter au journal' }));
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 37]]));
    });

    it('nom de recette et quantité illisible de l’assiette : retrouvés ; recette enregistrée : nom oublié', async () => {
      await open();
      await compose();
      const name = () => screen.getByLabelText('Nom de la recette');
      const grams = () => screen.getByLabelText('Quantité de Riz test (g)');
      fireEvent.change(name(), { target: { value: 'Bol du midi' } });
      fireEvent.change(grams(), { target: { value: '0' } });
      away();
      await back();
      await plate();
      expect(name()).toHaveValue('Bol du midi');
      expect(grams()).toHaveValue('0');
      expect(screen.getByRole('button', { name: tNutrition('plateCommit') })).toBeDisabled();
      fireEvent.change(grams(), { target: { value: '160' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer en recette' }));
      await screen.findByText('Recette enregistrée.');
      expect((await (await db.data.repos.recipes()).list()).map((r) => r.name)).toEqual(['Bol du midi']);
      away();
      await back();
      await plate();
      expect(name()).toHaveValue('');
      expect(grams()).toHaveValue('160');
    });

    it('recette choisie dans la recherche, portions tapées : retrouvées', async () => {
      await (await db.data.repos.recipes()).create({ name: 'Bol test', servings: 2, cookedWeightG: null, ingredients: [{ name: 'Riz test', source: 'custom', foodRef: null, grams: 200, per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbG: 28, fiberG: 0.4 } }] });
      await open();
      await chooseAdd('Recettes');
      fireEvent.click(await screen.findByRole('button', { name: /Bol test/ }));
      fireEvent.change(await screen.findByRole('textbox', { name: 'Nombre de portions' }), { target: { value: '3' } });
      away();
      await back();
      expect(await screen.findByRole('textbox', { name: 'Nombre de portions' })).toHaveValue('3');
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter au journal' }));
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Bol test', 300]]));
    });
  });

  describe('D-1450 : heure de l’assiette', () => {
    const times = async () => (await (await db.data.repos.mealEntries()).listBetween('2000-01-01' as LocalDate, '2100-01-01' as LocalDate)).map((e) => [e.foodName, e.time]).sort();
    const MIN = 60_000;

    it('commencée à 12 h 30, ajoutée à 19 h : 12:30 ; l’heure choisie pour un aliment l’emporte, aussi choisie avant l’assiette', async () => {
      for (const name of ['Sauce test', 'Pain test']) await (await db.data.repos.foods()).create({ source: 'custom', barcode: null, name, brand: null, per100g: { kcal: 100, proteinG: 1, fatG: 8, carbG: 6, fiberG: null }, fetchedAt: null });
      db.clock.advance(30 * MIN);
      await open();
      await compose();
      db.clock.advance(390 * MIN);
      away();
      await back();
      await plate();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('12:30');
      await addFood('sauce test', /Sauce test/, '20');
      expect(screen.getByLabelText('Heure de Sauce test')).toHaveValue('12:30');
      fireEvent.change(screen.getByLabelText('Heure de Sauce test'), { target: { value: '13:45' } });
      await pick('pain test', /Pain test/, '40');
      fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '18:10' } });
      fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));
      await commit();
      await waitFor(async () => expect(await times()).toEqual([['Pain test', '18:10'], ['Riz test', '12:30'], ['Sauce test', '13:45']]));
    });

    it('reprise le lendemain à 19 h : toujours 12:30 ; vidée puis recommencée : nouvelle heure', async () => {
      db.clock.advance(30 * MIN);
      await open();
      await compose();
      away();
      db.clock.advance((24 * 60 + 390) * MIN);
      await back();
      await resume('lundi 9');
      await plate();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('12:30');
      fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
      await compose();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('19:00');
    });
  });

  describe('D-1450 : l’heure affichée dans l’étape est l’heure écrite', () => {
    const entries = async () => (await (await db.data.repos.mealEntries()).listBetween('2000-01-01' as LocalDate, '2100-01-01' as LocalDate)).map((e) => [e.date, e.foodName, e.time]);
    const MIN = 60_000;
    const toPlate = (): void => void fireEvent.click(screen.getByRole('button', { name: tNutrition('plateAdd') }));

    it('riz choisi à 12:30, onglet quitté, mis dans l’assiette à 19:00 : 12:30 ; l’aliment suivant propose 19:00, l’assiette garde 12:30', async () => {
      db.clock.advance(30 * MIN);
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '150');
      away();
      db.clock.advance(390 * MIN);
      await back();
      expect(await screen.findByLabelText('Heure')).toHaveValue('12:30');
      toPlate();
      await plate();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('12:30');
      await pick('riz test', /Riz test/, '20');
      expect(screen.getByLabelText('Heure')).toHaveValue('19:00');
      toPlate();
      await commit();
      await waitFor(async () => expect(await entries()).toEqual([['2026-11-09', 'Riz test', '12:30']]));
    });

    it('assiette de 12:30 en attente, aliment ajouté directement au journal à 19:00 : 19:00 ; l’assiette reste à 12:30', async () => {
      db.clock.advance(30 * MIN);
      await open();
      await compose();
      db.clock.advance(390 * MIN);
      await pick('riz test', /Riz test/, '20');
      expect(screen.getByLabelText('Heure')).toHaveValue('19:00');
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter au journal' }));
      await waitFor(async () => expect(await entries()).toEqual([['2026-11-09', 'Riz test', '19:00']]));
      await chooseAdd('Rechercher un aliment');
      await plate();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('12:30');
    });

    it('riz choisi lundi à 19:00, repris mardi : lundi 19:00', async () => {
      db.clock.advance(420 * MIN);
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '150');
      away();
      nextDay();
      await back();
      await resume('lundi 9');
      expect(await screen.findByLabelText('Heure')).toHaveValue('19:00');
      toPlate();
      await plate();
      expect(screen.getByLabelText('Heure de Riz test')).toHaveValue('19:00');
      await commit();
      await waitFor(async () => expect(await entries()).toEqual([['2026-11-09', 'Riz test', '19:00']]));
    });
  });

  it('création d’une fiche aliment : « Reprendre » est caché, puis revient', async () => {
    await open();
    await compose();
    away();
    nextDay();
    plusRepas();
    fireEvent.change(await searchBox(), { target: { value: 'zzz' } });
    expect(screen.getByText('Assiette du lundi 9')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: tNutrition('createFood') }));
    await screen.findByRole('heading', { name: tNutrition('customTitle') });
    expect(screen.queryByText('Assiette du lundi 9')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: tNutrition('cancel') }));
    await searchBox();
    expect(screen.getByText('Assiette du lundi 9')).toBeInTheDocument();
  });

  describe('ajout au journal lent', () => {
    /** Ajouts directs (un aliment) retenus : `waiting[i](ok)` les termine. */
    function slowCreates() {
      const original = db.data.repos.mealEntries.bind(db.data.repos);
      const waiting: ((ok: boolean) => void)[] = [];
      vi.spyOn(db.data.repos, 'mealEntries').mockImplementation(async () => {
        const repo = await original();
        return {
          ...repo,
          create: async (draft) => {
            if (!(await new Promise<boolean>((resolve) => waiting.push(resolve)))) throw new Error('écriture simulée en échec');
            return repo.create(draft);
          },
        };
      });
      return waiting;
    }
    const FAILED = 'L’enregistrement a échoué. Rien n’a changé.';

    it('recherche fermée, l’écriture échoue : le Journal le dit ; l’assiette reste entière', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
      expect(screen.queryByText(FAILED)).toBeNull();
      await writes.finish(false);
      expect(await screen.findByRole('alert')).toHaveTextContent(FAILED);
      await chooseAdd('Rechercher un aliment');
      expect(within(await plate()).getByLabelText('Quantité de Riz test (g)')).toHaveValue('150');
      expect(screen.getAllByText(FAILED)).toHaveLength(1);
      await commit();
      await waitFor(() => expect(writes.count()).toBe(2));
      expect(screen.queryByText(FAILED)).toBeNull();
      await writes.finish(true);
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 150]]));
    });

    it('assiette d’un autre jour, recherche fermée, l’écriture échoue : dit aussi, la ligne attend toujours', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      away();
      nextDay();
      await back();
      await resume('lundi 9');
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      fireEvent.click(screen.getByRole('button', { name: tNutrition('searchClose') }));
      await writes.finish(false);
      expect(await screen.findByText(FAILED)).toBeInTheDocument();
      shownDay('mardi 10 novembre');
      await resume('lundi 9');
      expect(within(await plate()).getByLabelText('Quantité de Riz test (g)')).toHaveValue('150');
    });

    it('fin de l’ajout de A pendant l’ajout de B : B reste, et s’écrit ; échec de A, remplacé par B : dit', async () => {
      const waiting = slowCreates();
      const add = () => screen.findByRole('button', { name: 'Ajouter au journal' });
      const replace = async (grams: string): Promise<void> => {
        fireEvent.click(screen.getByRole('button', { name: 'Choisir un autre aliment' }));
        await pick('riz test', /Riz test/, grams);
      };
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '37');
      fireEvent.click(await add());
      await waitFor(() => expect(waiting).toHaveLength(1));
      await replace('80');
      fireEvent.click(await add());
      await waitFor(() => expect(waiting).toHaveLength(2));
      await act(async () => waiting[0]?.(true));
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 37]]));
      expect(screen.getByRole('textbox', { name: 'Quantité (g)' })).toHaveValue('80');
      await replace('90');
      await act(async () => waiting[1]?.(false));
      expect(await screen.findByText(FAILED)).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Quantité (g)' })).toHaveValue('90');
      expect(await add()).toBeEnabled();
    });

    it('« Vider » pendant l’écriture, puis le même aliment remis : la nouvelle saisie reste', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateClear') }));
      await addFood('riz test', /Riz test/, '150');
      await writes.finish(true);
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 150]]));
      await waitFor(async () => expect(await button()).toBeEnabled());
      expect(within(await plate()).getByLabelText('Quantité de Riz test (g)')).toHaveValue('150');
    });

    it('« Vider » pendant une écriture qui échoue : dit une fois, aucune alerte ne reste sur une assiette vide', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      fireEvent.click(within(await plate()).getByRole('button', { name: tNutrition('plateClear') }));
      await writes.finish(false);
      expect(await screen.findByText(FAILED)).toBeInTheDocument();
      away();
      await back();
      expect(screen.queryByText(FAILED)).toBeNull();
      expect(await logged()).toEqual([]);
    });

    it('assiette écrite pendant la création d’une fiche aliment : le formulaire reste', async () => {
      const writes = slowWrites();
      await open();
      await compose();
      fireEvent.change(await searchBox(), { target: { value: 'zzz' } });
      const create = await screen.findByRole('button', { name: tNutrition('createFood') });
      await commit();
      await waitFor(() => expect(writes.count()).toBe(1));
      fireEvent.click(create);
      await screen.findByRole('heading', { name: tNutrition('customTitle') });
      await writes.finish(true);
      await waitFor(async () => expect(await logged()).toEqual([['2026-11-09', 'Riz test', 150]]));
      await screen.findByText('Riz test');
      expect(screen.getByRole('heading', { name: tNutrition('customTitle') })).toBeInTheDocument();
    });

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
        await addFood(query, name, grams);
      }
      await writes.finish(true);
      await waitFor(async () => expect(await button()).toBeEnabled());
      fireEvent.click(await button());
      await waitFor(() => expect(writes.count()).toBe(2));
      await writes.finish(true);
      await waitFor(noPlate);
      expect((await logged()).map(([, name, grams]) => `${String(name)} ${String(grams)}`).sort()).toEqual(['Riz test 150', 'Riz test 50', 'Sauce test 20']);
    });

    it('« Ajouter au journal » d’un aliment, parti puis revenu pendant l’écriture : une seule entrée ; en échec, quantité gardée et dit', async () => {
      const waiting = slowCreates();
      const add = () => screen.findByRole('button', { name: 'Ajouter au journal' });
      await open();
      await chooseAdd('Rechercher un aliment');
      await pick('riz test', /Riz test/, '37');
      fireEvent.click(await add());
      await waitFor(() => expect(waiting).toHaveLength(1));
      away();
      await back();
      expect(await add()).toBeDisabled();
      await act(async () => waiting[0]?.(false));
      expect(await screen.findByText(tNutrition('writeError'))).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Quantité (g)' })).toHaveValue('37');
      fireEvent.click(await add());
      await waitFor(() => expect(waiting).toHaveLength(2));
      await act(async () => waiting[1]?.(true));
      await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Quantité (g)' })).toBeNull());
      expect(await logged()).toEqual([['2026-11-09', 'Riz test', 37]]);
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
