import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { DEFAULT_GENERATION_CONFIG } from '../../../../src/domain/training/config';
import { prescribe } from '../../../../src/domain/training/prescribe';
import { prescriptionInputOf } from '../../../../src/domain/training/prescriptionInput';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { BENCH, SALLE_COMPLETE, target } from '../../../fixtures/training/progression';
import { createMesocycleSpec } from '../../../../src/domain/training/mesocycle';
import type { Exercise } from '../../../../src/domain/training/types';
import type { IsoDateTime, LocalDate } from '../../../../src/domain/types';
import { createSimDevice, pair, setupFirst, syncFolders, selectSimSchema, warmSimDevices, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * MAX-0340 (D-1245, D-1248, D-26) : à deux bases, le refus publié sur le cycle (`mesocycle.max_effort_ignored_block`) et le repère du 1RM
 * (`progression_profile.max_effort_1rm_kg`, `max_effort_workout_id`) arrivent sur l'autre appareil ; un appareil resté au schéma 28 garde les champs
 * dans `sync_unknown` et les réintègre après sa mise à jour (non-régression : rien ne disparaît). Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb340';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa340';
const ROUTINE = '5c1d0e2f-0000-4000-8000-000000000341';
const DAY = '5c1d0e2f-0000-4000-8000-000000000342';
const LINE = '5c1d0e2f-0000-4000-8000-000000000343';
const W_MAX = '5c1d0e2f-0000-4000-8000-000000000344';

selectSimSchema('i0');
let devices: SimDevice[] = [];
beforeAll(async () => {
  await warmSimDevices();
}, 120_000);
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
async function two(bSchema: SimSchema = 'i0'): Promise<{ a: SimDevice; b: SimDevice }> {
  const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
  const b = await createSimDevice(B_ID, { name: 'iPhone', schema: bSchema, clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await setupFirst(a);
  await a.cycle();
  await pair(a, b);
  await b.cycle();
  syncFolders(devices);
  await a.cycle();
  return { a, b };
}
async function roundTrip(times = 2): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    for (const d of devices) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(devices);
  }
}
/** Cycle de 4 semaines suivi sur `a` (sans refus : appareil au schéma 30, colonne absente). */
async function cycleOn(a: SimDevice): Promise<string> {
  await a.data.transaction(async (r) =>
    (await r.trainingRoutines()).create({
      id: ROUTINE,
      name: 'Haut / Bas',
      mode: 'programme',
      days: [{ id: DAY, name: 'Haut A', dayOrder: 1, exercises: [{ id: LINE, exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
    }),
  );
  const spec = createMesocycleSpec({ routineId: ROUTINE, startDate: '2026-09-01' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  return (await a.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }))).id;
}
/** Cycle de 4 semaines suivi sur A, refus de la séance effort maximal du bloc 0. */
async function ignoredOn(a: SimDevice): Promise<string> {
  const startedId = await cycleOn(a);
  await a.data.transaction(async (r) => {
    const repo = await r.mesocycles();
    const rec = await repo.get(startedId);
    if (rec === null) throw new Error('cycle');
    await repo.save(rec.id, { ...rec, maxEffortIgnoredBlock: 0 });
  });
  return startedId;
}
const anchorOn = (d: SimDevice) => d.data.transaction(async (r) => (await r.progression()).saveMaxEffortAnchor('bench-press-barbell', { e1rmKg: 102, workoutId: W_MAX }));
const anchorRow = (d: SimDevice) => d.driver.select("SELECT max_effort_1rm_kg, max_effort_workout_id FROM progression_profile WHERE exercise_id = 'bench-press-barbell'");

describe('MAX-0340 : refus et repère du 1RM à deux bases', () => {
  it('refus du cycle et repère publiés : reçus par l’autre appareil, aucune ligne de côté, aucun conflit', async () => {
    const { a, b } = await two();
    const id = await ignoredOn(a);
    await anchorOn(a);
    await roundTrip(2);
    expect(await b.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await anchorRow(b)).toEqual([{ max_effort_1rm_kg: 102, max_effort_workout_id: W_MAX }]);
    expect((await (await b.data.repos.progression()).maxEffortAnchor('bench-press-barbell'))?.e1rmKg).toBe(102);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    expect((await b.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n).toBe(0);
  });

  it('appareil resté au schéma 28 : champs gardés dans sync_unknown, réintégrés après sa mise à jour', async () => {
    const { a, b } = await two('v28');
    const id = await ignoredOn(a);
    await anchorOn(a);
    await roundTrip(3);
    expect(await b.driver.select('SELECT routine_id FROM mesocycle WHERE id = ?', [id])).toEqual([{ routine_id: ROUTINE }]);
    const unknown = (await b.driver.select<{ t: string; field: string }>("SELECT table_name AS t, field FROM sync_unknown WHERE field LIKE 'max_effort%' ORDER BY t, field")).map((r) => `${r.t}.${r.field}`);
    expect(unknown).toEqual(['mesocycle.max_effort_ignored_block', 'progression_profile.max_effort_1rm_kg', 'progression_profile.max_effort_workout_id']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await b.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await anchorRow(b)).toEqual([{ max_effort_1rm_kg: 102, max_effort_workout_id: W_MAX }]);
    expect(await b.driver.select("SELECT 1 FROM sync_unknown WHERE field LIKE 'max_effort%'")).toEqual([]);
  });
});

/** Séance close sur `d` : séance effort maximal du jour (A, schéma courant) ou séance libre (appareil en retard). */
async function closedOn(d: SimDevice, id: string, maxEffort: boolean): Promise<void> {
  await d.data.transaction(async (r) => {
    const repo = await r.workouts();
    const w = maxEffort
      ? await repo.start({ source: 'routine', id, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] })
      : await repo.start({ source: 'empty', id, name: 'Séance' });
    const set = maxEffort ? w.sets[0] : (await repo.addExercise(id, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 1, targetRepsMin: 8, targetRepsMax: 10 })).sets[0];
    if (set === undefined) throw new Error('série');
    await repo.validateSet(set.id, { reps: 10, loadKg: 85 });
    await repo.close(id);
  });
}
const workoutRow = (d: SimDevice, id: string) => d.driver.select('SELECT ended_at IS NOT NULL AS closed, max_effort, max_effort_exercises AS planned FROM workout WHERE id = ?', [id]);
const parked = async (d: SimDevice, table: string) => (await d.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_parked WHERE table_name = ?', [table]))[0]?.n ?? 0;
/** D-1435 : exercices prévus par le test, publiés avec la séance close. */
const PLANNED = '["bench-press-barbell"]';
const W_OLD = '5c1d0e2f-0000-4000-8000-000000000345';
const M_OLD = '5c1d0e2f-0000-4000-8000-000000000346';

describe('MAX-0340 (relecture sync-icloud, D-26) : appareil au schéma 30 (0.34.4 publiée)', () => {
  it('reçoit des lignes sv 31 : champs gardés dans sync_unknown, réintégrés après sa mise à jour, puis republiés par lui', async () => {
    const { a, b } = await two('v30');
    const id = await ignoredOn(a);
    await anchorOn(a);
    await roundTrip(3);
    expect(await b.driver.select('SELECT routine_id FROM mesocycle WHERE id = ?', [id])).toEqual([{ routine_id: ROUTINE }]);
    const unknown = (await b.driver.select<{ t: string; field: string }>("SELECT table_name AS t, field FROM sync_unknown WHERE field LIKE 'max_effort%' ORDER BY t, field")).map((r) => `${r.t}.${r.field}`);
    expect(unknown).toEqual(['mesocycle.max_effort_ignored_block', 'progression_profile.max_effort_1rm_kg', 'progression_profile.max_effort_workout_id']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await b.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await anchorRow(b)).toEqual([{ max_effort_1rm_kg: 102, max_effort_workout_id: W_MAX }]);
    expect(await b.driver.select("SELECT 1 FROM sync_unknown WHERE field LIKE 'max_effort%'")).toEqual([]);
    // Republication : le repère changé par l'appareil mis à jour revient sur A, le refus du cycle reste.
    b.clock.advance(60_000);
    await b.data.transaction(async (r) => (await r.progression()).saveMaxEffortAnchor('bench-press-barbell', { e1rmKg: 105, workoutId: W_MAX }));
    await roundTrip(3);
    expect(await anchorRow(a)).toEqual([{ max_effort_1rm_kg: 105, max_effort_workout_id: W_MAX }]);
    expect(await a.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect((await a.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n).toBe(0);
  });

  it('séance effort maximal close reçue : workout.max_effort gardé dans sync_unknown, réintégré après la mise à jour', async () => {
    const { a, b } = await two('v30');
    await ignoredOn(a);
    await closedOn(a, W_MAX, true);
    await roundTrip(3);
    expect(await workoutRow(a, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
    expect(await b.driver.select('SELECT ended_at IS NOT NULL AS closed FROM workout WHERE id = ?', [W_MAX])).toEqual([{ closed: 1 }]);
    expect((await b.driver.select<{ field: string }>("SELECT field FROM sync_unknown WHERE table_name = 'workout' ORDER BY field")).map((r) => r.field)).toEqual(['max_effort', 'max_effort_exercises']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
    expect(await b.driver.select("SELECT 1 FROM sync_unknown WHERE table_name = 'workout'")).toEqual([]);
  });

  it('séance effort maximal dont plus aucun mouvement n’est testé (« [] ») : gardée dans sync_unknown, réintégrée telle quelle, exercice ordinaire', async () => {
    const { a, b } = await two('v30');
    await cycleOn(a);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      await repo.start({ source: 'routine', id: W_MAX, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: BENCH.id, exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] });
      await repo.removeExercise(W_MAX, BENCH.id);
      const set = (await repo.addExercise(W_MAX, { exerciseId: BENCH.id, exerciseName: 'Développé couché', sets: 1, targetRepsMin: 6, targetRepsMax: 10 })).sets[0];
      await repo.validateSet(set?.id ?? '', { reps: 8, loadKg: 60 });
      await repo.close(W_MAX);
    });
    await roundTrip(3);
    expect((await b.driver.select<{ field: string }>("SELECT field FROM sync_unknown WHERE table_name = 'workout' ORDER BY field")).map((r) => r.field)).toEqual(['max_effort', 'max_effort_exercises']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: '[]' }]);
    expect(await b.driver.select("SELECT 1 FROM sync_unknown WHERE table_name = 'workout'")).toEqual([]);
    const events: string[] = [];
    const history = await (await b.data.repos.progression()).history(BENCH.id, undefined, (e) => events.push(e));
    expect(history.map((s) => [s.workoutId, s.maxEffort ?? false, s.maxEffortUnknown ?? false])).toEqual([[W_MAX, false, false]]);
    expect(events).toEqual([]);
  });

  it('séance close et cycle créés au schéma 30 : mis de côté chez l’appareil à jour, puis republiés entiers après la migration', async () => {
    const { a, b } = await two('v30');
    // Cycle écrit comme la 0.34.4 l'écrit (colonnes du schéma 30, déclencheurs de capture de sa base) : le dépôt courant connaît la 0031.
    await b.data.transaction(async (r) =>
      (await r.trainingRoutines()).create({ id: ROUTINE, name: 'Haut / Bas', mode: 'programme', days: [{ id: DAY, name: 'Haut A', dayOrder: 1, exercises: [{ id: LINE, exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }] }),
    );
    const id = M_OLD;
    const at = new Date(b.clock.nowMs()).toISOString();
    await b.driver.execute(
      `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, next_weeks, ramp_up, created_at, updated_at, device_id, hlc)
       VALUES (?, ?, '2026-09-01', 4, 0, NULL, 1, 0, 0, '[]', 'active', NULL, NULL, NULL, NULL, ?, ?, ?, ?)`,
      [id, ROUTINE, at, at, b.id, b.hlc.now()],
    );
    // Séance ouverte écrite comme la 0.34.4 (sans `max_effort`), puis remplie et close par les dépôts.
    await b.driver.execute(
      `INSERT INTO workout (id, routine_id, routine_day_id, name, started_at, ended_at, source, copied_from_workout_id, created_at, updated_at, device_id, hlc)
       VALUES (?, NULL, NULL, 'Séance', ?, NULL, 'empty', NULL, ?, ?, ?, ?)`,
      [W_OLD, at, at, at, b.id, b.hlc.now()],
    );
    await b.data.transaction(async (r) => {
      const repo = await r.workouts();
      const set = (await repo.addExercise(W_OLD, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 1, targetRepsMin: 8, targetRepsMax: 10 })).sets[0];
      if (set === undefined) throw new Error('série');
      await repo.validateSet(set.id, { reps: 10, loadKg: 85 });
      await repo.close(W_OLD);
    });
    await roundTrip(3);
    expect(await a.driver.select('SELECT 1 FROM mesocycle WHERE id = ?', [id])).toEqual([]);
    expect(await a.driver.select('SELECT 1 FROM workout WHERE id = ?', [W_OLD])).toEqual([]);
    expect(await parked(a, 'mesocycle')).toBeGreaterThan(0);
    expect(await parked(a, 'workout')).toBeGreaterThan(0);
    await b.upgradeSchema('i0');
    await roundTrip(4);
    expect(await a.driver.select('SELECT routine_id, max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ routine_id: ROUTINE, max_effort_ignored_block: null }]);
    expect(await workoutRow(a, W_OLD)).toEqual([{ closed: 1, max_effort: null, planned: null }]);
    expect(await a.driver.select('SELECT COUNT(*) AS n FROM workout_set WHERE workout_id = ?', [W_OLD])).toEqual([{ n: 1 }]);
  });
});

/** Semaine 1 proposée sur `d` : historique et profil lus dans SA base, comme la séance. */
async function weekOneOn(d: SimDevice) {
  const repo = await d.data.repos.progression();
  const [history, profile] = await Promise.all([repo.history(BENCH.id), repo.getProfile(BENCH.id)]);
  return prescribe(
    prescriptionInputOf({
      exerciseId: BENCH.id,
      exercise: { ...BENCH, kind: 'compound', bodyweightFraction: null } as unknown as Exercise,
      context: { history, reference: null, profile, lastPositionRank: null, bodyweightKg: null },
      equipment: SALLE_COMPLETE,
      target: target(6, 10),
      now: new Date(d.clock.nowMs()).toISOString() as IsoDateTime,
      recovery: null,
      deload: false,
      positionRank: 1,
    }),
  );
}
/** Séance ordinaire (85 × 10), puis séance effort maximal (85 × 10), repère écrit à la clôture. */
async function maxOn(d: SimDevice): Promise<void> {
  await cycleOn(d);
  await closedOn(d, W_OLD, false);
  d.clock.advance(86_400_000);
  await closedOn(d, W_MAX, true);
  await d.data.transaction(async (r) => (await r.progression()).applyClosedWorkout(W_MAX));
}

describe('MAX-0340 (D-1343) : la semaine 1 lit le recalage dans l’historique, sur les deux appareils', () => {
  it('repère nul plus récent (profil créé hors ligne par l’autre appareil) : même proposition sur les deux', async () => {
    const { a, b } = await two();
    await maxOn(a);
    // Même jour que A, une minute plus tard : B, hors ligne, crée son profil de l’exercice sans repère.
    b.clock.advance(86_400_000 + 60_000);
    await b.data.transaction(async (r) => (await r.progression()).saveProfile({ exerciseId: BENCH.id, estimated1rmKg: 100, confidence: 0.5, lastEasyRecalibrationAt: null, engineVersion: 7 }));
    a.clock.advance(120_000);
    await roundTrip(3);
    expect(await anchorRow(a)).toEqual(await anchorRow(b));
    const [onA, onB] = [await weekOneOn(a), await weekOneOn(b)];
    expect(onA.headline).toBe('max-effort');
    expect(onB.headline).toBe('max-effort');
    expect(onB.sets).toEqual(onA.sets);
  });

  it('instantané : appareil arrivé après la clôture, même séance marquée, même repère, même proposition', async () => {
    const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
    devices = [a];
    await setupFirst(a);
    await maxOn(a);
    expect((await a.cycle()).phase).toBe('idle');
    const b = await createSimDevice(B_ID, { name: 'iPhone', schema: 'i0', clock: createManualClock(a.clock.nowMs()) });
    devices = [a, b];
    let batches = 0;
    setSnapshotTestHooks({ beforeBatch: () => void (batches += 1) });
    await pair(a, b);
    await b.cycle();
    setSnapshotTestHooks({});
    expect(batches).toBeGreaterThan(0);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
    expect(await anchorRow(b)).toEqual(await anchorRow(a));
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    const proposed = await weekOneOn(b);
    expect(proposed.headline).toBe('max-effort');
    expect(proposed.sets).toEqual((await weekOneOn(a)).sets);
  });
});

describe('MAX-0340 (D-1435) : exercices prévus à deux bases', () => {
  const marks = async (d: SimDevice) => (await (await d.data.repos.progression()).history(BENCH.id)).map((s) => [s.workoutId, s.maxEffort ?? false]);

  it('séance ouverte : rien de publié ; close : liste reçue telle quelle, mêmes exercices recalés, aucun conflit', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await a.data.transaction(async (r) => (await r.workouts()).start({ source: 'routine', id: W_MAX, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: BENCH.id, exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] }));
    await roundTrip(2);
    expect(await workoutRow(b, W_MAX)).toEqual([]);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      const added = (await repo.addExercise(W_MAX, { exerciseId: 'row-barbell', exerciseName: 'Rowing barre', sets: 1, targetRepsMin: 8, targetRepsMax: 10 })).sets;
      for (const s of added) await repo.validateSet(s.id, { reps: 10, loadKg: s.exerciseId === BENCH.id ? 85 : 60 });
      await repo.close(W_MAX);
    });
    await roundTrip(2);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
    expect(await marks(b)).toEqual([[W_MAX, true]]);
    expect((await (await b.data.repos.progression()).history('row-barbell')).map((s) => s.maxEffort ?? false)).toEqual([false]);
    expect((await b.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n).toBe(0);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
  });

  it('suppression puis rétablissement : la liste revient sur les deux appareils', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await closedOn(a, W_MAX, true);
    await roundTrip(2);
    a.clock.advance(60_000);
    await a.data.transaction(async (r) => (await r.workouts()).deleteClosed(W_MAX));
    await roundTrip(2);
    expect(await marks(b)).toEqual([]);
    a.clock.advance(60_000);
    // La séance se supprime avec ses séries : elle se rétablit avec elles.
    const back = [new Date(a.clock.nowMs()).toISOString(), a.id, a.hlc.now(), W_MAX];
    await a.driver.execute('UPDATE workout SET deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', back);
    await a.driver.execute('UPDATE workout_set SET deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE workout_id = ?', back);
    await roundTrip(2);
    for (const d of [a, b]) {
      expect(await workoutRow(d, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
      expect(await marks(d)).toEqual([[W_MAX, true]]);
    }
  });

  const repsOf = (d: SimDevice) => d.driver.select('SELECT reps FROM workout_set WHERE workout_id = ? AND set_kind = ?', [W_MAX, 'work']);
  const correct = async (d: SimDevice, reps: number): Promise<void> => {
    d.clock.advance(60_000);
    await d.data.transaction(async (r) => {
      const repo = await r.workouts();
      const set = (await repo.getClosed(W_MAX))?.sets.find((s) => s.setKind === 'work');
      await repo.correctSet(set?.id ?? '', { reps });
    });
  };

  it('séance marquée corrigée après clôture : la correction passe, la liste reste', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await closedOn(a, W_MAX, true);
    await roundTrip(2);
    await correct(a, 8);
    await roundTrip(2);
    await correct(b, 7);
    await roundTrip(2);
    for (const d of [a, b]) {
      expect(await repsOf(d)).toEqual([{ reps: 7 }]);
      expect(await workoutRow(d, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
      expect(await marks(d)).toEqual([[W_MAX, true]]);
    }
  });

  it('corrigée puis supprimée depuis un appareil au schéma 30, mis à jour ensuite : liste intacte sur les deux', async () => {
    const { a, b } = await two('v30');
    await cycleOn(a);
    await closedOn(a, W_MAX, true);
    await roundTrip(3);
    await correct(b, 7);
    await roundTrip(3);
    expect(await repsOf(a)).toEqual([{ reps: 7 }]);
    expect(await workoutRow(a, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
    b.clock.advance(60_000);
    await b.data.transaction(async (r) => (await r.workouts()).deleteClosed(W_MAX));
    await roundTrip(3);
    expect(await marks(a)).toEqual([]);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    for (const d of [a, b]) {
      expect(await workoutRow(d, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: PLANNED }]);
      expect(await marks(d)).toEqual([]);
    }
  });

  it('D-1442 : remplaçant inscrit pendant la séance ouverte : rien avant la clôture, puis la liste finale sur l’autre appareil', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await closedOn(a, W_OLD, false);
    a.clock.advance(60_000);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      await repo.start({ source: 'routine', id: W_MAX, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: BENCH.id, exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] });
      await repo.replaceExercise(W_MAX, BENCH.id, { exerciseId: 'row-barbell', exerciseName: 'Rowing barre', targetLoadKg: 65, maxEffort: true });
    });
    await roundTrip(2);
    expect(await workoutRow(b, W_MAX)).toEqual([]);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      for (const s of (await repo.get(W_MAX))?.sets ?? []) await repo.validateSet(s.id, { reps: 6, loadKg: 65 });
      await repo.close(W_MAX);
    });
    await roundTrip(2);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: '["row-barbell"]' }]);
    expect((await (await b.data.repos.progression()).history('row-barbell')).map((s) => s.maxEffort ?? false)).toEqual([true]);
  });

  it('plus aucun mouvement testé (« [] ») : publié tel quel, lu sur l’autre appareil comme une séance ordinaire pour l’exercice', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      await repo.start({ source: 'routine', id: W_MAX, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: BENCH.id, exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] });
      await repo.removeExercise(W_MAX, BENCH.id);
      const w = await repo.addExercise(W_MAX, { exerciseId: BENCH.id, exerciseName: 'Développé couché', sets: 1, targetRepsMin: 6, targetRepsMax: 10 });
      await repo.validateSet(w.sets[0]?.id ?? '', { reps: 8, loadKg: 60 });
      await repo.close(W_MAX);
    });
    await roundTrip(2);
    for (const d of [a, b]) {
      expect(await workoutRow(d, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: '[]' }]);
      const events: string[] = [];
      const history = await (await d.data.repos.progression()).history(BENCH.id, undefined, (e) => events.push(e));
      expect(history.map((s) => [s.workoutId, s.maxEffort ?? false, s.maxEffortUnknown ?? false])).toEqual([[W_MAX, false, false]]);
      expect(events).toEqual([]);
      expect(await d.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    }
  });

  it('liste illisible publiée : la séance arrive entière, aucun recalage inventé, aucune ligne de côté', async () => {
    const { a, b } = await two();
    await cycleOn(a);
    await a.data.transaction(async (r) => {
      const repo = await r.workouts();
      const w = await repo.start({ source: 'routine', id: W_MAX, routineId: ROUTINE, dayId: DAY, maxEffortPlan: [{ exerciseId: BENCH.id, exerciseName: 'Développé couché', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] });
      await repo.validateSet(w.sets[0]?.id ?? '', { reps: 10, loadKg: 85 });
    });
    await a.driver.execute('UPDATE workout SET max_effort_exercises = ? WHERE id = ?', ['["bench', W_MAX]);
    await a.data.transaction(async (r) => (await r.workouts()).close(W_MAX));
    await roundTrip(2);
    expect(await workoutRow(b, W_MAX)).toEqual([{ closed: 1, max_effort: 1, planned: '["bench' }]);
    expect(await marks(b)).toEqual([[W_MAX, false]]);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
  });
});
