import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseAdd } from '../testing/chooseAdd';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { NutritionScreen } from '../NutritionScreen';

/**
 * I4-06 : favoris de la recherche ; FIX-0181 (D-171, D-79 révisée par Ali le 12/11) : favoris PUBLIÉS (table `food_favorite`), les favoris locaux
 * d'avant (réglage `nutrition.favorites`) repris une fois à la première lecture, puis le réglage vidé. Base SQLite réelle (wasm).
 */
const favoriteList = async () => (await db.data.repos.foodFavorites()).list();
const DEVICE = '60000000-0000-4000-8000-0000000000a7' as DeviceId;
const GONE_ID = '20000000-0000-4000-8000-000000000009';
let db: TestDb;

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function mount(): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition' }));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
}
async function openSearch(): Promise<void> {
  const r = await screen.findByRole('region', { name: 'Nutrition' });
  await chooseAdd('Rechercher un aliment');
  await screen.findByRole('searchbox', { name: 'Nom de l’aliment' });
}
async function seedSkyr(): Promise<string> {
  const record = await (await db.data.repos.foods()).create({ source: 'custom', barcode: null, name: 'Skyr maison', brand: null, per100g: { kcal: 60, proteinG: 11, fatG: 0.2, carbG: 4, fiberG: null }, fetchedAt: null });
  return record.id;
}
async function pickSkyr(): Promise<void> {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'skyr' } });
  fireEvent.click(await screen.findByRole('button', { name: /Skyr maison/ }));
}

describe('I4-06 : favoris', () => {
  it('étoile de la fiche : nom accessible, aria-pressed, favori écrit dans la table publiée (jamais dans le réglage local)', async () => {
    const id = await seedSkyr();
    mount();
    await openSearch();
    await pickSkyr();
    const star = await screen.findByRole('button', { name: 'Favori' });
    expect(star).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(star);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Favori' })).toHaveAttribute('aria-pressed', 'true'));
    const pressed = screen.getByRole('button', { name: 'Favori' });
    await waitFor(async () => expect(await favoriteList()).toEqual([{ source: 'custom', ref: id }]));
    expect(await db.driver.select("SELECT row_id, field FROM sync_outbox WHERE table_name = 'food_favorite'")).toEqual([{ row_id: `favorite|${id}`, field: '*' }]);
    fireEvent.click(pressed);
    await waitFor(async () => expect(await favoriteList()).toEqual([]));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Favori' })).toHaveAttribute('aria-pressed', 'false'));
    expect(await db.data.repos.settings.get('nutrition.favorites')).toBeNull();
  });

  it('reprise : les favoris locaux d’avant sont repris une fois à l’ouverture, dans leur ordre, puis le réglage est vidé', async () => {
    const id = await seedSkyr();
    await db.data.repos.settings.set('nutrition.favorites', { v: 1, items: [{ source: 'ciqual', ref: 'ciqual:20' }, { source: 'custom', ref: id }] });
    mount();
    await openSearch();
    await screen.findByRole('heading', { name: 'Favoris' });
    await waitFor(async () => expect(await db.data.repos.settings.get('nutrition.favorites')).toBeNull());
    expect(await favoriteList()).toEqual([{ source: 'ciqual', ref: 'ciqual:20' }, { source: 'custom', ref: id }]);
  });

  it('requête vide : « Favoris » en tête, avant « Récents », avec provenance ; le choix ouvre la quantité', async () => {
    const id = await seedSkyr();
    await db.data.repos.settings.set('nutrition.favorites', { v: 1, items: [{ source: 'custom', ref: id }] });
    mount();
    await openSearch();
    const favorites = await screen.findByRole('heading', { name: 'Favoris' });
    const recents = screen.getByRole('heading', { name: 'Récents' });
    expect(favorites.compareDocumentPosition(recents) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const section = favorites.closest('section') as HTMLElement;
    const hit = within(section).getByRole('button', { name: /Skyr maison/ });
    expect(within(hit).getByText('Perso')).toBeInTheDocument();
    fireEvent.click(hit);
    expect(await screen.findByLabelText('Quantité (g)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Favori' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pas de section Favoris quand la requête n’est pas vide', async () => {
    const id = await seedSkyr();
    await db.data.repos.settings.set('nutrition.favorites', { v: 1, items: [{ source: 'custom', ref: id }] });
    mount();
    await openSearch();
    await screen.findByRole('heading', { name: 'Favoris' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'skyr' } });
    await screen.findByRole('button', { name: /Skyr maison/ });
    expect(screen.queryByRole('heading', { name: 'Favoris' })).toBeNull();
  });

  // FIX-0181 (D-171) : un favori publié n'est plus effacé quand son aliment manque ici (il peut arriver plus tard par la synchro) : il est masqué.
  it('aliment introuvable : le favori n’apparaît pas, aucune erreur, jamais effacé automatiquement', async () => {
    const id = await seedSkyr();
    await db.data.repos.settings.set('nutrition.favorites', { v: 1, items: [{ source: 'custom', ref: GONE_ID }, { source: 'ciqual', ref: 'ciqual:99999999' }] });
    mount();
    await openSearch();
    await screen.findByRole('heading', { name: 'Récents' });
    expect(screen.queryByRole('heading', { name: 'Favoris' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await pickSkyr();
    fireEvent.click(await screen.findByRole('button', { name: 'Favori' }));
    await waitFor(async () => expect(await favoriteList()).toEqual([{ source: 'custom', ref: id }, { source: 'custom', ref: GONE_ID }, { source: 'ciqual', ref: 'ciqual:99999999' }]));
  });

  it('étoile inactive tant que la liste n’est pas lue ; l’écriture garde les favoris déjà en base', async () => {
    const a = await seedSkyr();
    const other = await (await db.data.repos.foods()).create({ source: 'custom', barcode: null, name: 'Riz maison', brand: null, per100g: { kcal: 130, proteinG: 3, fatG: 0.3, carbG: 28, fiberG: null }, fetchedAt: null });
    await db.data.repos.settings.set('nutrition.favorites', { v: 1, items: [{ source: 'custom', ref: a }] });
    const foods = await db.data.repos.foods();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow = { ...foods, get: async (id: string) => { await gate; return foods.get(id); } };
    (db.data.repos as { foods: () => Promise<typeof foods> }).foods = async () => slow;
    mount();
    await openSearch();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Nom de l’aliment' }), { target: { value: 'riz' } });
    fireEvent.click(await screen.findByRole('button', { name: /Riz maison/ }));
    const star = await screen.findByRole('button', { name: 'Favori' });
    expect(star).toBeDisabled();
    fireEvent.click(star);
    expect(await favoriteList()).toEqual([{ source: 'custom', ref: a }]);
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Favori' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Favori' }));
    await waitFor(async () => expect(await favoriteList()).toEqual([{ source: 'custom', ref: other.id }, { source: 'custom', ref: a }]));
  });

  it('lecture du réglage en échec : étoile inactive avec message, rien n’est écrit', async () => {
    await seedSkyr();
    const settings = db.data.repos.settings;
    let writes = 0;
    (db.data.repos as { settings: typeof settings }).settings = {
      ...settings,
      get: async (key) => {
        if (key === 'nutrition.favorites') throw new Error('lecture impossible');
        return settings.get(key);
      },
      set: async (key, value) => {
        writes += 1;
        return settings.set(key, value);
      },
    };
    mount();
    await openSearch();
    await pickSkyr();
    const star = await screen.findByRole('button', { name: 'Favori' });
    expect(star).toBeDisabled();
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de lire tes favoris');
    fireEvent.click(star);
    expect(writes).toBe(0);
    expect(await favoriteList()).toEqual([]);
  });

  it('valeur corrompue : recherche utilisable, aucune section, aucune erreur', async () => {
    await db.data.repos.settings.set('nutrition.favorites', 'n’importe quoi');
    mount();
    await openSearch();
    await screen.findByRole('heading', { name: 'Récents' });
    expect(screen.queryByRole('heading', { name: 'Favoris' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
