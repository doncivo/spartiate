import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { addDays } from '../../domain/localDate';
import type { MealEntryDraft } from '../../domain/nutrition';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { NutritionScreen } from './NutritionScreen';
import { quickAddDraft, saveManualTarget, saveNutritionPrefs } from './useCases';

/**
 * BL-101 (NUTRI-0307) : test d'écran de la case de confirmation de « Accepter » du check-in. Une proposition sous 1 200 kcal n'est jamais
 * acceptée sans la case (§ 15.2) ; la case cochée, la décision acceptée est écrite. Lundi 9 novembre 2026 ; valeurs synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000e7' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
const d = (offset: number): LocalDate => addDays(TODAY, offset);
let db: TestDb;

const open = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: 'checkin' }));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  return render(
    <AppContainerProvider container={container}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const decisions = async () => (await db.data.repos.nutritionTargets()).list();

/** Quatre semaines à 1 000 kcal par jour, poids stable ; cible en vigueur de 1 100 kcal (confirmée) : la proposition descend sous 1 200. */
async function seed(): Promise<void> {
  const drafts: MealEntryDraft[] = [];
  for (let i = -28; i <= -1; i += 1) {
    for (const time of ['07:00', '13:00', '19:00']) drafts.push(quickAddDraft({ date: d(i), time: time as LocalTime, name: 'Repas', kcal: 333, proteinG: 25, fatG: 10, carbG: 35 }));
  }
  await db.data.transaction(async (repos) => {
    await (await repos.mealEntries()).createMany(drafts);
  });
  const weights = await db.data.repos.bodyWeights();
  for (let i = -28; i <= -1; i += 2) await weights.saveManual({ date: d(i), kg: 80, timezone: 'Europe/Paris' }, TODAY);
  await (await db.data.repos.profile()).save({ sex: 'male', birthYear: 1990, heightCm: 180 }, 2026);
  await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'collaborative', goal: { kind: 'maintain' }, checkInWeekday: 1 });
  await saveManualTarget(db.data, { weekStart: d(-14), target: { kcal: 1100, proteinG: 100, fatG: 40, carbG: 85 }, lowFloorConfirmed: true });
}

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('BL-101 : case de confirmation de « Accepter »', () => {
  it('proposition sous 1 200 kcal : « Accepter » sans la case n’écrit rien et le dit ; la case cochée, la décision acceptée est écrite', async () => {
    await seed();
    open();
    const r = await screen.findByRole('region', { name: 'Nutrition' });
    const box = await within(r).findByRole('checkbox', { name: 'Je confirme une cible sous 1 200 kcal' });
    expect(box).not.toBeChecked();
    const before = (await decisions()).length;
    fireEvent.click(within(r).getByRole('button', { name: /^Accepter/ }));
    expect(await within(r).findByText('Sous 1 200 kcal : coche la confirmation pour continuer.')).toBeInTheDocument();
    expect(await decisions()).toHaveLength(before);
    fireEvent.click(box);
    fireEvent.click(within(r).getByRole('button', { name: /^Accepter/ }));
    await waitFor(async () => expect((await decisions()).filter((t) => t.source === 'auto')).toMatchObject([{ accepted: true, weekStart: TODAY }]));
  });
});
