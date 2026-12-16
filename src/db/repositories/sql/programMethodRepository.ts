import type { WriteStamper } from '../../../domain/hlc';
import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import {
  closeExerciseMethods,
  emptyMethodState,
  METHOD_SLOTS,
  methodStateId,
  methodStateInBounds,
  readLineMethod,
  readMethodState,
  serializeMethodState,
  wendlerRoutineWeek,
  type MethodLineInput,
  type MethodSlot,
  type MethodState,
} from '../../../domain/training/methodEngine';
import type { SqlExecutor, SqlRow } from '../../driver';
import { RepositoryError } from '../common';
import { METHOD_LINE_UNREADABLE, METHOD_STATE_UNREADABLE, type ProgramMethodRepository } from '../programMethodRepository';

export interface StateRow extends SqlRow {
  readonly id: string;
  readonly routine_id: string;
  readonly exercise_id: string;
  readonly slot: string;
  readonly state: string;
  readonly deleted_at: string | null;
}

/** Ligne lue strictement (identifiant naturel, emplacement, JSON de l'état) : illisible = null, jamais un calcul faux. */
export function rowToMethodState(row: StateRow): MethodState | null {
  const slot = row.slot as MethodSlot;
  if (!METHOD_SLOTS.includes(slot) || row.id !== methodStateId(row.routine_id, row.exercise_id, slot)) return null;
  return readMethodState(row.state, row.exercise_id, slot);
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
    if (!METHOD_SLOTS.includes(state.slot) || !methodStateInBounds(state)) throw new RepositoryError('invalid', 'program_method_state', id);
    const json = serializeMethodState(state);
    // Y-04 : lecture d'abord, tampon juste avant l'écriture.
    const existing = (await db.select<{ id: string } & SqlRow>('SELECT id FROM program_method_state WHERE id = ?', [id]))[0];
    if (existing) {
      const stamp = stamper.next();
      await db.execute('UPDATE program_method_state SET state = ?, deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [json, stamp.at, stamp.deviceId, stamp.hlc, id]);
      return;
    }
    const stamp = stamper.next();
    await db.execute(
      'INSERT INTO program_method_state (id, routine_id, exercise_id, slot, state, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, routineId, state.exerciseId, state.slot, json, stamp.at, stamp.at, stamp.deviceId, stamp.hlc],
    );
  };

  return {
    states: readStates,
    save,

    async applyClosedWorkout(workoutId, options) {
      const report = options?.report;
      const workout = (await db.select<{ routine_id: string | null; routine_day_id: string | null; ended_at: string | null } & SqlRow>('SELECT routine_id, routine_day_id, ended_at FROM workout WHERE id = ? AND deleted_at IS NULL', [workoutId]))[0];
      if (!workout || workout.ended_at === null || workout.routine_id === null || workout.routine_day_id === null) return 0;
      const routineId = workout.routine_id;
      const lineRows = await db.select<LineRow>(
        'SELECT exercise_id, sets, rep_min, rep_max, position, method_prescription FROM routine_exercise WHERE routine_day_id = ? AND deleted_at IS NULL AND method_prescription IS NOT NULL ORDER BY position, id',
        [workout.routine_day_id],
      );
      // Ligne illisible : en double progression (l'écran de séance le dit), consignée au journal technique par l'appelant ; jamais en silence.
      const lines = lineRows.flatMap((l) => {
        const read = readLineMethod(l.method_prescription);
        if (read.method === null) {
          report?.(METHOD_LINE_UNREADABLE);
          return [];
        }
        return [{ exerciseId: l.exercise_id, line: { method: read.method, sets: l.sets, repMin: l.rep_min, repMax: l.rep_max } satisfies MethodLineInput }];
      });
      if (lines.length === 0) return 0;
      const { states, unreadable } = await readStates(routineId);
      if (unreadable > 0) report?.(METHOD_STATE_UNREADABLE);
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
      const reduced = options?.reduced ?? new Set<string>();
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

