import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { addDays } from '../../../domain/localDate';
import { proposeCheckIn, type MealEntryDraft } from '../../../domain/nutrition';
import type { DeviceId, LocalDate, LocalTime } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tNutrition } from '../../../i18n/nutritionText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { NutritionScreen } from '../NutritionScreen';
import { openInfo, tipText } from '../testing/openInfo';
import { loadNutritionSnapshot, quickAddDraft, recordCheckInDecision, saveManualTarget, saveNutritionPrefs } from '../useCases';

/** NUTRI-1812 (D-1339, D-1340) : masse maigre importée jusqu'au plafond protéines en perte ; repère « rythme plafonné » à la prise. Lundi 9 novembre 2026. */
const DEVICE = '60000000-0000-4000-8000-0000000000e9' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
const d = (offset: number): LocalDate => addDays(TODAY, offset);
let db: TestDb;

beforeAll(async () => {
  await import('../NutritionScreen');
  await import('./CheckInView');
});

const open = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: 'checkin' } as Route));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const region = () => screen.findByRole('region', { name: 'Nutrition' });

async function seed(goal: { kind: 'loss' | 'gain'; weeklyRateKg: number }, proteinG: number, leanMassKg: number | null): Promise<void> {
  const drafts: MealEntryDraft[] = [];
  for (let i = -28; i <= -1; i += 1) {
    for (const time of ['07:00', '13:00', '19:00']) drafts.push(quickAddDraft({ date: d(i), time: time as LocalTime, name: 'Repas', kcal: 800, proteinG: 50, fatG: 25, carbG: 100 }));
  }
  await db.data.transaction(async (repos) => {
    await (await repos.mealEntries()).createMany(drafts);
  });
  const weights = await db.data.repos.bodyWeights();
  for (let i = -28; i <= -1; i += 2) await weights.saveManual({ date: d(i), kg: 80, timezone: 'Europe/Paris' }, TODAY);
  await (await db.data.repos.profile()).save({ sex: 'male', birthYear: 1990, heightCm: 180 }, 2026);
  await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'collaborative', goal, checkInWeekday: 1 });
  await saveManualTarget(db.data, { weekStart: d(-14), target: { kcal: 2400, proteinG, fatG: 70, carbG: Math.round((2400 - 4 * proteinG - 630) / 4) }, lowFloorConfirmed: false });
  if (leanMassKg !== null) await (await db.data.repos.measurements()).save(d(-3), 'health_lean_mass_kg', leanMassKg);
}

const proposedProtein = (r: HTMLElement): string => {
  const row = within(within(r).getByRole('table', { name: 'Proposition' })).getByRole('row', { name: /^Protéines/ });
  return (row.textContent ?? '').replace(/\s/g, ' ');
};

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('NUTRI-1812 : masse maigre importée et plafond protéines en perte (D-1340)', () => {
  it('l\'instantané porte la dernière masse maigre importée ; absente : null, jamais 0', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, 60);
    expect((await loadNutritionSnapshot(db.data, TODAY)).leanMassKg).toBe(60);
    await db.close();
    db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
    expect((await loadNutritionSnapshot(db.data, TODAY)).leanMassKg).toBeNull();
  });

  it('80 kg dont 60 de masse maigre, en perte : le plafond est 186 g, 200 g de protéines descend à 198 g', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, 60);
    open();
    const r = await region();
    await within(r).findByRole('button', { name: /^Accepter/ });
    expect(proposedProtein(r)).toContain('198');
  });

  it('sans masse maigre : plafond 2,6 g/kg = 208 g, 200 g est conservé', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, null);
    open();
    const r = await region();
    await within(r).findByRole('button', { name: /^Accepter/ });
    expect(proposedProtein(r)).toBe('Protéines2,5 g/kg200 g200 g=');
  });

  it('personnaliser : 200 g avec 60 kg de masse maigre est signalé hors plage par recordCheckInDecision', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, 60);
    const snap = await loadNutritionSnapshot(db.data, TODAY);
    const proposal = proposeCheckIn({ style: 'collaborative', weekEnd: d(-1), days: snap.days, weighIns: snap.weighIns, tdee: 2600, weightKg: 80, goal: { kind: 'loss', weeklyRateKg: 0.3 }, currentTarget: { kcal: 2400, proteinG: 150, fatG: 70, carbG: 292 }, lowFloorConfirmed: false }).proposal;
    if (proposal === null) throw new Error('proposition attendue');
    const out = await recordCheckInDecision(db.data, { proposal, weekStart: TODAY, weightKg: 80, currentTarget: proposal.previousTarget, lowFloorConfirmed: false, goalKind: 'loss', leanMassKg: 60, decision: { action: 'customize', target: { kcal: 2400, proteinG: 200, fatG: 70, carbG: 242 } } });
    expect(out.outcome.warnings).toContain('protein-out-of-range');
  });
});

describe('NUTRI-1812 : masse maigre illisible ou absente (échec jamais silencieux)', () => {
  const unreadable = (): typeof db.data => ({ ...db.data, repos: { ...db.data.repos, measurements: async () => { throw new Error('lecture impossible'); } } }) as unknown as typeof db.data;

  it('lecture impossible : masse maigre null, marquée illisible, échec journalisé sans la valeur', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, 60);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const snap = await loadNutritionSnapshot(unreadable(), TODAY);
    expect(snap.leanMassKg).toBeNull();
    expect(snap.leanMassUnreadable).toBe(true);
    const lines = warn.mock.calls.map((c) => String(c[0]));
    warn.mockRestore();
    expect(lines.some((l) => l.includes('lean-mass-read-failed'))).toBe(true);
    expect(lines.join(' ')).not.toMatch(/60/);
  });

  it('absente (aucune mesure) : null et non illisible, rien de journalisé', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const snap = await loadNutritionSnapshot(db.data, TODAY);
    const logged = warn.mock.calls.some((c) => String(c[0]).includes('lean-mass-read-failed'));
    warn.mockRestore();
    expect(snap.leanMassKg).toBeNull();
    expect(snap.leanMassUnreadable ?? false).toBe(false);
    expect(logged).toBe(false);
  });
});

describe('NUTRI-1812 : textes du check-in (D-1339, D-1340)', () => {
  it('prise demandée au-dessus de 0,5 % du poids : le repère « rythme plafonné » est dit derrière Pourquoi', async () => {
    await seed({ kind: 'gain', weeklyRateKg: 1 }, 150, null);
    open();
    const r = await region();
    await within(r).findByRole('button', { name: /^Accepter/ });
    await openInfo('Pourquoi');
    expect(tipText(tNutrition('whyClampGain'))).toBeTruthy();
  });

  it('perte : la note de macros dit le plafond de 2,6 g/kg', async () => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 150, null);
    open();
    const r = await region();
    await within(r).findByRole('button', { name: /^Accepter/ });
    await openInfo('Pourquoi');
    expect(tipText(tNutrition('whyMacrosLoss'))).toBeTruthy();
  });
});

describe('NUTRI-1812 : avec une masse maigre, les textes disent le plafond utilisé (D-1340)', () => {
  const LEAN_CEILING = /jusqu’à 3,1 g\/kg de masse maigre \(60 kg\)/;
  const proposalShown = async (): Promise<HTMLElement> => {
    await seed({ kind: 'loss', weeklyRateKg: 0.3 }, 200, 60);
    open();
    const r = await region();
    await within(r).findByRole('button', { name: /^Accepter/ });
    return r;
  };

  it('Pourquoi : « jusqu’à 3,1 g/kg de masse maigre (60 kg) », jamais 2,6 g/kg', async () => {
    await proposalShown();
    await openInfo('Pourquoi');
    const tip = tipText(LEAN_CEILING).textContent ?? '';
    expect(tip).toContain('1,6 g/kg');
    expect(tip).not.toContain('2,6');
  });

  it('personnaliser à 200 g : l’avertissement cite le plafond de masse maigre, jamais 2,6 g/kg', async () => {
    const r = await proposalShown();
    fireEvent.click(within(r).getByRole('button', { name: 'Personnaliser' }));
    fireEvent.change(within(r).getByLabelText(tNutrition('proteinLabel')), { target: { value: '200' } });
    const warning = (await within(r).findByText(/conservées telles quelles/)).textContent ?? '';
    expect(warning).toMatch(LEAN_CEILING);
    expect(warning).not.toContain('2,6');
  });
});
