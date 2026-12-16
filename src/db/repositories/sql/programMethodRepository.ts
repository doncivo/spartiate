import type { WriteStamper } from '../../../domain/hlc';
import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import {
  closeExerciseMethods,
  emptyMethodState,
  METHOD_SLOTS,
  methodStateId,
  readLineMethod,
  wendlerRoutineWeek,
  type MethodAction,
  type MethodLineInput,
  type MethodSlot,
  type MethodState,
} from '../../../domain/training/methodEngine';
import type { SqlExecutor, SqlRow } from '../../driver';
import { RepositoryError } from '../common';
import type { ProgramMethodRepository } from '../programMethodRepository';

export interface StateRow extends SqlRow {
  readonly id: string;
  readonly routine_id: string;
  readonly exercise_id: string;
  readonly slot: string;
  readonly load_kg: number | null;
  readonly tm_kg: number | null;
  readonly stage: number;
  readonly failures: number;
  readonly anchor_kg: number | null;
  readonly weeks_done: number;
  readonly retest: number;
  readonly bump: number;
  readonly last_action: string | null;
  readonly last_workout_id: string | null;
  readonly deleted_at: string | null;
}

const ACTIONS: readonly MethodAction[] = ['start', 'increase', 'hold', 'deload', 'next-stage', 'retest-5rm', 'restart', 'week', 'cycle'];
const positiveOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0);
const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** Ligne lue strictement : une valeur hors bornes (reçue d'un autre appareil) rend null, jamais un calcul faux. */
export function rowToMethodState(row: StateRow): MethodState | null {
  const slot = row.slot as MethodSlot;
  if (!METHOD_SLOTS.includes(slot) || row.id !== methodStateId(row.routine_id, row.exercise_id, slot)) return null;
  if (!positiveOrNull(row.load_kg) || !positiveOrNull(row.tm_kg) || !positiveOrNull(row.anchor_kg)) return null;
  if (!count(row.stage, 20) || !count(row.failures, 100) || !count(row.weeks_done, 100000) || (row.retest !== 0 && row.retest !== 1) || (row.bump !== 0 && row.bump !== 1)) return null;
  const action = row.last_action === null ? null : ACTIONS.includes(row.last_action as MethodAction) ? (row.last_action as MethodAction) : null;
  return {
    exerciseId: row.exercise_id,
    slot,
    loadKg: row.load_kg,
    tmKg: row.tm_kg,
    stage: row.stage,
    failures: row.failures,
    anchorKg: row.anchor_kg,
    weeksDone: row.weeks_done,
    retest: row.retest === 1,
    bump: row.bump === 1,
    lastAction: action,
    lastWorkoutId: row.last_workout_id,
  };
}

interface LineRow extends SqlRow {
  readonly exercise_id: string;
  readonly sets: number;
  readonly rep_min: number;
  readonly rep_max: number;
  readonly position: number;
  readonly method_prescription: string | null;
}
interface SetRow extends SqlRow {
  readonly exercise_id: string;
  readonly set_kind: string;
  readonly done: number;
  readonly reps: number | null;
  readonly load_kg: number | null;
}

/** En-têtes des prescriptions réduites (décharge, inactivité, récupération basse) : la séance ne fait ni réussite ni échec. */
const REDUCED_HEADLINES = new Set(['deload', 'inactivity', 'recovery-low']);

export function createProgramMethodRepository(db: SqlExecutor, stamper: WriteStamper): ProgramMethodRepository {
  const readStates = async (routineId: string): Promise<{ states: MethodState[]; unreadable: number }> => {
    const rows = await db.select<StateRow>('SELECT * FROM program_method_state WHERE routine_id = ? AND deleted_at IS NULL ORDER BY id', [routineId]);
    const states: MethodState[] = [];
    let unreadable = 0;
    for (const row of rows) {
      const s = rowToMethodState(row);
      if (s === null) unreadable += 1;
      else states.push(s);
    }
    return { states, unreadable };
  };

  const save = async (routineId: string, state: MethodState): Promise<void> => {
    const id = methodStateId(routineId, state.exerciseId, state.slot);
    if (!positiveOrNull(state.loadKg) || !positiveOrNull(state.tmKg) || !positiveOrNull(state.anchorKg) || !count(state.stage, 20) || !count(state.failures, 100) || !count(state.weeksDone, 100000)) {
      throw new RepositoryError('invalid', 'program_method_state', id);
    }
    const values = [state.loadKg, state.tmKg, state.stage, state.failures, state.anchorKg, state.weeksDone, state.retest ? 1 : 0, state.bump ? 1 : 0, state.lastAction, state.lastWorkoutId];
    const stamp = stamper.next();
    const existing = (await db.select<{ id: string } & SqlRow>('SELECT id FROM program_method_state WHERE id = ?', [id]))[0];
    if (existing) {
      await db.execute(
        `UPDATE program_method_state SET load_kg = ?, tm_kg = ?, stage = ?, failures = ?, anchor_kg = ?, weeks_done = ?, retest = ?, bump = ?, last_action = ?, last_workout_id = ?,
           deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
        [...values, stamp.at, stamp.deviceId, stamp.hlc, id],
      );
      return;
    }
    await db.execute(
      `INSERT INTO program_method_state (id, routine_id, exercise_id, slot, load_kg, tm_kg, stage, failures, anchor_kg, weeks_done, retest, bump, last_action, last_workout_id, created_at, updated_at, device_id, hlc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, routineId, state.exerciseId, state.slot, ...values, stamp.at, stamp.at, stamp.deviceId, stamp.hlc],
    );
  };

  return {
    states: readStates,
    save,

    async applyClosedWorkout(workoutId) {
      const workout = (await db.select<{ routine_id: string | null; routine_day_id: string | null; ended_at: string | null } & SqlRow>('SELECT routine_id, routine_day_id, ended_at FROM workout WHERE id = ? AND deleted_at IS NULL', [workoutId]))[0];
      if (!workout || workout.ended_at === null || workout.routine_id === null || workout.routine_day_id === null) return 0;
      const routineId = workout.routine_id;
      const lineRows = await db.select<LineRow>(
        'SELECT exercise_id, sets, rep_min, rep_max, position, method_prescription FROM routine_exercise WHERE routine_day_id = ? AND deleted_at IS NULL AND method_prescription IS NOT NULL ORDER BY position, id',
        [workout.routine_day_id],
      );
      // Ligne illisible : ignorée ici (double progression), l'écran de la routine le dit.
      const lines = lineRows.flatMap((l) => {
        const read = readLineMethod(l.method_prescription);
        return read.method === null ? [] : [{ exerciseId: l.exercise_id, line: { method: read.method, sets: l.sets, repMin: l.rep_min, repMax: l.rep_max } satisfies MethodLineInput }];
      });
      if (lines.length === 0) return 0;
      const { states } = await readStates(routineId);
      // Semaine du 5/3/1 AVANT la séance : tous les mouvements principaux de la routine (tous ses jours).
      const allMain = await db.select<{ exercise_id: string; method_prescription: string } & SqlRow>(
        `SELECT exercise_id, method_prescription FROM routine_exercise WHERE deleted_at IS NULL AND method_prescription IS NOT NULL
           AND routine_day_id IN (SELECT id FROM routine_day WHERE routine_id = ? AND deleted_at IS NULL)`,
        [routineId],
      );
      const mainIds = new Set(allMain.filter((l) => readLineMethod(l.method_prescription).method?.kind === 'wendler-main').map((l) => l.exercise_id));
      const routineWeek = wendlerRoutineWeek(states.filter((s) => s.slot === 'tm' && mainIds.has(s.exerciseId)).concat([...mainIds].filter((id) => !states.some((s) => s.slot === 'tm' && s.exerciseId === id)).map((id) => emptyMethodState(id, 'tm'))));
      const sets = await db.select<SetRow>(
        "SELECT exercise_id, set_kind, done, reps, load_kg FROM workout_set WHERE workout_id = ? AND deleted_at IS NULL AND set_kind = 'work' ORDER BY position, id",
        [workoutId],
      );
      const decisions = await db.select<{ exercise_id: string; prescription: string } & SqlRow>(
        'SELECT exercise_id, prescription FROM recommendation_decision WHERE workout_id = ? AND deleted_at IS NULL ORDER BY decided_at DESC, id DESC',
        [workoutId],
      );
      const reduced = new Set<string>();
      const seen = new Set<string>();
      for (const d of decisions) {
        if (seen.has(d.exercise_id)) continue;
        seen.add(d.exercise_id);
        try {
          const p = JSON.parse(d.prescription) as { headline?: unknown; deload?: unknown };
          if (p.deload === true || (typeof p.headline === 'string' && REDUCED_HEADLINES.has(p.headline))) reduced.add(d.exercise_id);
        } catch {
          // Prescription illisible : la séance compte comme une séance ordinaire.
        }
      }
      const lookup = (exerciseId: string, slot: MethodSlot): MethodState | null => states.find((s) => s.exerciseId === exerciseId && s.slot === slot) ?? null;
      let written = 0;
      for (const exerciseId of [...new Set(lines.map((l) => l.exerciseId))]) {
        const own = lines.filter((l) => l.exerciseId === exerciseId).map((l) => l.line);
        const work = sets.filter((s) => s.exercise_id === exerciseId).map((s) => ({ reps: s.reps, loadKg: s.load_kg, done: s.done === 1 }));
        const next = closeExerciseMethods(exerciseId, own, work, lookup, { workoutId, routineWeek, config: DEFAULT_PROGRESSION_CONFIG, reduced: reduced.has(exerciseId) });
        for (const state of next) {
          await save(routineId, state);
          written += 1;
        }
      }
      return written;
    },
  };
}

