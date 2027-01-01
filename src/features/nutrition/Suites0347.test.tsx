import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { addDays } from '../../domain/localDate';
import type { MealEntryDraft } from '../../domain/nutrition';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { NutritionScreen } from './NutritionScreen';
import { openInfo, tipText } from './testing/openInfo';
import { loadNutritionSnapshot, quickAddDraft, saveManualTarget, saveNutritionPrefs } from './useCases';

/** SUITES-0347 : masse maigre de 90 jours (D-1405), objectif limité dit en haut du check-in (D-1406), maximum sous le champ de Stratégie (D-1407), masse maigre illisible (D-1421). Lundi 9 novembre 2026, valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000000eb' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
const d = (offset: number): LocalDate => addDays(TODAY, offset);
let db: TestDb;

beforeAll(async () => {
  await import('./NutritionScreen');
  await import('./checkIn/CheckInView');
  await import('./strategy/StrategyView');
});

const open = (screenName: 'checkin' | 'strategy', data = db.data) => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: screenName } as Route));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const region = () => screen.findByRole('region', { name: 'Nutrition' });
const unreadable = (): typeof db.data => ({ ...db.data, repos: { ...db.data.repos, measurements: async () => { throw new Error('lecture impossible'); } } }) as unknown as typeof db.data;

async function seed(goal: { kind: 'loss' | 'gain'; weeklyRateKg: number }, opts: { proteinG?: number; kg?: number | null } = {}): Promise<void> {
  const { proteinG = 150, kg = 80 } = opts;
  const drafts: MealEntryDraft[] = [];
  for (let i = -28; i <= -1; i += 1) {
    for (const time of ['07:00', '13:00', '19:00']) drafts.push(quickAddDraft({ date: d(i), time: time as LocalTime, name: 'Repas', kcal: 800, proteinG: 50, fatG: 25, carbG: 100 }));
  }
  await db.data.transaction(async (repos) => {
    await (await repos.mealEntries()).createMany(drafts);
  });
  const weights = await db.data.repos.bodyWeights();
  if (kg !== null) for (let i = -28; i <= -1; i += 2) await weights.saveManual({ date: d(i), kg, timezone: 'Europe/Paris' }, TODAY);
  await (await db.data.repos.profile()).save({ sex: 'male', birthYear: 1990, heightCm: 180 }, 2026);
  await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'collaborative', goal, checkInWeekday: 1 });
  await saveManualTarget(db.data, { weekStart: d(-14), target: { kcal: 2400, proteinG, fatG: 70, carbG: Math.round((2400 - 4 * proteinG - 630) / 4) }, lowFloorConfirmed: false });
}
const saveLean = async (date: LocalDate, kg: number): Promise<void> => {
  await (await db.data.repos.measurements()).save(date, 'health_lean_mass_kg', kg);
};
const proposalShown = async (data = db.data): Promise<HTMLElement> => {
  open('checkin', data);
  const r = await region();
  await within(r).findByRole('button', { name: /^Accepter/ });
  return r;
};

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('D-1405 : masse maigre importée valable 90 jours', () => {
  it('mesure de 90 jours : gardée ; de 91 jours : aucune, sans être dite illisible', async () => {
    await saveLean(d(-91), 60);
    const old = await loadNutritionSnapshot(db.data, TODAY);
    expect(old.leanMassKg).toBeNull();
    expect(old.leanMassUnreadable ?? false).toBe(false);
    expect(old.leanMassOutdated).toBe(true);
    await saveLean(d(-90), 60);
    const kept = await loadNutritionSnapshot(db.data, TODAY);
    expect(kept.leanMassKg).toBe(60);
    expect(kept.leanMassOutdated ?? false).toBe(false);
  });

  it('check-in en perte, mesure de 91 jours : plafond sur le poids (200 g gardés), et « Pourquoi » dit 2,6 g/kg', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, { proteinG: 200 });
    await saveLean(d(-91), 60);
    const r = await proposalShown();
    const row = within(within(r).getByRole('table', { name: 'Proposition' })).getByRole('row', { name: /^Protéines/ });
    expect((row.textContent ?? '').replace(/\s/g, ' ')).toBe('Protéines2,5 g/kg200 g200 g=');
    await openInfo('Pourquoi');
    expect(tipText(/1,6 à 2,6 g\/kg en perte/)).toBeInTheDocument();
    // D-1432 (Q-251 B) : la mesure écartée est dite, sans le message d'illisibilité.
    expect(tipText('Masse maigre de plus de 90 jours : plafond calculé sur le poids.')).toBeInTheDocument();
    expect(screen.queryByText(/illisible/)).toBeNull();
  });
});

describe('D-1432 : rien hors perte, ni avec une masse maigre illisible', () => {
  it('prise, mesure de 91 jours : rien n’est dit', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 0.25 });
    await saveLean(d(-91), 60);
    await proposalShown();
    await openInfo('Pourquoi');
    expect(tipText(/1,6 à 2,2 g\/kg/)).toBeInTheDocument();
    expect(screen.queryByText(/plus de 90 jours/)).toBeNull();
  });
});

describe('D-1431 : plafond relevé au minimum, dit dans le check-in', () => {
  const RAISED = 'Plafond relevé au minimum de 1,6 g/kg : la masse maigre (30 kg) donnerait moins.';

  it('80 kg dont 30 maigres, en perte : « Pourquoi » et « Personnaliser » le disent, jamais « jusqu’à 3,1 g/kg »', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, { proteinG: 128 });
    await saveLean(d(-3), 30);
    const r = await proposalShown();
    fireEvent.click(within(r).getByRole('button', { name: 'Personnaliser' }));
    fireEvent.change(within(r).getByLabelText('Protéines (g)'), { target: { value: '200' } });
    const warning = (await within(r).findByText(/conservées telles quelles/)).textContent ?? '';
    expect(warning).toBe(`Protéines hors du repère de 1,6 g/kg : conservées telles quelles. ${RAISED}`);
    await openInfo('Pourquoi');
    const tip = tipText(RAISED).textContent ?? '';
    expect(tip).toContain('lipides au moins 0,6 g/kg ; l’énergie passe par les glucides.');
    expect(tip).not.toContain('3,1');
  });
});

describe('D-1406 : le haut du check-in dit l’objectif limité', () => {
  it('80 kg, +1 kg par semaine demandé : « objectif +1,00, limité à +0,40 »', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 1 });
    const r = await proposalShown();
    expect(within(r).getByText(/^objectif \+1,00, limité à \+0,40 · couverture/)).toBeInTheDocument();
  });

  it('80 kg, −1 kg par semaine demandé : « objectif −1,00, limité à −0,80 »', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 1 });
    const r = await proposalShown();
    expect(within(r).getByText(/^objectif −1,00, limité à −0,80 · couverture/)).toBeInTheDocument();
  });

  it('objectif sous la limite : rien n’est ajouté', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 0.4 });
    const r = await proposalShown();
    expect(within(r).getByText(/^objectif \+0,40 · couverture/)).toBeInTheDocument();
    expect(within(r).queryByText(/limité à/)).toBeNull();
  });
});

describe('D-1407 : Stratégie, maximum appliqué écrit sous le champ', () => {
  const field = async (): Promise<HTMLElement> => {
    open('strategy');
    const r = await region();
    fireEvent.click(await within(r).findByRole('button', { name: /^Rythme :/ }));
    return within(r).getByLabelText('Vitesse visée (kg / semaine)');
  };

  it('prise à 80 kg : 0,40 kg, rattaché au champ, qui accepte toujours 1 kg', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 0.25 });
    const input = await field();
    expect(input).toHaveAccessibleDescription('Maximum appliqué au poids de 80 kg : 0,40 kg par semaine.');
    fireEvent.change(input, { target: { value: '1' } });
    await waitFor(async () => expect(await db.data.repos.settings.get('nutrition.prefs')).toMatchObject({ goal: { kind: 'gain', weeklyRateKg: 1 } }));
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Indique une vitesse entre 0,05 et 1 kg par semaine.')).toBeNull();
  });

  it('perte à 80 kg : 0,80 kg', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.25 });
    expect(await field()).toHaveAccessibleDescription('Maximum appliqué au poids de 80 kg : 0,80 kg par semaine.');
  });

  it('sans pesée : aucun maximum inventé', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 0.25 }, { kg: null });
    await field();
    expect(screen.queryByText(/Maximum appliqué/)).toBeNull();
  });
});

describe('D-1421 : masse maigre illisible', () => {
  it('« Pourquoi » dit ce qui est utilisé à la place et le geste à faire', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 });
    await proposalShown(unreadable());
    await openInfo('Pourquoi');
    expect(tipText('Masse maigre importée illisible : le plafond de protéines se calcule sur le poids (2,6 g/kg). Réimporte-la sur l’iPhone : Plus → Apple Santé.')).toBeInTheDocument();
    expect(screen.queryByText(/plus de 90 jours/)).toBeNull();
  });
});
