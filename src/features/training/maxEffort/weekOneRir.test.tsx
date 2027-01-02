import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { closeMesocycle, createMesocycleSpec, nextMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { closeWorkout } from '../session/closeWorkout';
import { TodaySessionCard } from '../session/TodaySessionCard';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';
import { loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/**
 * MAX-0340 (D-1248, D-1296) : semaine 1 du cycle suivant par le vrai parcours : séance effort maximal lancée depuis sa proposition puis close, cycle
 * répété, carte « Séance du jour », « Saisir la séance ici », proposition en séance. La carte et la séance lisent le RIR du cycle (3 en semaine 1) :
 * 1RM 110, plage 8-10 : 110 / (1 + 13 / 30) = 76,74, soit 75 kg × 10 (82,5 sans RIR). Base SQLite réelle, valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-000000000346' as DeviceId;
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 420).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, repMin: 8, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const DAY = 86_400_000;
const TODAY = '2026-11-12' as LocalDate;
let db: TestDb;
const mount = (ui: React.ReactNode) =>
  render(<AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>{ui}</AppContainerProvider>);

beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, new Date(2026, 10, 12, 9, 0, 0).getTime());
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const repo = await db.data.repos.workouts();
  const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await repo.validateSet(s.id, { reps: 10, loadKg: 75 });
  await closeWorkout(db.data, w.id);
  db.clock.advance(3_600_000);
  // Cycle fini : la séance effort maximal est proposée, lancée (85 kg) et close à 10 répétitions : 1RM 100 → 110.
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-12' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  const cycle = await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: TODAY }));
  const offer = await loadMaxEffortProposal(db.data, cycle, TODAY);
  if (offer === null) throw new Error('proposition');
  await startMaxEffort(db.data, offer, TODAY);
  const max = await repo.getOpen();
  if (max === null) throw new Error('séance');
  for (const s of max.sets) await repo.validateSet(s.id, { reps: s.setKind === 'work' ? 10 : 2, loadKg: s.targetLoadKg ?? 0 });
  await closeWorkout(db.data, max.id);
  // « Répéter le cycle » le lendemain : semaine 1.
  db.clock.advance(DAY);
  const start = '2026-11-13' as LocalDate;
  const next = nextMesocycleSpec(cycle, 'repeat', start, DEFAULT_GENERATION_CONFIG);
  if (next === null) throw new Error('suite');
  await db.data.transaction(async (r) => {
    const cycles = await r.mesocycles();
    await cycles.save(cycle.id, closeMesocycle(cycle, 'repeat', start));
    await cycles.start(next, { today: start });
  });
}, 30_000);
afterEach(async () => {
  cleanup();
  await db.close();
});
const launchFromCard = async (kg: string): Promise<void> => {
  const { unmount } = mount(<TodaySessionCard />);
  const row = (await screen.findByText(BENCH)).closest('tr') as HTMLElement;
  expect(within(row).getByText(kg)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Saisir la séance ici' }));
  await waitFor(async () => expect(await (await db.data.repos.workouts()).getOpen()).not.toBeNull());
  unmount();
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' }));
  mount(<TrainingScreen session={{ os: 'other' }} />);
};

describe('semaine 1 après la séance effort maximal, depuis « Séance du jour »', () => {
  it('la carte et la séance proposent 75 kg × 10 (RIR 3 du cycle), et non 82,5', async () => {
    await launchFromCard('75 kg');
    const proposal = await screen.findByRole('group', { name: 'Proposition' });
    expect(await within(proposal).findByText('75 kg × 10 · 10 · 10')).toBeInTheDocument();
  });

  it('exercice sauté la première fois, repris en semaine 2 (D-1434) : encore 75 kg × 10 sur la carte et en séance', async () => {
    await db.data.transaction(async (r) =>
      (await r.trainingRoutines()).addExercise(u(2), { id: u(4), exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 2, repMin: 8, repMax: 10, rir: null, restSec: 150, position: 1 }),
    );
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
    for (const s of w.sets.filter((x) => x.exerciseId === 'squat-barbell')) await repo.validateSet(s.id, { reps: 8, loadKg: 60 });
    await closeWorkout(db.data, w.id);
    db.clock.advance(8 * DAY);
    await launchFromCard('75 kg');
    expect(await screen.findByText('75 kg × 10 · 10 · 10')).toBeInTheDocument();
  });

  it.each([
    ['cycle fini, pas encore répété, depuis la routine', "UPDATE mesocycle SET start_date = '2026-10-12' WHERE status = 'active'", true],
    ['aucun cycle suivi, depuis la routine', "UPDATE mesocycle SET status = 'completed', outcome = 'stopped', ended_on = '2026-11-13' WHERE status = 'active'", true],
    ['aucun cycle gardé', 'DELETE FROM mesocycle', true],
    ['séance libre pendant le cycle', 'SELECT 1', false],
  ] as const)('D-1446 : %s : 75 kg × 10, la réserve de la semaine 1', async (_label, sql, fromRoutine) => {
    await db.driver.execute(sql);
    const repo = await db.data.repos.workouts();
    if (fromRoutine) await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
    else await repo.addExercise((await repo.start({ source: 'empty', name: 'Libre' })).id, { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, targetRepsMin: 8, targetRepsMax: 10 });
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' }));
    mount(<TrainingScreen session={{ os: 'other' }} />);
    const proposal = await screen.findByRole('group', { name: 'Proposition' });
    expect(await within(proposal).findByText('75 kg × 10 · 10 · 10')).toBeInTheDocument();
  });

  it('séance suivante, une fois une séance ordinaire faite : double progression sans RIR, comme avant', async () => {
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
    for (const s of w.sets) await repo.validateSet(s.id, { reps: 10, loadKg: 75 });
    await closeWorkout(db.data, w.id);
    db.clock.advance(DAY);
    await launchFromCard('77,5 kg');
    const proposal = await screen.findByRole('group', { name: 'Proposition' });
    expect(await within(proposal).findByText('77,5 kg × 8 · 8 · 8')).toBeInTheDocument();
  });
});
