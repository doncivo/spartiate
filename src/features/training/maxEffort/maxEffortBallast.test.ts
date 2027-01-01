import { afterEach, beforeAll, expect, it } from 'vitest';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { localDayOf } from '../cycle/currentCycle';
import { closeWorkout } from '../session/closeWorkout';
import { loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/**
 * MAX-0340, Q-175 A (D-1355) : traction lestée, de la proposition à la clôture, sur la charge totale (corps 80 kg de la tendance des pesées +
 * lest). Base SQLite réelle, valeurs inventées.
 */
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 350).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'pull-up-weighted', exerciseName: 'Tractions lestées', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
let db: TestDb | undefined;
beforeAll(async () => {
  await (await import('../content')).loadTrainingContent();
}, 60_000);
afterEach(async () => {
  await db?.close();
  db = undefined;
});

it('AMRAP proposé à 85 % du total moins le corps ; repère de clôture sur le total', async () => {
  db = await openBaseDb('60000000-0000-4000-8000-000000000342' as DeviceId, new Date(2026, 10, 12, 9, 0, 0).getTime());
  const { data, clock } = db;
  const today = localDayOf(clock.nowMs());
  await data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  await (await data.repos.bodyWeights()).saveManual({ date: today, kg: 80, timezone: 'Europe/Paris' }, today);
  const workouts = await data.repos.workouts();
  const w = await workouts.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await workouts.validateSet(s.id, { reps: 10, loadKg: 20 });
  await closeWorkout(data, w.id);
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-12' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  const cycle = await data.transaction(async (r) => (await r.mesocycles()).start(spec, { today }));

  const proposal = await loadMaxEffortProposal(data, cycle, today);
  // 1RM total 133,33 : 85 % = 113,33, moins 80 = 33,33, vers le bas sur les haltères du profil (pas de 2 kg) ; sur le lest seul : 22.
  expect(proposal?.plan.filter((s) => s.setKind === 'work').map((s) => s.targetLoadKg)).toEqual([32]);
  if (proposal === null) throw new Error('proposition');
  clock.advance(3_600_000);
  await startMaxEffort(data, proposal, today);
  const open = await workouts.getOpen();
  if (open === null) throw new Error('séance');
  for (const s of open.sets) await workouts.validateSet(s.id, { reps: s.setKind === 'work' ? 6 : 2, loadKg: s.targetLoadKg ?? 0 });
  await closeWorkout(data, open.id);
  // (80 + 32) × (1 + 6 / 30) = 134,4, dans ± 10 % de 133,33.
  expect(await (await data.repos.progression()).maxEffortAnchor('pull-up-weighted')).toEqual({ e1rmKg: 134.4, workoutId: open.id });
}, 30_000);
