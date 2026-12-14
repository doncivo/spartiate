import { act, cleanup, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tNutrition } from '../../i18n/nutritionText';
import { PC_MEDIA_QUERY } from '../../ui';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { NutritionScreen } from './NutritionScreen';
import { quickAddDraft, saveManualTarget } from './useCases';

/**
 * FIX-0323 (D-1059, constats PC 0.32.2 d'Ali) : BL-231 (un seul titre), BL-232 (ⓘ rattachés à leur libellé), BL-233 (macros du Journal en
 * « X g restants sur N »), BL-234 (Bilan : une seule phrase de couverture). Base SQLite réelle, lundi 9 novembre 2026, données synthétiques.
 * Chaque cas lit l'élément rendu lui-même (classe, voisinage, texte entier) : il échoue si l'élément ou son rattachement disparaît.
 */
const DEVICE = '60000000-0000-4000-8000-000000000323' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
let db: TestDb;

function viewport(layout: 'pc' | 'mobile'): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
const open = (screenId: 'journal' | 'dashboard' | 'strategy') => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: screenId } as Route));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  return render(
    <AppContainerProvider container={container}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const css = readFileSync(resolve(__dirname, 'NutritionScreen.css'), 'utf8');
/** Corps de la règle CSS dont le sélecteur est exactement `selector` (une ligne, en tête de ligne). */
const ruleOf = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
};
const norm = (text: string | null | undefined): string => (text ?? '').replace(/[\u202f\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await db.close();
});

describe('BL-231 : un seul titre « Nutrition »', () => {
  it('PC : le titre de la page est réservé aux lecteurs d’écran (la barre supérieure le porte déjà), la région garde son nom', async () => {
    viewport('pc');
    open('journal');
    const region = await screen.findByRole('region', { name: 'Nutrition' });
    const title = within(region).getByRole('heading', { level: 1, name: 'Nutrition' });
    expect(title).toHaveClass('ct-visually-hidden');
    expect(title).not.toHaveClass('ct-nutrition__title');
  });

  it('iPhone : sans barre supérieure, le titre reste visible', async () => {
    viewport('mobile');
    open('journal');
    const title = await screen.findByRole('heading', { level: 1, name: 'Nutrition' });
    expect(title).toHaveClass('ct-nutrition__title');
    expect(title).not.toHaveClass('ct-visually-hidden');
  });
});

describe('BL-232 : ⓘ rattachés à leur libellé', () => {
  it('Plan : le ⓘ de « Niveau d’activité » est sur la ligne de son libellé, pas dessous', async () => {
    viewport('pc');
    open('strategy');
    const info = await screen.findByRole('button', { name: `Explication : ${tNutrition('activityTitle')}` });
    const tip = info.closest('.ct-info-tip');
    const line = tip?.parentElement ?? null;
    expect(line).toHaveClass('ct-strategy__line');
    expect(line?.children).toHaveLength(2);
    expect(line?.firstElementChild).toBe(screen.getByRole('button', { name: new RegExp(`^${tNutrition('activityTitle')} : `) }));
    expect(ruleOf('.ct-strategy__line')).toMatch(/display: flex;/);
    expect(ruleOf('.ct-strategy__line')).toMatch(/align-items: center;/);
    expect(ruleOf('.ct-strategy__line')).not.toMatch(/flex-direction: column/);
  });

  it('Journal : le ⓘ de la déclaration suit le libellé visible « Journée complète », au-dessus des trois choix', async () => {
    viewport('pc');
    open('journal');
    const info = await screen.findByRole('button', { name: `Explication : ${tNutrition('dayDeclLabel')}` });
    const head = info.closest('.ct-info-tip')?.parentElement ?? null;
    expect(head).toHaveClass('ct-nutrition__declaration-head');
    expect(head?.firstElementChild?.textContent).toBe(tNutrition('dayDeclLabel'));
    expect(head?.children).toHaveLength(2);
    // Le libellé et son ⓘ précèdent les trois choix, dans le même bloc.
    const block = head?.parentElement ?? null;
    expect(block).toHaveClass('ct-nutrition__declaration');
    expect(block?.firstElementChild).toBe(head);
    expect(within(block as HTMLElement).getByText(tNutrition('dayDeclNone'))).toBeInTheDocument();
    expect(ruleOf('.ct-nutrition__declaration-head')).toMatch(/display: flex;/);
    expect(ruleOf('.ct-nutrition__declaration-head')).toMatch(/align-items: center;/);
  });
});

describe('BL-233 : macros du Journal, une seule règle (restant)', () => {
  async function seedTarget(): Promise<void> {
    await saveManualTarget(db.data, { weekStart: TODAY, target: { kcal: 2400, proteinG: 170, fatG: 75, carbG: 261 }, lowFloorConfirmed: false });
  }
  const macroLines = async (): Promise<Record<string, string>> => {
    const card = await screen.findByRole('region', { name: tNutrition('currentTarget') });
    await within(card).findByText(tNutrition('protein'));
    const lines: Record<string, string> = {};
    for (const row of Array.from(card.querySelectorAll('.ct-nutrition__macro'))) lines[norm(row.querySelector('dt')?.textContent)] = norm(row.querySelector('dd')?.textContent);
    return lines;
  };

  it('rien de saisi : « 170 g restants sur 170 » pour les trois macros (jamais « 170 / 170 g »)', async () => {
    await seedTarget();
    viewport('pc');
    open('journal');
    expect(await macroLines()).toEqual({
      [tNutrition('protein')]: '170 g restants sur 170',
      [tNutrition('carbs')]: '261 g restants sur 261',
      [tNutrition('fat')]: '75 g restants sur 75',
    });
  });

  it('après une saisie : restant de chaque macro ; dépassement écrit « en trop »', async () => {
    await seedTarget();
    await (await db.data.repos.mealEntries()).create(quickAddDraft({ date: TODAY, time: '08:00' as LocalTime, name: 'Repas', kcal: 1500, proteinG: 200, fatG: 10, carbG: 50 }));
    viewport('mobile');
    open('journal');
    expect(await macroLines()).toEqual({
      [tNutrition('protein')]: '30 g en trop sur 170',
      [tNutrition('carbs')]: '211 g restants sur 261',
      [tNutrition('fat')]: '65 g restants sur 75',
    });
  });
});

describe('BL-234 : Bilan, une seule phrase de couverture', () => {
  it('bandeau : « Couverture » dit une fois, la règle des 4 jours et 2 pesées dite une fois', async () => {
    viewport('pc');
    open('dashboard');
    const banner = await screen.findByRole('status', { name: tNutrition('whyBannerTitle') });
    const item = Array.from(banner.querySelectorAll('li')).find((li) => /couverture/i.test(li.textContent ?? ''));
    expect(item).toBeDefined();
    const text = norm(Array.from((item as HTMLElement).childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('ct-nutrition__fixes'))).map((n) => n.textContent).join(''));
    expect(text).toBe(`${tNutrition('coverageTitle')} : ${tNutrition('coverageInsufficient')}`);
    expect(text.match(/couverture/gi)).toHaveLength(1);
    expect(text.match(/4 jours complets/g)).toHaveLength(1);
    expect(norm(banner.textContent).match(/4 jours complets/g)).toHaveLength(1);
  });
});
