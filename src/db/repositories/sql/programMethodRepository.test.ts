import { afterEach, describe, expect, it } from 'vitest';
import gzclp from '../../../../content/programs/gzclp-4j.json';
import stronglifts from '../../../../content/programs/stronglifts-5x5.json';
import { createExerciseCatalog } from '../../../domain/training';
import { emptyMethodState, readLineMethod, startState } from '../../../domain/training/methodEngine';
import type { Id, DeviceId } from '../../../domain/types';
import { programToRoutine, type StarterProgram } from '../../../features/training/content';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * PROG-0341 (ADR 0021, Q-88 A) : routine issue d'un programme connu (méthode sur la routine et ses lignes), état de méthode publié, séries du palier
 * GZCLP au démarrage, état suivant à la clôture (même transaction), jamais deux fois pour la même séance. Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000fe' as DeviceId;
let db: TestDb;
afterEach(async () => db.close());
let n = 0;
const ids = { next: () => (`40000000-0000-4000-8000-${String(++n).padStart(12, '0')}`) as Id };
const catalog = createExerciseCatalog([]);

async function loadProgram(program: StarterProgram) {
  const routine = programToRoutine(program, catalog, ids);
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(routine));
  return routine;
}
async function closeWith(routineId: string, dayId: string, sets: readonly { loadKg: number; reps: number }[], exerciseId: string) {
  const workouts = await db.data.repos.workouts();
  const w = await workouts.start({ source: 'routine', routineId, dayId });
  const own = w.sets.filter((s) => s.exerciseId === exerciseId);
  for (const [i, s] of own.entries()) {
    const value = sets[i];
    if (value) await workouts.validateSet(s.id, { loadKg: value.loadKg, reps: value.reps });
  }
  for (const s of w.sets.filter((x) => x.exerciseId !== exerciseId)) await workouts.validateSet(s.id, { loadKg: 20, reps: 5 }).catch(() => undefined);
  await db.data.transaction(async (r) => {
    await (await r.workouts()).close(w.id);
    return (await r.programMethods()).applyClosedWorkout(w.id);
  });
  return w;
}

describe('ProgramMethodRepository', () => {
  it('chargement : méthode sur la routine et chaque ligne à méthode, lue strictement', async () => {
    db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
    const routine = await loadProgram(stronglifts as unknown as StarterProgram);
    const tree = await (await db.data.repos.trainingRoutines()).get(routine.id);
    expect(tree?.progressionMethod).toBe('linear');
    const line = tree?.days[0]?.exercises[0];
    expect(readLineMethod(line?.methodPrescription)).toEqual({ method: { kind: 'linear', incrementKg: 2.5, amrapLastSet: false, failuresBeforeDeload: 3, deloadFactor: 0.9 }, unreadable: false });
  });

  it('save / states : identifiant naturel, création puis mise à jour, ligne publiée', async () => {
    db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
    const routine = await loadProgram(stronglifts as unknown as StarterProgram);
    const repo = await db.data.repos.programMethods();
    await repo.save(routine.id, startState({ exerciseId: 'squat-barbell', slot: 'linear' }, 60) ?? emptyMethodState('squat-barbell', 'linear'));
    await repo.save(routine.id, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 62.5, lastAction: 'increase' });
    expect((await repo.states(routine.id)).states).toEqual([{ ...emptyMethodState('squat-barbell', 'linear'), loadKg: 62.5, lastAction: 'increase' }]);
    const rows = await db.driver.select<{ row_id: string; field: string }>("SELECT row_id, field FROM sync_outbox WHERE table_name = 'program_method_state' ORDER BY seq");
    expect(rows[0]).toEqual({ row_id: `${routine.id}|linear|squat-barbell`, field: '*' });
  });

  it('valeur hors bornes reçue : ligne écartée et comptée, jamais un calcul faux', async () => {
    db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
    const routine = await loadProgram(stronglifts as unknown as StarterProgram);
    const repo = await db.data.repos.programMethods();
    await repo.save(routine.id, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 60 });
    await db.driver.execute("UPDATE program_method_state SET last_workout_id = NULL, slot = 'T9' WHERE routine_id = ?", [routine.id]);
    expect(await repo.states(routine.id)).toEqual({ states: [], unreadable: 1 });
  });

  it('StrongLifts : séance réussie à la clôture → +2,5 kg ; même séance appliquée une seule fois', async () => {
    db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
    const routine = await loadProgram(stronglifts as unknown as StarterProgram);
    const repo = await db.data.repos.programMethods();
    await repo.save(routine.id, startState({ exerciseId: 'squat-barbell', slot: 'linear' }, 60) as never);
    const dayA = routine.days[0]?.id as string;
    const w = await closeWith(routine.id, dayA, Array.from({ length: 5 }, () => ({ loadKg: 60, reps: 5 })), 'squat-barbell');
    const squat = (await repo.states(routine.id)).states.find((s) => s.exerciseId === 'squat-barbell');
    expect(squat).toMatchObject({ loadKg: 62.5, failures: 0, lastAction: 'increase', lastWorkoutId: w.id });
    expect(await db.data.transaction(async (r) => (await r.programMethods()).applyClosedWorkout(w.id))).toBe(0);
  });

  it('GZCLP : palier 2 (6 × 2) planifié au démarrage depuis l’état ; séance libre : rien', async () => {
    db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
    const routine = await loadProgram(gzclp as unknown as StarterProgram);
    await (await db.data.repos.programMethods()).save(routine.id, { ...emptyMethodState('squat-barbell', 'T1'), loadKg: 100, stage: 1 });
    const w = await (await db.data.repos.workouts()).start({ source: 'routine', routineId: routine.id, dayId: routine.days[0]?.id as string });
    const squat = w.sets.filter((s) => s.exerciseId === 'squat-barbell' && s.setKind === 'work');
    expect(squat.length).toBe(6);
    expect(squat.every((s) => s.targetRepsMin === 2 && s.targetRepsMax === 2)).toBe(true);
    const free = await (await db.data.repos.workouts()).start({ source: 'empty', name: 'Libre' }).catch(() => null);
    if (free) expect(await (await db.data.repos.programMethods()).applyClosedWorkout(free.id)).toBe(0);
  });
});
