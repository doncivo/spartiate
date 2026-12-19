import { afterEach, describe, expect, it } from 'vitest';
import { maxEffortPlannedSets } from '../../../domain/training/maxEffort';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * MAX-0340 (D-1245, D-1247, D-1248, D-1250 ; migration 0031) : séance effort maximal stockée. Départ d'un jour de routine avec les séries de la
 * rampe et de l'AMRAP (séance marquée), historique marqué, repère du 1RM écrit à la clôture (aucune série réécrite), refus sur le cycle relu.
 * Base SQLite réelle, données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-000000000340' as DeviceId;
const u = (n: number): string => `9b3a1c2e-0000-4000-8000-${String(n + 340000).padStart(12, '0')}`;
const R = u(1);
const D1 = u(2);
const W_WORK = u(10);
const W_MAX = u(11);
let db: TestDb;
afterEach(async () => {
  await (db as TestDb | undefined)?.close();
  db = undefined as never;
});

const routine = (): RoutineInput => ({
  id: R,
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: D1, name: 'Bas A', dayOrder: 0, exercises: [{ id: u(4), exerciseId: 'squat-barbell', exerciseName: 'Squat barre', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 180, position: 0 }] }],
});
const PLAN = maxEffortPlannedSets('squat-barbell', 'Squat barre', { warmup: [{ loadKg: 32.5, reps: 8 }], amrap: { loadKg: 85, restSec: 180 } });

async function workSession(): Promise<void> {
  const r = await db.data.repos.workouts();
  await r.start({ source: 'routine', id: W_WORK, routineId: R, dayId: D1 });
  const w = await r.get(W_WORK);
  for (const s of w?.sets ?? []) await r.validateSet(s.id, { reps: 8, loadKg: 75 });
  await db.data.transaction(async (repos) => {
    await (await repos.workouts()).close(W_WORK);
    await (await repos.progression()).applyClosedWorkout(W_WORK);
  });
  db.clock.advance(86_400_000);
}

async function maxSession(reps: number | null): Promise<void> {
  const r = await db.data.repos.workouts();
  const w = await r.start({ source: 'routine', id: W_MAX, routineId: R, dayId: D1, maxEffortPlan: PLAN });
  for (const s of w.sets) if (s.setKind === 'warmup' || reps !== null) await r.validateSet(s.id, { reps: s.setKind === 'warmup' ? 8 : (reps ?? 0), loadKg: s.targetLoadKg ?? 0 });
  await db.data.transaction(async (repos) => {
    await (await repos.workouts()).close(W_MAX);
    await (await repos.progression()).applyClosedWorkout(W_MAX);
  });
}

describe('MAX-0340 : séance effort maximal stockée', () => {
  it('départ : séries de la rampe puis l\'AMRAP à la place de celles du jour ; séance marquée, jour et routine liés', async () => {
    db = await openBaseDb(DEVICE);
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(routine()));
    const w = await (await db.data.repos.workouts()).start({ source: 'routine', id: W_MAX, routineId: R, dayId: D1, maxEffortPlan: PLAN });
    expect(w).toMatchObject({ source: 'routine', routineId: R, routineDayId: D1, maxEffort: true });
    expect(w.sets.map((s) => [s.setKind, s.targetRepsMin, s.targetRepsMax, s.targetLoadKg, s.targetRestSec])).toEqual([
      ['warmup', 8, 8, 32.5, null],
      ['work', 1, null, 85, 180],
    ]);
    expect(await db.driver.select('SELECT max_effort FROM workout WHERE id = ?', [W_MAX])).toEqual([{ max_effort: 1 }]);
  });

  it('séance ordinaire : non marquée (nul) ; plan vide ou séance libre : refusé, rien d\'écrit', async () => {
    db = await openBaseDb(DEVICE);
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(routine()));
    const r = await db.data.repos.workouts();
    await expect(r.start({ source: 'routine', id: W_MAX, routineId: R, dayId: D1, maxEffortPlan: [] })).rejects.toMatchObject({ code: 'invalid' });
    await expect(r.start({ source: 'empty', id: W_MAX, maxEffortPlan: PLAN })).rejects.toMatchObject({ code: 'invalid' });
    expect(await db.driver.select('SELECT 1 FROM workout')).toEqual([]);
    const w = await r.start({ source: 'routine', id: W_WORK, routineId: R, dayId: D1 });
    expect(w.maxEffort ?? false).toBe(false);
    expect(await db.driver.select('SELECT max_effort FROM workout')).toEqual([{ max_effort: null }]);
  });

  it('clôture : historique marqué, repère = Epley de l\'AMRAP borné (75 × 8 → 95 ; 85 × 6 → 102) ; séries intactes', async () => {
    db = await openBaseDb(DEVICE);
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(routine()));
    await workSession();
    await maxSession(6);
    const progression = await db.data.repos.progression();
    const history = await progression.history('squat-barbell');
    expect(history.map((s) => [s.workoutId, s.maxEffort ?? false])).toEqual([
      [W_MAX, true],
      [W_WORK, false],
    ]);
    expect(await progression.maxEffortAnchor('squat-barbell')).toEqual({ e1rmKg: 102, workoutId: W_MAX });
    expect(await db.driver.select("SELECT reps, load_kg FROM workout_set WHERE workout_id = ? AND set_kind = 'work'", [W_MAX])).toEqual([{ reps: 6, load_kg: 85 }]);
  });

  it('AMRAP non validé (raté) : aucun repère', async () => {
    db = await openBaseDb(DEVICE);
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(routine()));
    await workSession();
    await maxSession(null);
    expect(await (await db.data.repos.progression()).maxEffortAnchor('squat-barbell')).toBeNull();
  });

  it('repère hors bornes : refusé, rien d\'écrit', async () => {
    db = await openBaseDb(DEVICE);
    const p = await db.data.repos.progression();
    await expect(p.saveMaxEffortAnchor('squat-barbell', { e1rmKg: 0, workoutId: W_MAX })).rejects.toMatchObject({ code: 'invalid' });
    await expect(p.saveMaxEffortAnchor('squat-barbell', { e1rmKg: 100, workoutId: '' })).rejects.toMatchObject({ code: 'invalid' });
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
  });

  it('refus sur le cycle : écrit, relu, et gardé par une écriture suivante du cycle', async () => {
    db = await openBaseDb(DEVICE);
    const repo = await db.data.repos.mesocycles();
    const spec = { routineId: R, startDate: '2026-11-02' as never, weeks: 5, unlimited: false, deloadWeek: null, blockOriginWeek: 1, blockOriginIndex: 0, rotationIndex: 0, pauses: [], status: 'active' as const, outcome: null, endedOn: null };
    const started = await repo.start(spec, { id: u(20), today: '2026-11-02' as never });
    expect(started.maxEffortIgnoredBlock ?? null).toBeNull();
    const refused = await repo.save(started.id, { ...started, maxEffortIgnoredBlock: 0 });
    expect(refused.maxEffortIgnoredBlock).toBe(0);
    const paused = await repo.save(started.id, { ...refused, rampUp: true });
    expect(paused.maxEffortIgnoredBlock).toBe(0);
    expect(await db.driver.select('SELECT max_effort_ignored_block FROM mesocycle')).toEqual([{ max_effort_ignored_block: 0 }]);
  });
});
