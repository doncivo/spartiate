import { restoreOrder } from '../../../domain/training/setRestore';
import { weakSideValues } from '../../../domain/training/setTechnique';
import { uuidGenerator, type IdGenerator } from '../../../domain/id';
import type { WriteStamper } from '../../../domain/hlc';
import {
  SETS_MAX,
  LOAD_MAX_KG,
  ABANDONED_WORKOUT_KEEP_MS,
  WORKOUT_SETS_MAX,
  SET_KINDS,
  WORKOUT_SOURCES,
  extendRestEnd,
  endPause,
  isRestSeconds,
  planFromPastWorkout,
  planFromRoutineDay,
  orderWithCircuit,
  validateCircuit,
  restEndAt,
  routineDiff,
  summarizeWorkout,
  type WorkoutSummary,
  type PastSessionMeta,
  isAssistedEquipment,
  CATALOG_ASSISTED_IDS,
  validateSetBounds,
  validateSetEntry,
  REST_EXTEND_SEC,
  DIFFICULTIES,
  type Difficulty,
  type PlannedSet,
  type RoutineDay,
  type RoutineDiff,
  type RoutineExerciseSpec,
  type SetEntry,
  type SetKind,
  type SetSides,
  SET_TECHNIQUES,
  type SetTechnique,
  type Workout,
  type WorkoutSet,
  type WorkoutSource,
  type WorkoutWithSets,
} from '../../../domain/training';
import type { IsoDateTime } from '../../../domain/types';
import type { SqlDriver, SqlExecutor, SqlRow } from '../../driver';
import { maxEffortSeatFree } from '../../../domain/training/maxEffort';
import { RepositoryError } from '../common';
import type { RestTimer, WorkoutRepository } from '../workoutRepository';
import { parseCorrectedFrom, serializeCorrectedFrom } from '../../parse/correctedFromJson';
import { parseMaxEffortExercises, serializeMaxEffortExercises } from '../../parse/maxEffortExercisesJson';
import { readSyncMeta, type SyncRow } from './sqlHelpers';
import { isRetainedDeload, isRevertRow } from './progressionRepository';
import { createTrainingRoutineRepository } from './trainingRoutineRepository';

interface WorkoutRow extends SqlRow, SyncRow {
  readonly routine_id: string | null;
  readonly routine_day_id: string | null;
  readonly name: string;
  readonly started_at: string;
  readonly ended_at: string | null;
  readonly source: string;
  readonly copied_from_workout_id: string | null;
  readonly rest_timer_end_at: string | null;
  readonly rest_timer_seconds: number;
  readonly notes: string;
  /** SESS-0302 : absentes d'une base antérieure à la migration 0024 (jamais en production : le migrateur passe avant ; banc de synchro au schéma 23). */
  readonly paused_at?: string | null;
  readonly paused_ms?: number | null;
  readonly max_effort?: number | null;
  readonly max_effort_exercises?: string | null;
}
interface SetRow extends SqlRow, SyncRow {
  readonly workout_id: string;
  readonly exercise_id: string;
  readonly exercise_name: string;
  readonly position: number;
  readonly set_kind: string;
  readonly target_reps_min: number | null;
  readonly target_reps_max: number | null;
  readonly target_load_kg: number | null;
  readonly target_rest_sec: number | null;
  readonly reps: number | null;
  readonly load_kg: number | null;
  readonly duration_sec: number | null;
  readonly rir: number | null;
  readonly done: number;
  readonly done_at: string | null;
  readonly corrected_at: string | null;
  /** Absente d'une base antérieure à la migration 0006 (jamais en production : le migrateur passe avant). */
  readonly difficulty?: string | null;
  /** Absentes d'une base antérieure à la migration 0013 (jamais en production : le migrateur passe avant). */
  readonly circuit_id?: string | null;
  readonly circuit_rest_sec?: number | null;
  /** Absentes d'une base antérieure à la migration 0023 (jamais en production : le migrateur passe avant). */
  readonly added?: number | null;
  readonly corrected_from?: string | null;
  readonly distance_m?: number | null;
  /** MYO-0340 : absentes d'une base antérieure à la migration 0030 (jamais en production : le migrateur passe avant ; banc de synchro au schéma 28). */
  readonly technique?: string | null;
  readonly technique_parent_id?: string | null;
  readonly side_left?: number | null;
  readonly side_right?: number | null;
}
interface RoutineLineRow extends SqlRow {
  readonly exercise_id: string;
  readonly exercise_name: string;
  readonly sets: number;
  readonly rep_min: number;
  readonly rep_max: number;
  readonly rir: number | null;
  readonly rest_sec: number;
  readonly position: number;
  // I6-03b (migration 0014) : absentes d'une base plus ancienne (lecture par `SELECT *`).
  readonly circuit_id?: string | null;
  readonly circuit_rest_sec?: number | null;
}

/** D-1435 : exercices prévus d'une séance marquée ; liste inconnue : absente (signalée par la lecture de l'historique). */
const plannedOf = (row: WorkoutRow): Pick<Workout, 'maxEffortExercises'> => {
  const exerciseIds = row.max_effort === 1 ? parseMaxEffortExercises(row.max_effort_exercises) : null;
  return exerciseIds === null ? {} : { maxEffortExercises: exerciseIds };
};
const rowToWorkout = (row: WorkoutRow): Workout => ({
  id: row.id,
  routineId: row.routine_id,
  routineDayId: row.routine_day_id,
  name: row.name,
  startedAt: row.started_at as IsoDateTime,
  endedAt: row.ended_at as IsoDateTime | null,
  source: row.source as WorkoutSource,
  copiedFromWorkoutId: row.copied_from_workout_id,
  restTimerEndAt: row.rest_timer_end_at as IsoDateTime | null,
  restTimerSeconds: row.rest_timer_seconds,
  notes: row.notes,
  ...(row.paused_ms === undefined ? {} : { pausedAt: (row.paused_at ?? null) as IsoDateTime | null, pausedMs: row.paused_ms ?? 0 }),
  ...(row.max_effort === 1 ? { maxEffort: true } : {}),
  ...plannedOf(row),
  ...readSyncMeta(row),
});
const rowToSet = (row: SetRow): WorkoutSet => ({
  id: row.id,
  workoutId: row.workout_id,
  exerciseId: row.exercise_id,
  exerciseName: row.exercise_name,
  position: row.position,
  setKind: row.set_kind as SetKind,
  targetRepsMin: row.target_reps_min,
  targetRepsMax: row.target_reps_max,
  targetLoadKg: row.target_load_kg,
  targetRestSec: row.target_rest_sec,
  // Relecture #354 (3, D-26) : série gauche/droite : côté le plus faible recalculé à la lecture (fusion hors ligne champ par champ).
  ...weakSideValues(row.reps, row.duration_sec, sidesOf(row)),
  loadKg: row.load_kg,
  rir: row.rir,
  done: row.done === 1,
  doneAt: row.done_at as IsoDateTime | null,
  correctedAt: (row.corrected_at ?? null) as IsoDateTime | null,
  difficulty: (row.difficulty ?? null) as Difficulty | null,
  circuitId: row.circuit_id ?? null,
  circuitRestSec: row.circuit_rest_sec ?? null,
  // DATA-0293 : clés présentes seulement si renseignées (les lignes d'avant restent identiques).
  ...(row.added === undefined || row.added === null ? {} : { added: row.added === 1 }),
  ...((from) => (from === null ? {} : { correctedFrom: from }))(parseCorrectedFrom(row.corrected_from ?? null)),
  ...(row.distance_m === undefined || row.distance_m === null ? {} : { distanceM: row.distance_m }),
  // MYO-0340 : clés présentes seulement pour une série à technique ou à deux côtés (les séries d'avant restent identiques).
  ...(row.technique === undefined || row.technique === null ? {} : { technique: row.technique as SetTechnique, techniqueParentId: row.technique_parent_id ?? null }),
  ...((sides) => (sides === null ? {} : { sides }))(sidesOf(row)),
  ...readSyncMeta(row),
});

/**
 * MYO-0340 : la ligne vient d'une base migrée en 0030 (colonnes technique et côtés présentes). Une base plus ancienne (banc de synchro,
 * appareils restés à un schéma antérieur) n'a pas ces colonnes : les écritures ne les nomment alors pas.
 */
const hasMyoColumns = (row: SetRow): boolean => 'side_left' in row;

/** MYO-0340 : côtés d'une ligne, tous deux renseignés ; sinon null. */
function sidesOf(row: SetRow): SetSides | null {
  const left = row.side_left ?? null;
  const right = row.side_right ?? null;
  return left === null || right === null ? null : { left, right };
}

/** BL-112 : distance maximale d'une série (100 km), en mètres. */
const DISTANCE_MAX_M = 100_000;

const isIntOrNull = (n: number | null | undefined, min: number, max: number): boolean => n === null || n === undefined || (Number.isInteger(n) && n >= min && n <= max);

export function createWorkoutRepository(db: SqlExecutor, stamper: WriteStamper, ids: IdGenerator = uuidGenerator): WorkoutRepository {
  const invalid = (entity: string, id: string): never => {
    throw new RepositoryError('invalid', entity, id);
  };
  /**
   * Relecture sync-icloud I1-03 (B1) : appelé sur le driver (hors `DataAccess.transaction`), une écriture multiple qui doit être atomique
   * ouvre elle-même sa transaction et s'y exécute (repository de la transaction) ; appelé dans une transaction (`tx` sans `transaction`),
   * null : l'appelant écrit directement. Aucun cycle de synchro ne peut donc s'intercaler entre ses instructions.
   */
  const atomic = <T>(work: (inTx: WorkoutRepository) => Promise<T>): Promise<T> | null =>
    typeof (db as Partial<SqlDriver>).transaction === 'function' ? (db as SqlDriver).transaction((tx) => work(createWorkoutRepository(tx, stamper, ids))) : null;

  const rawWorkout = async (id: string): Promise<WorkoutRow | undefined> => (await db.select<WorkoutRow>('SELECT * FROM workout WHERE id = ? AND deleted_at IS NULL', [id]))[0];
  const rawSets = (workoutId: string): Promise<SetRow[]> =>
    db.select<SetRow>('SELECT * FROM workout_set WHERE workout_id = ? AND deleted_at IS NULL ORDER BY position, id', [workoutId]);
  const rawOpen = async (): Promise<WorkoutRow | undefined> =>
    (await db.select<WorkoutRow>('SELECT * FROM workout WHERE ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC, id LIMIT 1'))[0];

  const load = async (id: string): Promise<WorkoutWithSets | null> => {
    const row = await rawWorkout(id);
    return row ? { ...rowToWorkout(row), sets: (await rawSets(id)).map(rowToSet) } : null;
  };
  const loadOrThrow = async (id: string): Promise<WorkoutWithSets> => {
    const w = await load(id);
    if (!w) throw new RepositoryError('not-found', 'workout', id);
    return w;
  };
  /** Séance existante et ouverte : absente `not-found`, close `invalid`. */
  const requireOpen = async (id: string): Promise<WorkoutRow> => {
    const row = await rawWorkout(id);
    if (!row) throw new RepositoryError('not-found', 'workout', id);
    if (row.ended_at !== null) invalid('workout', id);
    return row;
  };
  const requireSet = async (setId: string): Promise<SetRow> => {
    const row = (await db.select<SetRow>('SELECT * FROM workout_set WHERE id = ? AND deleted_at IS NULL', [setId]))[0];
    if (!row) throw new RepositoryError('not-found', 'workout_set', setId);
    await requireOpen(row.workout_id);
    return row;
  };
  const requireSetRow = async (setId: string): Promise<WorkoutSet> => {
    const row = (await db.select<SetRow>('SELECT * FROM workout_set WHERE id = ?', [setId]))[0];
    if (!row) throw new RepositoryError('not-found', 'workout_set', setId);
    return rowToSet(row);
  };

  const insertSet = async (workoutId: string, id: string, position: number, plan: PlannedSet, added = false): Promise<void> => {
    const live = Number((await db.select<{ n: number }>('SELECT COUNT(*) AS n FROM workout_set WHERE workout_id = ? AND deleted_at IS NULL', [workoutId]))[0]?.n ?? 0);
    // Borne de l'agrégat publié d'un bloc (WORKOUT_SETS_MAX) : refus clair, rien n'est écrit pour cette série.
    if (live >= WORKOUT_SETS_MAX) invalid('workout_set', workoutId);
    const stamp = stamper.next();
    // Les colonnes de groupe (0013) ne sont écrites que pour une série de groupe : une série libre s'écrit comme avant.
    const grouped = plan.circuitId !== undefined && plan.circuitId !== null;
    await db.execute(
      `INSERT INTO workout_set (id, workout_id, exercise_id, exercise_name, position, set_kind, target_reps_min, target_reps_max, target_load_kg, target_rest_sec,
         done${grouped ? ', circuit_id, circuit_rest_sec' : ''}${added ? ', added' : ''}, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0${grouped ? ', ?, ?' : ''}${added ? ', 1' : ''}, ?, ?, ?, ?)`,
      [
        id,
        workoutId,
        plan.exerciseId,
        plan.exerciseName,
        position,
        plan.setKind,
        plan.targetRepsMin,
        plan.targetRepsMax,
        plan.targetLoadKg,
        plan.targetRestSec,
        ...(grouped ? [plan.circuitId as string, plan.circuitRestSec ?? null] : []),
        stamp.at,
        stamp.at,
        stamp.deviceId,
        stamp.hlc,
      ],
    );
  };
  /** Q-139 A (D-1313) : mini-séries vivantes d'une activation retirées, puis lignes renumérotées. */
  const removeMinis = async (leadId: string, workoutId: string): Promise<void> => {
    const minis = await db.select<{ id: string }>('SELECT id FROM workout_set WHERE technique_parent_id = ? AND deleted_at IS NULL', [leadId]);
    if (minis.length === 0) return;
    for (const m of minis) await markSetDeleted(m.id);
    await renumber(workoutId);
  };
  const markSetDeleted = async (id: string): Promise<void> => {
    const stamp = stamper.next();
    await db.execute('UPDATE workout_set SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id]);
  };
  /** Positions 0, 1, 2… dans l'ordre courant ; ne réécrit que les lignes qui changent. */
  const renumber = async (workoutId: string): Promise<void> => {
    const rows = await rawSets(workoutId);
    for (const [index, row] of rows.entries()) {
      if (row.position === index) continue;
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET position = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [index, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
    }
  };
  /** Écrit les positions de `order` (identifiants dans le nouvel ordre) ; ne réécrit que les lignes qui changent. */
  const applyOrder = async (order: readonly string[]): Promise<void> => {
    if (order.length === 0) return;
    const current = new Map((await db.select<SetRow>(`SELECT id, position FROM workout_set WHERE id IN (${order.map(() => '?').join(', ')})`, [...order])).map((r) => [r.id, r.position]));
    for (const [index, id] of order.entries()) {
      if (current.get(id) === index) continue;
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET position = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [index, stamp.at, stamp.deviceId, stamp.hlc, id]);
    }
  };
  /** Exercices d'un groupe (ordre d'exécution du tour) dans la séance. */
  const circuitExercises = (rows: readonly SetRow[], circuitId: string): string[] => {
    // Ordre du tour : première série de TRAVAIL de chaque exercice (un échauffement ajouté plus tard ne change pas l'ordre) ; les exercices sans série de travail suivent.
    const own = rows.filter((r) => r.circuit_id === circuitId);
    return [...new Set([...own.filter((r) => r.set_kind !== 'warmup'), ...own].map((r) => r.exercise_id))];
  };
  /** Remet les séries d'un groupe dans l'ordre alterné (après l'ajout d'une série ou d'un échauffement), positions contiguës. */
  const reorderCircuit = async (workoutId: string, circuitId: string): Promise<void> => {
    const rows = await rawSets(workoutId);
    await applyOrder(orderWithCircuit(rows.map(rowToSet), circuitExercises(rows, circuitId)));
  };
  /** Efface le groupe (colonnes nulles) et rend les séries de chaque exercice voisines, dans l'ordre de première apparition. */
  const dissolveCircuit = async (workoutId: string, circuitId: string): Promise<void> => {
    const before = await rawSets(workoutId);
    const members = before.filter((r) => r.circuit_id === circuitId);
    const exerciseOrder = circuitExercises(before, circuitId);
    for (const row of members) {
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET circuit_id = NULL, circuit_rest_sec = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.deviceId, stamp.hlc, row.id]);
    }
    // Seules les séries du groupe dissous changent de place, dans les emplacements qu'elles occupaient : un autre groupe garde son alternance.
    const grouped = [...members].sort((x, y) => exerciseOrder.indexOf(x.exercise_id) - exerciseOrder.indexOf(y.exercise_id) || x.position - y.position || x.id.localeCompare(y.id));
    const slots = new Set(members.map((r) => r.id));
    const queue = [...grouped];
    await applyOrder(before.map((r) => (slots.has(r.id) ? (queue.shift() as SetRow).id : r.id)));
  };
  /** Un groupe qui n'a plus qu'un exercice (retrait) n'en est plus un : il est dissous. */
  const dissolveBroken = async (workoutId: string): Promise<void> => {
    const rows = await rawSets(workoutId);
    for (const id of new Set(rows.map((r) => r.circuit_id).filter((c): c is string => c !== null && c !== undefined))) {
      if (circuitExercises(rows, id).length < 2) await dissolveCircuit(workoutId, id);
    }
  };
  /** Le tampon sert aussi d'horloge : l'échéance se calcule depuis lui, puis l'écriture suit sans attente entre les deux. */
  const writeRest = async (id: string, compute: (nowMs: number) => { endAt: string | null; seconds: number }): Promise<{ endAt: string | null; seconds: number }> => {
    const stamp = stamper.next();
    const { endAt, seconds } = compute(Date.parse(stamp.at));
    await db.execute('UPDATE workout SET rest_timer_end_at = ?, rest_timer_seconds = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [endAt, seconds, stamp.at, stamp.deviceId, stamp.hlc, id]);
    return { endAt, seconds };
  };
  const toRest = (row: WorkoutRow): RestTimer | null =>
    row.rest_timer_end_at === null ? null : { workoutId: row.id, endAt: row.rest_timer_end_at, seconds: row.rest_timer_seconds };
  const requireOpenRow = async (): Promise<WorkoutRow> => {
    const row = await rawOpen();
    if (!row) throw new RepositoryError('not-found', 'workout', 'open');
    return row;
  };
  /** SESS-0302 (D-658) : aucun repos pendant une pause. */
  const requireRunningRow = async (): Promise<WorkoutRow> => {
    const row = await requireOpenRow();
    if (typeof row.paused_at === 'string') invalid('workout', row.id);
    return row;
  };

  const planFor = async (input: Parameters<WorkoutRepository['start']>[0]): Promise<{ plan: PlannedSet[]; name: string; routineId: string | null; dayId: string | null; copyFromId: string | null }> => {
    const entity = 'workout';
    const key = input.id ?? 'start';
    if (input.source === 'empty') {
      if (input.routineId || input.dayId || input.copyFromId) invalid(entity, key);
      return { plan: [], name: input.name ?? '', routineId: null, dayId: null, copyFromId: null };
    }
    if (input.source === 'routine') {
      if (!input.routineId || !input.dayId || input.copyFromId) return invalid(entity, key);
      const day = (
        await db.select<{ name: string }>(
          `SELECT d.name FROM routine_day d JOIN routine r ON r.id = d.routine_id
           WHERE d.id = ? AND d.routine_id = ? AND d.deleted_at IS NULL AND r.deleted_at IS NULL`,
          [input.dayId, input.routineId],
        )
      )[0];
      if (!day) throw new RepositoryError('not-found', 'routine_day', input.dayId);
      const lines = await db.select<RoutineLineRow>(
        'SELECT * FROM routine_exercise WHERE routine_day_id = ? AND deleted_at IS NULL ORDER BY position, id',
        [input.dayId],
      );
      const specs: RoutineExerciseSpec[] = lines.map((l) => ({
        exerciseId: l.exercise_id,
        exerciseName: l.exercise_name,
        sets: l.sets,
        repMin: l.rep_min,
        repMax: l.rep_max,
        rir: l.rir,
        restSec: l.rest_sec,
        position: l.position,
        circuitId: l.circuit_id ?? null,
        circuitRestSec: l.circuit_rest_sec ?? null,
      }));
      return { plan: planFromRoutineDay(specs), name: input.name ?? day.name, routineId: input.routineId, dayId: input.dayId, copyFromId: null };
    }
    if (!input.copyFromId || input.routineId || input.dayId) return invalid(entity, key);
    const source = await load(input.copyFromId);
    if (!source) throw new RepositoryError('not-found', 'workout', input.copyFromId);
    const plan = planFromPastWorkout(source);
    if (plan.length === 0) return invalid(entity, input.copyFromId);
    return { plan, name: input.name ?? source.name, routineId: null, dayId: null, copyFromId: input.copyFromId };
  };

  /** Séance close non supprimée : absente `not-found`, ouverte `invalid`. */
  const requireClosed = async (id: string): Promise<WorkoutRow> => {
    const row = await rawWorkout(id);
    if (!row) throw new RepositoryError('not-found', 'workout', id);
    if (row.ended_at === null) invalid('workout', id);
    return row;
  };
  /**
   * Séries non supprimées des séances closes antérieures à `workout`, pour ses exercices (records : seules les séries de travail validées
   * comptent, `personalRecords` les filtre ; les autres servent à reconnaître une séance partielle, qui ne confirme pas une aberrante, FIX-ABERR).
   */
  const historyFor = async (workout: WorkoutWithSets): Promise<WorkoutSet[]> => {
    const exercises = [...new Set(workout.sets.map((s) => s.exerciseId))];
    if (exercises.length === 0) return [];
    const before = workout.endedAt ?? workout.startedAt;
    const out: WorkoutSet[] = [];
    for (let i = 0; i < exercises.length; i += 400) {
      const part = exercises.slice(i, i + 400);
      const rows = await db.select<SetRow>(
        `SELECT s.* FROM workout_set s JOIN workout w ON w.id = s.workout_id
         WHERE w.ended_at IS NOT NULL AND w.deleted_at IS NULL AND w.id <> ? AND w.ended_at < ? AND s.deleted_at IS NULL
           AND s.exercise_id IN (${part.map(() => '?').join(', ')})`,
        [workout.id, before, ...part],
      );
      out.push(...rows.map(rowToSet));
    }
    return out;
  };
  /** Colonne JSON `equipment` illisible : aucun matériel (l'exercice reste compté, comme avant). */
  const equipmentOf = (json: string): string[] => {
    try {
      const v: unknown = JSON.parse(json);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };
  /**
   * FIX-ASSIST (audit C-011) : exercices assistés de la séance (hors tonnage et records) : ceux du catalogue, plus les personnalisés dont le
   * matériel comprend la machine d'assistance (table `exercise`, colonne JSON `equipment`).
   */
  /** Exercices personnalisés assistés (FIX-ASSIST) et lestés (FIX-ABERR revue 1, `bodyweight_fraction` > 0) de la séance ; catalogue assisté compris. */
  const traitsFor = async (workout: WorkoutWithSets): Promise<{ readonly assisted: ReadonlySet<string>; readonly bodyweighted: ReadonlySet<string> }> => {
    const ids = [...new Set(workout.sets.map((s) => s.exerciseId))].filter((id) => !CATALOG_ASSISTED_IDS.has(id));
    const assisted = new Set(CATALOG_ASSISTED_IDS);
    const bodyweighted = new Set<string>();
    for (let i = 0; i < ids.length; i += 400) {
      const part = ids.slice(i, i + 400);
      const rows = await db.select<{ id: string; equipment: string; bodyweight_fraction: number | null }>(`SELECT id, equipment, bodyweight_fraction FROM exercise WHERE id IN (${part.map(() => '?').join(', ')})`, part);
      for (const row of rows) {
        if (isAssistedEquipment(equipmentOf(row.equipment))) assisted.add(row.id);
        if ((row.bodyweight_fraction ?? 0) > 0) bodyweighted.add(row.id);
      }
    }
    return { assisted, bodyweighted };
  };
  /**
   * BL-092 : fin réelle (`ended_at`) des séances closes de `history` et exercices où une décharge a été retenue (dernière décision de
   * l'exercice dans la séance, hors décision de retour ; même règle que le moteur, progressionRepository) : une décharge ne confirme pas une
   * aberrante au résumé de fin (D-323 (2)).
   */
  const pastMetaFor = async (history: readonly WorkoutSet[]): Promise<Map<string, PastSessionMeta>> => {
    const ids = [...new Set(history.map((s) => s.workoutId))];
    const meta = new Map<string, { endedAt: IsoDateTime; deloadExercises: Set<string> }>();
    for (let i = 0; i < ids.length; i += 400) {
      const part = ids.slice(i, i + 400);
      const marks = part.map(() => '?').join(', ');
      const ended = await db.select<{ id: string; ended_at: string } & SqlRow>(`SELECT id, ended_at FROM workout WHERE id IN (${marks}) AND ended_at IS NOT NULL`, part);
      for (const row of ended) meta.set(row.id, { endedAt: row.ended_at as IsoDateTime, deloadExercises: new Set() });
      const decided = await db.select<{ workout_id: string; exercise_id: string; prescription: string; accepted: number; chosen_load_kg: number | null } & SqlRow>(
        `SELECT workout_id, exercise_id, prescription, accepted, chosen_load_kg FROM recommendation_decision
         WHERE deleted_at IS NULL AND workout_id IN (${marks}) ORDER BY workout_id, exercise_id, decided_at, id`,
        part,
      );
      const latest = new Map<string, (typeof decided)[number]>();
      for (const row of decided) if (!isRevertRow(row.prescription)) latest.set(`${row.workout_id} ${row.exercise_id}`, row);
      for (const row of latest.values()) if (isRetainedDeload(row)) meta.get(row.workout_id)?.deloadExercises.add(row.exercise_id);
    }
    return meta;
  };
  const summaryOf = async (workout: WorkoutWithSets): Promise<WorkoutSummary> => {
    const { assisted, bodyweighted } = await traitsFor(workout);
    const history = await historyFor(workout);
    return summarizeWorkout(workout, history, assisted, bodyweighted, await pastMetaFor(history));
  };
  /** Jour de routine d'origine (non supprimé), ou null. */
  const dayOf = async (workout: WorkoutWithSets): Promise<RoutineDay | null> => {
    if (workout.routineId === null || workout.routineDayId === null) return null;
    const tree = await createTrainingRoutineRepository(db, stamper).get(workout.routineId);
    return tree?.days.find((d) => d.id === workout.routineDayId) ?? null;
  };
  const diffFor = async (workout: WorkoutWithSets): Promise<RoutineDiff> => routineDiff(workout, await dayOf(workout));

  // Relecture #354 (3) : valeurs gardées lues comme à l'écran (côté le plus faible d'une série gauche/droite).
  const mergedEntry = (row: SetRow, patch: Partial<SetEntry>): SetEntry => ({
    reps: patch.reps === undefined ? weakSideValues(row.reps, row.duration_sec, sidesOf(row)).reps : patch.reps,
    loadKg: patch.loadKg === undefined ? row.load_kg : patch.loadKg,
    durationSec: patch.durationSec === undefined ? weakSideValues(row.reps, row.duration_sec, sidesOf(row)).durationSec : patch.durationSec,
    rir: patch.rir === undefined ? row.rir : patch.rir,
    // MOTEUR-0307 (BL-112) : distance gardée ou remplacée comme les autres valeurs (colonne de la migration 0023, publiée avec la séance close).
    distanceM: patch.distanceM === undefined ? (row.distance_m ?? null) : patch.distanceM,
    // MYO-0340 (D-1221) : côtés gardés ou remplacés comme les autres valeurs (migration 0030).
    sides: patch.sides === undefined ? sidesOf(row) : patch.sides,
  });

  /**
   * MOTEUR-0307 (BL-112) : `updateSet` / `validateSet` ne changent `distance_m` que sur une séance OUVERTE (la clôture publie la ligne entière) ;
   * changée sur une séance close : `'invalid'`. MOTEUR-0311 (Q-56 A) : la correction d'une séance close passe par `correctSet` (déclencheur propre, 0027).
   */
  const distanceOnOpen = async (row: SetRow, patch: Partial<SetEntry>): Promise<void> => {
    if (patch.distanceM !== undefined && patch.distanceM !== (row.distance_m ?? null)) await requireOpen(row.workout_id);
  };

  /** MAX-0340 (D-1435, D-1442) : mouvements testés de la séance OUVERTE ; séance ordinaire, liste illisible ou inchangée : rien n'est écrit. */
  const writeTested = async (workoutId: string, change: (list: readonly string[]) => readonly string[]): Promise<void> => {
    const list = (await loadOrThrow(workoutId)).maxEffortExercises;
    if (list === undefined) return;
    const next = change(list);
    if (next.length === list.length && next.every((id, i) => id === list[i])) return;
    const text = serializeMaxEffortExercises(next) ?? invalid('workout', workoutId);
    const stamp = stamper.next();
    await db.execute('UPDATE workout SET max_effort_exercises = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [text, stamp.at, stamp.deviceId, stamp.hlc, workoutId]);
  };

  return {
    async start(input) {
      // Séances ouvertes abandonnées depuis plus de 30 jours : jamais publiées (aucune file, aucune trace), effacées physiquement.
      const cut = new Date(Date.parse(stamper.next().at) - ABANDONED_WORKOUT_KEEP_MS).toISOString();
      await db.execute('DELETE FROM workout_set WHERE workout_id IN (SELECT id FROM workout WHERE ended_at IS NULL AND deleted_at IS NOT NULL AND deleted_at < ?)', [cut]);
      await db.execute('DELETE FROM workout WHERE ended_at IS NULL AND deleted_at IS NOT NULL AND deleted_at < ?', [cut]);
      if (!(WORKOUT_SOURCES as readonly string[]).includes(input.source)) invalid('workout', input.id ?? 'start');
      if (await rawOpen()) throw new RepositoryError('conflict', 'workout', input.id ?? 'open');
      const id = input.id ?? ids.next();
      if ((await db.select('SELECT 1 FROM workout WHERE id = ?', [id])).length > 0) throw new RepositoryError('conflict', 'workout', id);
      const max = input.maxEffortPlan;
      if (max !== undefined && (input.source !== 'routine' || max.length === 0)) invalid('workout', id);
      // D-1435 : exercices prévus, écrits au lancement ; seuls un remplacement ou un retour (`writeTested`) les changent, séance ouverte.
      const tested = max === undefined ? null : (serializeMaxEffortExercises(max.map((s) => s.exerciseId)) ?? invalid('workout', id));
      const planned = await planFor(input);
      const { name, routineId, dayId, copyFromId } = planned;
      const plan = max ?? planned.plan;
      const stamp = stamper.next();
      // MAX-0340 : les colonnes de la 0031 ne sont écrites que pour une séance effort maximal (nulles sinon).
      await db.execute(
        `INSERT INTO workout (id, routine_id, routine_day_id, name, started_at, source, copied_from_workout_id, created_at, updated_at, device_id, hlc${tested === null ? '' : ', max_effort, max_effort_exercises'})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${tested === null ? '' : ', 1, ?'})`,
        [id, routineId, dayId, name.trim(), stamp.at, input.source, copyFromId, stamp.at, stamp.at, stamp.deviceId, stamp.hlc, ...(tested === null ? [] : [tested])],
      );
      // Rejeu (I6-03) : chaque groupe de la source reçoit un identifiant neuf, la source n'est jamais modifiée ni partagée.
      const circuitIds = new Map<string, string>();
      for (const [position, set] of plan.entries()) {
        let mapped: string | undefined;
        if (set.circuitId) {
          mapped = circuitIds.get(set.circuitId) ?? ids.next();
          circuitIds.set(set.circuitId, mapped);
        }
        await insertSet(id, ids.next(), position, mapped === undefined ? set : { ...set, circuitId: mapped });
      }
      return loadOrThrow(id);
    },

    getOpen: async () => {
      const row = await rawOpen();
      return row ? load(row.id) : null;
    },

    get: load,

    async listClosed(limit = 10) {
      const n = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 10;
      const rows = await db.select<WorkoutRow>('SELECT * FROM workout WHERE ended_at IS NOT NULL AND deleted_at IS NULL ORDER BY ended_at DESC, id LIMIT ?', [n]);
      return rows.map(rowToWorkout);
    },

    async closedSince(fromIso) {
      const rows = await db.select<WorkoutRow>('SELECT * FROM workout WHERE ended_at IS NOT NULL AND deleted_at IS NULL AND started_at >= ? ORDER BY started_at, id', [fromIso]);
      if (rows.length === 0) return [];
      const sets = await db.select<SetRow>(
        'SELECT s.* FROM workout_set s JOIN workout w ON w.id = s.workout_id WHERE w.ended_at IS NOT NULL AND w.deleted_at IS NULL AND w.started_at >= ? AND s.deleted_at IS NULL ORDER BY s.position, s.id',
        [fromIso],
      );
      const byWorkout = new Map<string, SetRow[]>();
      for (const set of sets) byWorkout.set(set.workout_id, [...(byWorkout.get(set.workout_id) ?? []), set]);
      return rows.map((row) => ({ ...rowToWorkout(row), sets: (byWorkout.get(row.id) ?? []).map(rowToSet) }));
    },

    async closedPage(limit, offset) {
      const n = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 50;
      const skip = Number.isInteger(offset) && offset > 0 ? offset : 0;
      const rows = await db.select<WorkoutRow>('SELECT * FROM workout WHERE ended_at IS NOT NULL AND deleted_at IS NULL ORDER BY ended_at DESC, id LIMIT ? OFFSET ?', [n, skip]);
      if (rows.length === 0) return [];
      const sets = await db.select<SetRow>(`SELECT * FROM workout_set WHERE deleted_at IS NULL AND workout_id IN (${rows.map(() => '?').join(', ')}) ORDER BY position, id`, rows.map((r) => r.id));
      const byWorkout = new Map<string, SetRow[]>();
      for (const set of sets) byWorkout.set(set.workout_id, [...(byWorkout.get(set.workout_id) ?? []), set]);
      return rows.map((row) => ({ ...rowToWorkout(row), sets: (byWorkout.get(row.id) ?? []).map(rowToSet) }));
    },

    async closedStarts() {
      const rows = await db.select<{ readonly started_at: string }>('SELECT started_at FROM workout WHERE ended_at IS NOT NULL AND deleted_at IS NULL ORDER BY started_at, id');
      return rows.map((r) => r.started_at as IsoDateTime);
    },

    async addExercise(workoutId, input) {
      const inTx = atomic((tx) => tx.addExercise(workoutId, input));
      if (inTx) return inTx;
      await requireOpen(workoutId);
      const count = input.sets ?? 1;
      const min = input.targetRepsMin ?? null;
      const max = input.targetRepsMax ?? null;
      if (
        input.exerciseId.trim() === '' ||
        input.exerciseId.length > 128 ||
        input.exerciseName.trim() === '' ||
        !isIntOrNull(count, 1, SETS_MAX) ||
        !isIntOrNull(min, 1, 999) ||
        !isIntOrNull(max, 1, 999) ||
        (min !== null && max !== null && max < min) ||
        !isIntOrNull(input.targetRestSec, 0, 900) ||
        (input.targetLoadKg !== undefined && input.targetLoadKg !== null && !(input.targetLoadKg >= 0 && input.targetLoadKg <= 1000))
      ) {
        invalid('workout_set', workoutId);
      }
      const existing = await rawSets(workoutId);
      if (existing.some((s) => s.exercise_id === input.exerciseId)) throw new RepositoryError('conflict', 'workout_set', input.exerciseId);
      // D-1435 : mouvement testé retiré ou remplacé puis ajouté à la main : exercice ordinaire.
      await writeTested(workoutId, (list) => list.filter((id) => id !== input.exerciseId));
      for (let i = 0; i < count; i++) {
        await insertSet(workoutId, ids.next(), existing.length + i, {
          exerciseId: input.exerciseId,
          exerciseName: input.exerciseName.trim(),
          setKind: 'work',
          targetRepsMin: min,
          targetRepsMax: max,
          targetLoadKg: input.targetLoadKg ?? null,
          targetRestSec: input.targetRestSec ?? null,
        });
      }
      return loadOrThrow(workoutId);
    },

    async removeExercise(workoutId, exerciseId) {
      await requireOpen(workoutId);
      const rows = (await rawSets(workoutId)).filter((s) => s.exercise_id === exerciseId);
      if (rows.length === 0) throw new RepositoryError('not-found', 'workout_set', exerciseId);
      for (const row of rows) await markSetDeleted(row.id);
      await renumber(workoutId);
      await dissolveBroken(workoutId);
      return loadOrThrow(workoutId);
    },

    async reorderSets(workoutId, order) {
      await requireOpen(workoutId);
      const rows = await rawSets(workoutId);
      const known = new Set(rows.map((r) => r.id));
      if (order.length !== rows.length || new Set(order).size !== order.length || order.some((id) => !known.has(id))) invalid('workout_set', workoutId);
      await applyOrder(order);
      return loadOrThrow(workoutId);
    },

    async replaceExercise(workoutId, fromExerciseId, input) {
      const inTx = atomic((tx) => tx.replaceExercise(workoutId, fromExerciseId, input));
      if (inTx) return inTx;
      await requireOpen(workoutId);
      const rows = await rawSets(workoutId);
      const own = rows.filter((s) => s.exercise_id === fromExerciseId);
      if (own.length === 0) throw new RepositoryError('not-found', 'workout_set', fromExerciseId);
      const name = input.exerciseName.trim();
      const load = input.targetLoadKg;
      if (
        input.exerciseId.trim() === '' ||
        input.exerciseId.length > 128 ||
        name === '' ||
        name.length > 120 ||
        (load !== null && !(Number.isFinite(load) && load >= 0 && load <= LOAD_MAX_KG)) ||
        (input.setKind !== undefined && input.setKind !== 'work' && input.setKind !== 'timed')
      ) {
        invalid('workout_set', workoutId);
      }
      if (input.exerciseId === fromExerciseId || rows.some((s) => s.exercise_id === input.exerciseId)) throw new RepositoryError('conflict', 'workout_set', input.exerciseId);
      const pending = own.filter((s) => s.done === 0);
      if (!pending.some((s) => s.set_kind !== 'warmup')) invalid('workout_set', fromExerciseId);
      // D-1442 : liste mise à jour pendant que la séance est ouverte seulement (aucun déclencheur : publiée entière à la clôture).
      // Testé : il reprend sa propre place s'il en a une (celle du remplacé reste), sinon celle du remplacé. Non testé : il n'en garde aucune (D-1246).
      const open = await loadOrThrow(workoutId);
      if (input.maxEffort === true && !maxEffortSeatFree(open, fromExerciseId, input.exerciseId)) invalid('workout', workoutId);
      await writeTested(workoutId, (list) =>
        input.maxEffort !== true
          ? list.filter((id) => id !== input.exerciseId)
          : list.includes(input.exerciseId)
            ? list
            : list.map((id) => (id === fromExerciseId ? input.exerciseId : id)),
      );
      for (const row of pending) {
        if (row.set_kind === 'warmup') {
          await markSetDeleted(row.id);
          continue;
        }
        const kind = input.setKind ?? row.set_kind;
        const stamp = stamper.next();
        // Ressenti effacé seulement s'il est posé (colonne de la 0006) : la ligne s'écrit sinon comme avant.
        const clearDifficulty = row.difficulty !== undefined && row.difficulty !== null;
        // D-1247 : cible de la série au maximum (1 répétition au moins, sans plafond) ; non testé, elle laisse la plage ordinaire de l'exercice.
        const isAmrap = open.maxEffort === true && row.target_reps_min === 1 && row.target_reps_max === null;
        const range = input.maxEffort === true ? ', target_reps_min = 1, target_reps_max = NULL' : isAmrap ? ', target_reps_min = NULL' : '';
        await db.execute(
          `UPDATE workout_set SET exercise_id = ?, exercise_name = ?, set_kind = ?, target_load_kg = ?, reps = NULL, load_kg = NULL, duration_sec = NULL, rir = NULL${clearDifficulty ? ', difficulty = NULL' : ''}${range},
             updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
          [input.exerciseId, name, kind, load, stamp.at, stamp.deviceId, stamp.hlc, row.id],
        );
      }
      await renumber(workoutId);
      return loadOrThrow(workoutId);
    },

    /**
     * I6-03 : relie des exercices de la séance OUVERTE en un groupe (superset, triset, circuit). Les séries de travail de chaque exercice sont ramenées
     * à `rounds` (par défaut le plus grand nombre existant) : séries manquantes ajoutées avec les cibles de l'exercice, séries à faire en trop
     * retirées, jamais une série validée (`'invalid'`). Ordre alterné série par série ; repos entre exercices et de fin de tour écrits.
     */
    async groupExercises(workoutId, input) {
      const inTx = atomic((tx) => tx.groupExercises(workoutId, input));
      if (inTx) return inTx;
      await requireOpen(workoutId);
      const rows = await rawSets(workoutId);
      const exerciseIds = [...input.exerciseIds];
      const workOf = (e: string): SetRow[] => rows.filter((r) => r.exercise_id === e && r.set_kind !== 'warmup');
      const rounds = input.rounds ?? Math.max(1, ...exerciseIds.map((e) => workOf(e).length));
      if (validateCircuit({ exerciseIds, rounds, restBetweenSec: input.restBetweenSec, restRoundSec: input.restRoundSec }).length > 0) invalid('workout', workoutId);
      if (exerciseIds.some((e) => !rows.some((r) => r.exercise_id === e))) invalid('workout_set', workoutId);
      if (rows.some((r) => exerciseIds.includes(r.exercise_id) && r.circuit_id)) throw new RepositoryError('conflict', 'workout_set', workoutId);
      if (rounds > SETS_MAX) invalid('workout', workoutId);
      for (const e of exerciseIds) {
        const works = workOf(e);
        const base = works.at(-1) ?? rows.filter((r) => r.exercise_id === e).at(-1);
        if (!base) return invalid('workout_set', e);
        const extras = works.slice(rounds);
        if (extras.some((x) => x.done === 1)) invalid('workout_set', e);
        for (const x of extras) await markSetDeleted(x.id);
        for (let i = works.length; i < rounds; i += 1) {
          await insertSet(workoutId, ids.next(), rows.length + i, {
            exerciseId: e,
            exerciseName: base.exercise_name,
            setKind: 'work',
            targetRepsMin: base.target_reps_min,
            targetRepsMax: base.target_reps_max,
            targetLoadKg: base.target_load_kg,
            targetRestSec: base.target_rest_sec,
          });
        }
      }
      const circuitId = ids.next();
      for (const row of (await rawSets(workoutId)).filter((r) => exerciseIds.includes(r.exercise_id))) {
        const stamp = stamper.next();
        const restRound = input.restRoundSec !== null && row.set_kind !== 'warmup';
        await db.execute(
          `UPDATE workout_set SET circuit_id = ?, circuit_rest_sec = ?, target_rest_sec = ${restRound ? '?' : 'target_rest_sec'}, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
          [circuitId, input.restBetweenSec, ...(restRound ? [input.restRoundSec as number] : []), stamp.at, stamp.deviceId, stamp.hlc, row.id],
        );
      }
      await applyOrder(orderWithCircuit((await rawSets(workoutId)).map(rowToSet), exerciseIds));
      return loadOrThrow(workoutId);
    },

    /** I6-03 : défait un groupe de la séance OUVERTE ; les séries faites sont gardées, les exercices redeviennent indépendants. Groupe absent : `'not-found'`. */
    async ungroupCircuit(workoutId, circuitId) {
      const inTx = atomic((tx) => tx.ungroupCircuit(workoutId, circuitId));
      if (inTx) return inTx;
      await requireOpen(workoutId);
      if (!(await rawSets(workoutId)).some((r) => r.circuit_id === circuitId)) throw new RepositoryError('not-found', 'workout_set', circuitId);
      await dissolveCircuit(workoutId, circuitId);
      return loadOrThrow(workoutId);
    },

    async setDifficulty(workoutId, exerciseId, difficulty) {
      await requireOpen(workoutId);
      if (difficulty !== null && !(DIFFICULTIES as readonly string[]).includes(difficulty)) invalid('workout_set', workoutId);
      const rows = (await rawSets(workoutId)).filter((s) => s.exercise_id === exerciseId);
      if (rows.length === 0) invalid('workout_set', exerciseId);
      for (const row of rows) {
        if ((row.difficulty ?? null) === difficulty) continue;
        const stamp = stamper.next();
        await db.execute('UPDATE workout_set SET difficulty = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [difficulty, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
      }
    },

    async addSet(workoutId, exerciseId, options) {
      await requireOpen(workoutId);
      const kind = options?.setKind ?? 'work';
      if (!(SET_KINDS as readonly string[]).includes(kind)) invalid('workout_set', workoutId);
      const rows = await rawSets(workoutId);
      const lastIndex = rows.map((s) => s.exercise_id).lastIndexOf(exerciseId);
      const last = rows[lastIndex];
      if (!last) throw new RepositoryError('not-found', 'workout_set', exerciseId);
      const id = options?.id ?? ids.next();
      if ((await db.select('SELECT 1 FROM workout_set WHERE id = ?', [id])).length > 0) throw new RepositoryError('conflict', 'workout_set', id);
      // Place la nouvelle série juste après la dernière de l'exercice, puis renumérote les suivantes.
      const later = rows.slice(lastIndex + 1);
      for (const [offset, row] of later.entries()) {
        const stamp = stamper.next();
        await db.execute('UPDATE workout_set SET position = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [last.position + 2 + offset, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
      }
      await insertSet(workoutId, id, last.position + 1, {
        exerciseId,
        exerciseName: last.exercise_name,
        setKind: kind,
        targetRepsMin: last.target_reps_min,
        targetRepsMax: last.target_reps_max,
        targetLoadKg: last.target_load_kg,
        targetRestSec: last.target_rest_sec,
        ...(last.circuit_id ? { circuitId: last.circuit_id, circuitRestSec: last.circuit_rest_sec ?? null } : {}),
      }, true);
      await renumber(workoutId);
      if (last.circuit_id) await reorderCircuit(workoutId, last.circuit_id);
      return rowToSet((await db.select<SetRow>('SELECT * FROM workout_set WHERE id = ?', [id]))[0] as SetRow);
    },

    async addMiniSet(leadId) {
      const lead = await requireSet(leadId);
      if ((lead.technique ?? null) === null || (lead.technique_parent_id ?? null) !== null || lead.set_kind !== 'work') invalid('workout_set', leadId);
      const rows = await rawSets(lead.workout_id);
      const group = rows.filter((s) => s.id === leadId || s.technique_parent_id === leadId);
      const last = group.reduce((a, b) => (b.position > a.position ? b : a), lead);
      const lastIndex = rows.findIndex((s) => s.id === last.id);
      const id = ids.next();
      if ((await db.select('SELECT 1 FROM workout_set WHERE id = ?', [id])).length > 0) throw new RepositoryError('conflict', 'workout_set', id);
      for (const [offset, row] of rows.slice(lastIndex + 1).entries()) {
        const stamp = stamper.next();
        await db.execute('UPDATE workout_set SET position = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [last.position + 2 + offset, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
      }
      await insertSet(lead.workout_id, id, last.position + 1, {
        exerciseId: lead.exercise_id,
        exerciseName: lead.exercise_name,
        setKind: 'work',
        targetRepsMin: null,
        targetRepsMax: null,
        targetLoadKg: lead.load_kg ?? lead.target_load_kg,
        targetRestSec: null,
        ...(lead.circuit_id ? { circuitId: lead.circuit_id, circuitRestSec: lead.circuit_rest_sec ?? null } : {}),
      }, true);
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET technique = ?, technique_parent_id = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [lead.technique ?? null, leadId, stamp.at, stamp.deviceId, stamp.hlc, id]);
      await renumber(lead.workout_id);
      if (lead.circuit_id) await reorderCircuit(lead.workout_id, lead.circuit_id);
      return requireSetRow(id);
    },

    async addWarmupSets(workoutId, exerciseId, ramp) {
      await requireOpen(workoutId);
      for (const step of ramp) {
        const entry = { reps: step.reps, loadKg: step.loadKg, durationSec: null, rir: null };
        if (validateSetBounds(entry).length > 0) invalid('workout_set', workoutId);
      }
      const rows = await rawSets(workoutId);
      const firstIndex = rows.findIndex((s) => s.exercise_id === exerciseId);
      const first = rows[firstIndex];
      if (!first) throw new RepositoryError('not-found', 'workout_set', exerciseId);
      // Jamais en double : une série d'échauffement déjà présente (rampe insérée, séance copiée, choix d'Ali) l'emporte.
      if (ramp.length === 0 || rows.some((s) => s.exercise_id === exerciseId && s.set_kind === 'warmup')) return [];
      // Décale la première série de l'exercice et les suivantes, puis insère la rampe à leur place.
      for (const row of rows.slice(firstIndex)) {
        const stamp = stamper.next();
        await db.execute('UPDATE workout_set SET position = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [row.position + ramp.length, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
      }
      const created: string[] = [];
      for (const [i, step] of ramp.entries()) {
        const id = ids.next();
        await insertSet(workoutId, id, first.position + i, {
          exerciseId,
          exerciseName: first.exercise_name,
          setKind: 'warmup',
          targetRepsMin: step.reps,
          targetRepsMax: step.reps,
          targetLoadKg: step.loadKg,
          targetRestSec: null,
          ...(first.circuit_id ? { circuitId: first.circuit_id, circuitRestSec: first.circuit_rest_sec ?? null } : {}),
        });
        created.push(id);
      }
      await renumber(workoutId);
      if (first.circuit_id) await reorderCircuit(workoutId, first.circuit_id);
      const out: WorkoutSet[] = [];
      for (const id of created) out.push(await requireSetRow(id));
      return out;
    },

    async updateSet(setId, patch) {
      const row = await requireSet(setId);
      await distanceOnOpen(row, patch);
      const kind = patch.setKind ?? (row.set_kind as SetKind);
      if (!(SET_KINDS as readonly string[]).includes(kind)) invalid('workout_set', setId);
      // MYO-0340 (D-1170) : technique d'une série de travail, jamais d'une mini-série (dont la technique suit l'activation).
      const technique = patch.technique === undefined ? ((row.technique ?? null) as SetTechnique | null) : patch.technique;
      const mini = (row.technique_parent_id ?? null) !== null;
      if (patch.technique !== undefined && patch.technique !== (row.technique ?? null) && (mini || (technique !== null && !(SET_TECHNIQUES as readonly string[]).includes(technique)))) invalid('workout_set', setId);
      if (technique !== null && kind !== 'work') invalid('workout_set', setId);
      const entry = mergedEntry(row, patch);
      const min = patch.targetRepsMin === undefined ? row.target_reps_min : patch.targetRepsMin;
      const max = patch.targetRepsMax === undefined ? row.target_reps_max : patch.targetRepsMax;
      const load = patch.targetLoadKg === undefined ? row.target_load_kg : patch.targetLoadKg;
      const issues = row.done === 1 ? validateSetEntry(entry, kind) : validateSetBounds(entry);
      if (
        issues.length > 0 ||
        !isIntOrNull(min, 1, 999) ||
        !isIntOrNull(max, 1, 999) ||
        (min !== null && max !== null && max < min) ||
        (load !== null && !(Number.isFinite(load) && load >= 0 && load <= 1000))
      ) {
        invalid('workout_set', setId);
      }
      const stamp = stamper.next();
      await db.execute(
        `UPDATE workout_set SET set_kind = ?, reps = ?, load_kg = ?, duration_sec = ?, rir = ?, distance_m = ?, target_reps_min = ?, target_reps_max = ?, target_load_kg = ?,
           ${hasMyoColumns(row) ? 'technique = ?, side_left = ?, side_right = ?, ' : ''}updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
        [kind, entry.reps, entry.loadKg, entry.durationSec, entry.rir, entry.distanceM ?? null, min, max, load, ...(hasMyoColumns(row) ? [technique, entry.sides?.left ?? null, entry.sides?.right ?? null] : []), stamp.at, stamp.deviceId, stamp.hlc, setId],
      );
      // Q-139 A (D-1313) : activation changée de type (autre technique, ou plus de technique) : ses mini-séries sont retirées avec elle.
      if (!mini && (row.technique ?? null) !== null && technique !== row.technique) await removeMinis(setId, row.workout_id);
      return requireSetRow(setId);
    },

    async validateSet(setId, entryInput) {
      const row = await requireSet(setId);
      await distanceOnOpen(row, entryInput ?? {});
      const entry = mergedEntry(row, entryInput ?? {});
      if (validateSetEntry(entry, row.set_kind as SetKind).length > 0) invalid('workout_set', setId);
      const stamp = stamper.next();
      await db.execute(
        `UPDATE workout_set SET reps = ?, load_kg = ?, duration_sec = ?, rir = ?, distance_m = ?, ${hasMyoColumns(row) ? 'side_left = ?, side_right = ?, ' : ''}done = 1, done_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
        [entry.reps, entry.loadKg, entry.durationSec, entry.rir, entry.distanceM ?? null, ...(hasMyoColumns(row) ? [entry.sides?.left ?? null, entry.sides?.right ?? null] : []), stamp.at, stamp.at, stamp.deviceId, stamp.hlc, setId],
      );
      return requireSetRow(setId);
    },

    async unvalidateSet(setId) {
      const before = await requireSet(setId);
      const stamp = stamper.next();
      // SEANCE-0292 (C-072, D-519) : une série validée rouverte est tracée (corrected_at) ; une série à faire reste telle quelle.
      // DATA-0293 (Q-13 B) : les valeurs d'avant sont gardées (corrected_from) ; une série à faire garde la valeur qu'elle avait.
      await db.execute('UPDATE workout_set SET done = 0, done_at = NULL, corrected_at = CASE WHEN done = 1 THEN ? ELSE corrected_at END, corrected_from = CASE WHEN done = 1 THEN ? ELSE corrected_from END, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [
        stamp.at,
        serializeCorrectedFrom({ reps: before.reps, loadKg: before.load_kg, durationSec: before.duration_sec, rir: before.rir }),
        stamp.at,
        stamp.deviceId,
        stamp.hlc,
        setId,
      ]);
      return requireSetRow(setId);
    },

    async setDistance(setId, distanceM) {
      const row = await requireSet(setId);
      await requireOpen(row.workout_id);
      if (distanceM !== null && !(Number.isFinite(distanceM) && distanceM >= 0 && distanceM <= DISTANCE_MAX_M)) invalid('workout_set', setId);
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET distance_m = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [distanceM, stamp.at, stamp.deviceId, stamp.hlc, setId]);
      return requireSetRow(setId);
    },

    async removeSet(setId) {
      const row = await requireSet(setId);
      await markSetDeleted(setId);
      // Q-139 A (D-1313) : une activation retirée emporte ses mini-séries (confirmées à l'écran).
      const minis = (row.technique ?? null) === null ? [] : await db.select<{ id: string }>('SELECT id FROM workout_set WHERE technique_parent_id = ? AND deleted_at IS NULL', [setId]);
      for (const m of minis) await markSetDeleted(m.id);
      await renumber(row.workout_id);
    },

    async restoreSet(setId, anchor) {
      const row = (await db.select<SetRow>('SELECT * FROM workout_set WHERE id = ?', [setId]))[0];
      if (!row) throw new RepositoryError('not-found', 'workout_set', setId);
      const workout = await requireOpen(row.workout_id);
      // Pendant la pause, la saisie est suspendue (D-779) : l'annulation aussi.
      if (row.deleted_at === null || typeof workout.paused_at === 'string') invalid('workout_set', setId);
      const rows = await rawSets(row.workout_id);
      // Même borne qu'un ajout : l'agrégat publié d'un bloc ne dépasse jamais WORKOUT_SETS_MAX séries.
      if (rows.length >= WORKOUT_SETS_MAX) invalid('workout_set', row.workout_id);
      const order = restoreOrder(rows.map(rowToSet), rowToSet(row), anchor);
      if (order === null) throw new RepositoryError('conflict', 'workout_set', setId);
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.deviceId, stamp.hlc, setId]);
      await applyOrder(order);
      return requireSetRow(setId);
    },

    async startRest({ seconds }) {
      const row = await requireRunningRow();
      if (!isRestSeconds(seconds)) invalid('workout', row.id);
      const written = await writeRest(row.id, (now) => ({ endAt: restEndAt(now, seconds), seconds }));
      return { workoutId: row.id, endAt: written.endAt ?? '', seconds };
    },

    async extendRest(addSeconds = REST_EXTEND_SEC) {
      const row = await requireRunningRow();
      if (!isRestSeconds(addSeconds)) invalid('workout', row.id);
      const written = await writeRest(row.id, (now) => {
        const running = row.rest_timer_end_at !== null && Date.parse(row.rest_timer_end_at) > now;
        return { endAt: extendRestEnd(row.rest_timer_end_at, now, addSeconds), seconds: running ? row.rest_timer_seconds + addSeconds : addSeconds };
      });
      return { workoutId: row.id, endAt: written.endAt ?? '', seconds: written.seconds };
    },

    async skipRest() {
      const row = await rawOpen();
      if (!row || row.rest_timer_end_at === null) return;
      await writeRest(row.id, () => ({ endAt: null, seconds: row.rest_timer_seconds }));
    },

    getRest: async () => {
      const row = await rawOpen();
      return row ? toRest(row) : null;
    },

    async pauseWorkout(id) {
      const row = await requireOpen(id);
      if (typeof row.paused_at !== 'string') {
        const stamp = stamper.next();
        // Le repos en cours est annulé dans la même écriture (séance ouverte : rien n'est capturé ni publié, D-27).
        // Cumul nul (séance jamais mise en pause) : écrit 0 dès la première pause.
        await db.execute('UPDATE workout SET paused_at = ?, paused_ms = ?, rest_timer_end_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, row.paused_ms ?? 0, stamp.at, stamp.deviceId, stamp.hlc, id]);
      }
      return loadOrThrow(id);
    },

    async resumeWorkout(id) {
      const row = await requireOpen(id);
      if (typeof row.paused_at === 'string') {
        const stamp = stamper.next();
        const next = endPause({ pausedAt: row.paused_at, pausedMs: row.paused_ms ?? 0 }, Date.parse(stamp.at));
        await db.execute('UPDATE workout SET paused_at = NULL, paused_ms = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [next.pausedMs, stamp.at, stamp.deviceId, stamp.hlc, id]);
      }
      return loadOrThrow(id);
    },

    async discard(id) {
      await requireOpen(id);
      for (const row of await rawSets(id)) await markSetDeleted(row.id);
      // I2-01 (relecture de la #61, D-27) : les décisions de la séance abandonnée, jamais publiées (déclencheurs gardés), disparaissent.
      await db.execute('DELETE FROM recommendation_decision WHERE workout_id = ?', [id]);
      const stamp = stamper.next();
      await db.execute('UPDATE workout SET rest_timer_end_at = NULL, deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id]);
    },

    // --- I1-03 -----------------------------------------------------------------------------------------------------------------------

    async close(workoutId, options) {
      const outer = atomic((r) => r.close(workoutId, options));
      if (outer) return outer;
      const row = await rawWorkout(workoutId);
      if (!row) throw new RepositoryError('not-found', 'workout', workoutId);
      if (row.ended_at === null) {
        const sets = await rawSets(workoutId);
        if (!sets.some((s) => s.done === 1)) invalid('workout', workoutId);
        // Un seul tampon pour tout l'agrégat (un hlc : un groupe jamais coupé, ni à l'écriture ni à la lecture).
        const stamp = stamper.next();
        // FIX-0320a (D-1014) : séance restée ouverte close à l'heure de sa dernière activité ; heure hors de [début, geste] refusée.
        const endedAt = options?.endedAt ?? stamp.at;
        const endMs = Date.parse(endedAt);
        if (options?.endedAt !== undefined && (!Number.isFinite(endMs) || endMs < Date.parse(row.started_at) || endMs > Date.parse(stamp.at))) invalid('workout', workoutId);
        // Séance encore ouverte : ces écritures ne sont pas capturées (déclencheurs gardés). Les séries retirées pendant la séance, jamais
        // publiées, disparaissent ; les autres prennent le tampon de la clôture (leurs anciens hlc peuvent être sous la tête déjà publiée).
        await db.execute('DELETE FROM workout_set WHERE workout_id = ? AND deleted_at IS NOT NULL', [workoutId]);
        await db.execute('UPDATE workout_set SET updated_at = ?, device_id = ?, hlc = ? WHERE workout_id = ?', [stamp.at, stamp.deviceId, stamp.hlc, workoutId]);
        // I2-01 : les décisions prises pendant la séance suivent l'agrégat (même tampon ; mises en file par `sync_workout_close_decisions_au`).
        await db.execute('UPDATE recommendation_decision SET updated_at = ?, device_id = ?, hlc = ? WHERE workout_id = ?', [stamp.at, stamp.deviceId, stamp.hlc, workoutId]);
        // SESS-0302 (D-658) : clôture pendant une pause : la pause en cours rejoint le cumul, avant la clôture (ligne publiée entière ensuite).
        if (typeof row.paused_at === 'string') {
          const folded = endPause({ pausedAt: row.paused_at, pausedMs: row.paused_ms ?? 0 }, endMs);
          await db.execute('UPDATE workout SET paused_at = NULL, paused_ms = ? WHERE id = ? AND ended_at IS NULL', [folded.pausedMs, workoutId]);
        }
        // Clôture : le déclencheur `sync_workout_au` met en file la séance et toutes ses séries (« * »), dans cette instruction.
        await db.execute('UPDATE workout SET ended_at = ?, rest_timer_end_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ? AND ended_at IS NULL', [
          endedAt,
          stamp.at,
          stamp.deviceId,
          stamp.hlc,
          workoutId,
        ]);
      }
      const workout = await loadOrThrow(workoutId);
      return { workout, summary: await summaryOf(workout), routineDiff: await diffFor(workout), alreadyClosed: row.ended_at !== null };
    },

    getClosed: async (id) => {
      const w = await load(id);
      return w && w.endedAt !== null ? w : null;
    },

    async summary(workoutId) {
      const workout = await loadOrThrow(workoutId);
      return await summaryOf(workout);
    },

    async correctSet(setId, patch) {
      const row = (await db.select<SetRow>('SELECT * FROM workout_set WHERE id = ? AND deleted_at IS NULL', [setId]))[0];
      if (!row) throw new RepositoryError('not-found', 'workout_set', setId);
      await requireClosed(row.workout_id);
      const kind = patch.setKind ?? (row.set_kind as SetKind);
      if (!(SET_KINDS as readonly string[]).includes(kind)) invalid('workout_set', setId);
      // Relecture #354 (2) : comme `updateSet`, une activation ou une mini-série reste une série de travail (son type ne change pas).
      if ((row.technique ?? null) !== null && kind !== row.set_kind) invalid('workout_set', setId);
      const entry = mergedEntry(row, patch);
      if ((row.done === 1 ? validateSetEntry(entry, kind) : validateSetBounds(entry)).length > 0) invalid('workout_set', setId);
      const difficulty = patch.difficulty === undefined ? (row.difficulty ?? null) : patch.difficulty;
      if (difficulty !== null && !(DIFFICULTIES as readonly string[]).includes(difficulty)) invalid('workout_set', setId);
      const unchanged =
        kind === row.set_kind &&
        entry.reps === row.reps &&
        entry.loadKg === row.load_kg &&
        entry.durationSec === row.duration_sec &&
        entry.rir === row.rir &&
        (entry.distanceM ?? null) === (row.distance_m ?? null) &&
        (entry.sides?.left ?? null) === (row.side_left ?? null) &&
        (entry.sides?.right ?? null) === (row.side_right ?? null) &&
        difficulty === (row.difficulty ?? null);
      if (unchanged) return rowToSet(row);
      const stamp = stamper.next();
      // MOTEUR-0311 (Q-56 A, D-989) : la distance se corrige comme la charge (déclencheur propre `sync_workout_set_distance_au`, 0027) ; sa valeur d'avant rejoint `corrected_from`.
      // MYO-0340 (D-1170) : côtés corrigés avec les répétitions (déclencheur propre `sync_workout_set_sides_au`, 0030).
      await db.execute(`UPDATE workout_set SET set_kind = ?, reps = ?, load_kg = ?, duration_sec = ?, rir = ?, distance_m = ?, ${hasMyoColumns(row) ? 'side_left = ?, side_right = ?, ' : ''}difficulty = ?, corrected_at = ?, corrected_from = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`, [
        kind,
        entry.reps,
        entry.loadKg,
        entry.durationSec,
        entry.rir,
        entry.distanceM ?? null,
        ...(hasMyoColumns(row) ? [entry.sides?.left ?? null, entry.sides?.right ?? null] : []),
        difficulty,
        stamp.at,
        // Relecture #354 (4) : la valeur d'avant garde aussi les côtés (répétitions d'avant lues comme à l'écran, côté le plus faible).
        serializeCorrectedFrom({ ...weakSideValues(row.reps, row.duration_sec, sidesOf(row)), loadKg: row.load_kg, rir: row.rir, distanceM: row.distance_m ?? null, ...((s) => (s === null ? {} : { sides: s }))(sidesOf(row)) }),
        stamp.at,
        stamp.deviceId,
        stamp.hlc,
        setId,
      ]);
      return requireSetRow(setId);
    },

    async deleteClosed(id) {
      const outer = atomic((r) => r.deleteClosed(id));
      if (outer) return outer;
      await requireClosed(id);
      const stamp = stamper.next();
      await db.execute('UPDATE workout_set SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE workout_id = ? AND deleted_at IS NULL', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id]);
      // I2-01 : décisions de la séance supprimées avec elle (enfants publiés, comme les séries).
      await db.execute('UPDATE recommendation_decision SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE workout_id = ? AND deleted_at IS NULL', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id]);
      await db.execute('UPDATE workout SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id]);
    },

    async routineChanges(workoutId) {
      return diffFor(await loadOrThrow(workoutId));
    },

    async applyRoutineUpdate(workoutId) {
      const outer = atomic((r) => r.applyRoutineUpdate(workoutId));
      if (outer) return outer;
      await requireClosed(workoutId);
      const workout = await loadOrThrow(workoutId);
      const day = await dayOf(workout);
      const diff = routineDiff(workout, day);
      if (!day || !diff.hasChanges) return diff;
      const routines = createTrainingRoutineRepository(db, stamper);
      for (const line of diff.removed) await routines.removeExercise(line.lineId);
      for (const change of diff.setsChanged) await routines.updateExercise(change.lineId, { sets: Math.min(change.to, SETS_MAX) });
      let position = Math.max(-1, ...day.exercises.map((l) => l.position));
      for (const added of diff.added) {
        position += 1;
        const repMin = added.repMin ?? DEFAULT_REP_MIN;
        await routines.addExercise(day.id, {
          id: ids.next(),
          exerciseId: added.exerciseId,
          exerciseName: added.exerciseName,
          sets: Math.min(added.sets, SETS_MAX),
          repMin,
          repMax: Math.max(repMin, added.repMax ?? DEFAULT_REP_MAX),
          rir: null,
          restSec: added.restSec ?? DEFAULT_REST_SEC,
          position,
        });
      }
      return diff;
    },
  };
}

/** Cibles d'une ligne ajoutée à la routine quand la séance n'en avait pas (fourchette et repos usuels de la bibliothèque). */
const DEFAULT_REP_MIN = 8;
const DEFAULT_REP_MAX = 12;
const DEFAULT_REST_SEC = 120;
