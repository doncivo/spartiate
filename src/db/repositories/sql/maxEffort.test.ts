import { afterEach, describe, expect, it } from 'vitest';
import { maxEffortPlannedSets } from '../../../domain/training/maxEffort';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import type { Exercise } from '../../../domain/training/types';
import type { IsoDateTime } from '../../../domain/types';
import { prescribe } from '../../../domain/training/prescribe';
import { prescriptionInputOf } from '../../../domain/training/prescriptionInput';
import { BENCH, SALLE_COMPLETE, target } from '../../../../tests/fixtures/training/progression';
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
const W_ROW = u(12);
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
    expect(w.maxEffortExercises).toEqual(['squat-barbell']);
    expect(await db.driver.select('SELECT max_effort, max_effort_exercises FROM workout WHERE id = ?', [W_MAX])).toEqual([{ max_effort: 1, max_effort_exercises: '["squat-barbell"]' }]);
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
    expect(w).not.toHaveProperty('maxEffortExercises');
    expect(await db.driver.select('SELECT max_effort, max_effort_exercises FROM workout')).toEqual([{ max_effort: null, max_effort_exercises: null }]);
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

describe('D-1435 (Q-245 B) : seuls les exercices prévus recalent leur 1RM', () => {
  const ROW = 'row-barbell';
  const SETS: readonly (readonly [number, number])[] = [
    [50, 10],
    [60, 10],
    [60, 10],
  ];
  /** Rowing 3 × 60 kg × 10 d'habitude (1RM 80 kg), puis séance effort maximal du squat. */
  async function before(plan = PLAN): Promise<void> {
    db = await openBaseDb(DEVICE);
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(routine()));
    const r = await db.data.repos.workouts();
    const w = await r.start({ source: 'empty', id: W_ROW, name: 'Dos' });
    for (const s of (await r.addExercise(w.id, { exerciseId: ROW, exerciseName: 'Rowing barre', sets: 3, targetRepsMin: 8, targetRepsMax: 10 })).sets) await r.validateSet(s.id, { reps: 10, loadKg: 60 });
    await r.close(w.id);
    db.clock.advance(86_400_000);
    await workSession();
    await r.start({ source: 'routine', id: W_MAX, routineId: R, dayId: D1, maxEffortPlan: plan });
  }
  const close = (events: string[] = []) =>
    db.data.transaction(async (repos) => {
      await (await repos.workouts()).close(W_MAX);
      await (await repos.progression()).applyClosedWorkout(W_MAX, (e) => events.push(e));
    });
  const squatAmrap = async (reps: number): Promise<void> => {
    const r = await db.data.repos.workouts();
    const s = (await r.get(W_MAX))?.sets.find((x) => x.exerciseId === 'squat-barbell' && x.setKind === 'work');
    await r.validateSet(s?.id ?? '', { reps, loadKg: 85 });
  };
  const proposed = async (exerciseId: string) => {
    const p = await db.data.repos.progression();
    return prescribe(
      prescriptionInputOf({
        exerciseId,
        exercise: { ...BENCH, id: exerciseId, kind: 'compound', bodyweightFraction: null } as unknown as Exercise,
        context: { history: await p.history(exerciseId), reference: null, profile: null, lastPositionRank: null, bodyweightKg: null },
        equipment: SALLE_COMPLETE,
        target: target(8, 10, 3),
        now: new Date(db.clock.nowMs()).toISOString() as IsoDateTime,
        recovery: null,
        deload: false,
        positionRank: 1,
      }),
    );
  };

  it('exercice ajouté à la main : séance ordinaire pour lui, 1RM 80 kg et 60 kg proposés ; le squat prévu est recalé', async () => {
    await before();
    const r = await db.data.repos.workouts();
    const added = (await r.addExercise(W_MAX, { exerciseId: ROW, exerciseName: 'Rowing barre', sets: 3, targetRepsMin: 8, targetRepsMax: 10 })).sets.filter((s) => s.exerciseId === ROW);
    for (const [i, s] of added.entries()) await r.validateSet(s.id, { reps: SETS[i]?.[1] ?? 0, loadKg: SETS[i]?.[0] ?? 0 });
    await squatAmrap(6);
    const events: string[] = [];
    await close(events);
    db.clock.advance(86_400_000);
    const p = await db.data.repos.progression();
    expect((await p.history(ROW)).map((s) => [s.workoutId, s.maxEffort ?? false])).toEqual([
      [W_MAX, false],
      [W_ROW, false],
    ]);
    expect((await p.history('squat-barbell'))[0]).toMatchObject({ workoutId: W_MAX, maxEffort: true });
    expect(await p.maxEffortAnchor(ROW)).toBeNull();
    expect(await p.maxEffortAnchor('squat-barbell')).toEqual({ e1rmKg: 102, workoutId: W_MAX });
    const next = await proposed(ROW);
    expect(next.headline).not.toBe('max-effort');
    expect(next.reference?.e1rmKg).toBe(80);
    expect(next.sets[0]?.loadKg).toBe(60);
    expect(events).toEqual([]);
  });

  it('D-1442 : remplaçant testé : il prend la place du mouvement prévu et recale son 1RM ; le remplacé ne change pas', async () => {
    await before();
    const r = await db.data.repos.workouts();
    const w = await r.replaceExercise(W_MAX, 'squat-barbell', { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65, maxEffort: true });
    expect(w.maxEffortExercises).toEqual([ROW]);
    for (const s of w.sets.filter((x) => x.exerciseId === ROW)) await r.validateSet(s.id, { reps: 6, loadKg: 65 });
    await close();
    const p = await db.data.repos.progression();
    expect((await p.history(ROW))[0]).toMatchObject({ workoutId: W_MAX, maxEffort: true });
    expect(await p.maxEffortAnchor(ROW)).toEqual({ e1rmKg: 78, workoutId: W_MAX });
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
  });

  it('D-1442 : série au maximum déjà faite, séance ordinaire ou séance close : remplacement testé refusé, rien d’écrit', async () => {
    await before();
    const r = await db.data.repos.workouts();
    await r.addSet(W_MAX, 'squat-barbell');
    await squatAmrap(6);
    const swap = { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65, maxEffort: true } as const;
    await expect(r.replaceExercise(W_MAX, 'squat-barbell', swap)).rejects.toMatchObject({ code: 'invalid' });
    const open = await r.get(W_MAX);
    expect(open?.maxEffortExercises).toEqual(['squat-barbell']);
    expect(open?.sets.some((s) => s.exerciseId === ROW)).toBe(false);
    await close();
    await expect(r.replaceExercise(W_MAX, 'squat-barbell', swap)).rejects.toMatchObject({ code: 'invalid' });
    expect((await r.getClosed(W_MAX))?.maxEffortExercises).toEqual(['squat-barbell']);
  });

  it('remplaçant non testable, puis retour au squat : il retrouve sa place et son test', async () => {
    await before();
    const r = await db.data.repos.workouts();
    await r.replaceExercise(W_MAX, 'squat-barbell', { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65 });
    const back = await r.replaceExercise(W_MAX, ROW, { exerciseId: 'squat-barbell', exerciseName: 'Squat barre', targetLoadKg: 85, maxEffort: true });
    expect(back.maxEffortExercises).toEqual(['squat-barbell']);
    expect(back.sets.map((s) => [s.exerciseId, s.setKind, s.targetLoadKg, s.targetRepsMin, s.targetRepsMax])).toEqual([['squat-barbell', 'work', 85, 1, null]]);
    await squatAmrap(6);
    await close();
    expect(await (await db.data.repos.progression()).maxEffortAnchor('squat-barbell')).toEqual({ e1rmKg: 102, workoutId: W_MAX });
  });

  it('remplacement testé interrompu par une erreur d’écriture : la liste des mouvements testés ne change pas', async () => {
    await before();
    const r = await db.data.repos.workouts();
    await db.driver.execute("CREATE TRIGGER essai_panne BEFORE UPDATE ON workout_set BEGIN SELECT RAISE(ABORT, 'panne'); END");
    await expect(r.replaceExercise(W_MAX, 'squat-barbell', { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65, maxEffort: true })).rejects.toThrow();
    await db.driver.execute('DROP TRIGGER essai_panne');
    const open = await r.get(W_MAX);
    expect(open?.maxEffortExercises).toEqual(['squat-barbell']);
    expect(open?.sets.every((s) => s.exerciseId === 'squat-barbell')).toBe(true);
  });

  const PRESS = { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', targetLoadKg: null } as const;
  const SQUAT = { exerciseId: 'squat-barbell', exerciseName: 'Squat barre' } as const;
  const TWO = [...PLAN, ...maxEffortPlannedSets(ROW, 'Rowing barre', { warmup: [], amrap: { loadKg: 65, restSec: 180 } })];
  const workOf = async (exerciseId: string) => (await (await db.data.repos.workouts()).get(W_MAX))?.sets.filter((s) => s.exerciseId === exerciseId && s.setKind === 'work') ?? [];
  const stored = async () => (await db.driver.select<{ x: string }>('SELECT max_effort_exercises AS x FROM workout WHERE id = ?', [W_MAX]))[0]?.x;

  it.each([
    [
      'revenu sans test par « Remplacer »',
      async () => {
        const r = await db.data.repos.workouts();
        await r.replaceExercise(W_MAX, 'squat-barbell', PRESS);
        const w = await r.replaceExercise(W_MAX, PRESS.exerciseId, { ...SQUAT, targetLoadKg: null });
        // Ni « 1 répétition au moins, sans plafond » : la plage ordinaire de l'exercice.
        expect(w.sets.map((s) => [s.exerciseId, s.targetRepsMin, s.targetRepsMax])).toEqual([['squat-barbell', null, null]]);
      },
    ],
    [
      'retiré puis rajouté par « Ajouter »',
      async () => {
        const r = await db.data.repos.workouts();
        await r.removeExercise(W_MAX, 'squat-barbell');
        await r.addExercise(W_MAX, { ...SQUAT, sets: 1, targetRepsMin: 6, targetRepsMax: 10 });
      },
    ],
    [
      'remplacé puis rajouté par « Ajouter »',
      async () => {
        const r = await db.data.repos.workouts();
        await r.replaceExercise(W_MAX, 'squat-barbell', PRESS);
        await r.addExercise(W_MAX, { ...SQUAT, sets: 1, targetRepsMin: 6, targetRepsMax: 10 });
      },
    ],
  ])('seul mouvement prévu, %s : exercice ordinaire, aucun recalage, rien d’illisible', async (_label, back) => {
    await before();
    await back();
    const r = await db.data.repos.workouts();
    expect((await r.get(W_MAX))?.maxEffortExercises).toEqual([]);
    expect(await stored()).toBe('[]');
    for (const s of await workOf('squat-barbell')) await r.validateSet(s.id, { reps: 8, loadKg: 77.5 });
    const events: string[] = [];
    await close(events);
    expect(events).toEqual([]);
    db.clock.advance(86_400_000);
    const p = await db.data.repos.progression();
    const latest = (await p.history('squat-barbell', undefined, (e) => events.push(e)))[0];
    expect(latest?.workoutId).toBe(W_MAX);
    expect(latest).not.toHaveProperty('maxEffort');
    expect(latest).not.toHaveProperty('maxEffortUnknown');
    expect(events).toEqual([]);
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
    const next = await proposed('squat-barbell');
    expect(next.headline).not.toBe('max-effort');
    // La séance ordinaire du jour est la référence (complétée aux 3 séries de la cible).
    expect(next.reference).toMatchObject({ loadKg: 77.5, reps: [8, 8, 8] });
    expect((await r.getClosed(W_MAX))?.maxEffort).toBe(true);
  });

  it('deux mouvements, retour sans test de l’un : l’autre garde sa place et son recalage', async () => {
    await before(TWO);
    const r = await db.data.repos.workouts();
    await r.replaceExercise(W_MAX, 'squat-barbell', PRESS);
    expect((await r.replaceExercise(W_MAX, PRESS.exerciseId, { ...SQUAT, targetLoadKg: null })).maxEffortExercises).toEqual([ROW]);
    for (const s of await workOf(ROW)) await r.validateSet(s.id, { reps: 6, loadKg: 65 });
    await squatAmrap(6);
    await close();
    const p = await db.data.repos.progression();
    expect(await p.maxEffortAnchor(ROW)).toEqual({ e1rmKg: 78, workoutId: W_MAX });
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
  });

  it('deux mouvements, le squat revient à la place du rowing non fait : les deux restent prévus, le rowing peut revenir aussi', async () => {
    await before(TWO);
    const r = await db.data.repos.workouts();
    await r.replaceExercise(W_MAX, 'squat-barbell', PRESS);
    expect((await r.replaceExercise(W_MAX, ROW, { ...SQUAT, targetLoadKg: 85, maxEffort: true })).maxEffortExercises).toEqual(['squat-barbell', ROW]);
    const w = await r.replaceExercise(W_MAX, PRESS.exerciseId, { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65, maxEffort: true });
    expect(w.maxEffortExercises).toEqual(['squat-barbell', ROW]);
    expect(w.sets.filter((s) => s.setKind === 'work').map((s) => [s.exerciseId, s.targetLoadKg, s.targetRepsMin, s.targetRepsMax])).toEqual([
      [ROW, 65, 1, null],
      ['squat-barbell', 85, 1, null],
    ]);
  });

  it('deux mouvements, test du rowing fait puis squat revenu sur sa série ajoutée : les deux 1RM sont recalés', async () => {
    await before(TWO);
    const r = await db.data.repos.workouts();
    await r.replaceExercise(W_MAX, 'squat-barbell', PRESS);
    await r.validateSet((await workOf(ROW))[0]?.id ?? '', { reps: 6, loadKg: 65 });
    await r.addSet(W_MAX, ROW);
    expect((await r.replaceExercise(W_MAX, ROW, { ...SQUAT, targetLoadKg: 85, maxEffort: true })).maxEffortExercises).toEqual(['squat-barbell', ROW]);
    await squatAmrap(6);
    await close();
    const p = await db.data.repos.progression();
    expect(await p.maxEffortAnchor(ROW)).toEqual({ e1rmKg: 78, workoutId: W_MAX });
    expect(await p.maxEffortAnchor('squat-barbell')).toEqual({ e1rmKg: 102, workoutId: W_MAX });
  });

  it('remplaçant non testable (D-1442) : il compte comme en séance ordinaire, le remplacé ne change pas', async () => {
    await before();
    const r = await db.data.repos.workouts();
    const w = await r.replaceExercise(W_MAX, 'squat-barbell', { exerciseId: ROW, exerciseName: 'Rowing barre', targetLoadKg: 65 });
    expect(w.maxEffortExercises).toEqual(['squat-barbell']);
    for (const s of w.sets.filter((x) => x.exerciseId === ROW)) await r.validateSet(s.id, { reps: 10, loadKg: 65 });
    await close();
    const p = await db.data.repos.progression();
    expect((await p.history(ROW))[0]).not.toHaveProperty('maxEffort');
    expect(await p.maxEffortAnchor(ROW)).toBeNull();
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
  });

  it.each([
    ['nulle', null],
    ['JSON illisible', '["squat-barbell"'],
    ['autre forme', '{"squat-barbell":true}'],
    ['élément qui n\'est pas un identifiant', '["squat-barbell",3]'],
  ])('liste %s : jamais de plantage ni de recalage, signalée', async (_label, text) => {
    await before();
    await squatAmrap(6);
    await db.driver.execute('UPDATE workout SET max_effort_exercises = ? WHERE id = ?', [text, W_MAX]);
    const events: string[] = [];
    await close(events);
    expect(events).toEqual(['max-effort-exercises-unreadable']);
    const p = await db.data.repos.progression();
    const read: string[] = [];
    const history = await p.history('squat-barbell', undefined, (e) => read.push(e));
    expect(history.map((s) => [s.workoutId, s.maxEffort ?? false])).toEqual([
      [W_MAX, false],
      [W_WORK, false],
    ]);
    expect(read).toEqual(['max-effort-exercises-unreadable']);
    expect(history[0]).toMatchObject({ maxEffortUnknown: true });
    expect(await p.maxEffortAnchor('squat-barbell')).toBeNull();
    expect(await (await db.data.repos.workouts()).getClosed(W_MAX)).toMatchObject({ maxEffort: true });
  });

  it('suppression puis rétablissement de la séance close : la liste revient avec elle, le squat est recalé de nouveau', async () => {
    await before();
    await squatAmrap(6);
    await close();
    const r = await db.data.repos.workouts();
    await r.deleteClosed(W_MAX);
    const p = await db.data.repos.progression();
    expect((await p.history('squat-barbell')).map((s) => s.workoutId)).toEqual([W_WORK]);
    await db.driver.execute('UPDATE workout_set SET deleted_at = NULL WHERE workout_id = ?', [W_MAX]);
    await db.driver.execute('UPDATE workout SET deleted_at = NULL WHERE id = ?', [W_MAX]);
    expect((await p.history('squat-barbell'))[0]).toMatchObject({ workoutId: W_MAX, maxEffort: true });
    expect((await r.getClosed(W_MAX))?.maxEffortExercises).toEqual(['squat-barbell']);
  });
});
