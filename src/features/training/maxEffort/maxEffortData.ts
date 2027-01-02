import { DEFAULT_GENERATION_CONFIG, DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import { bodyLoadOf, type BodyLoad } from '../../../domain/training/estimate1rm';
import { injuryAvoidance } from '../../../domain/training/injuries';
import { loadGrid } from '../../../domain/training/loadGrid';
import { ballastOf } from '../../../domain/training/exerciseSheet';
import { maxEffortDoneDays, maxEffortMovements, maxEffortReplaces, maxEffortSeatFree, maxEffortOffer, maxEffortPlanFor, maxEffortPlannedSets, maxEffortWindow, recalibrationOf, type MaxEffortPlan } from '../../../domain/training/maxEffort';
import { RESTING_HR_WINDOW_DAYS, maxEffortPostponements, recoveryReadFor, type MaxEffortPostponement, type RecoveryDayView } from '../../../domain/training/maxEffortRecovery';
import { parseImportTrouble } from '../../../domain/recovery/importTrouble';
import { addDays } from '../../../domain/localDate';
import type { PlannedSet } from '../../../domain/training/session';
import type { Exercise, RoutineDay } from '../../../domain/training/types';
import { isAssistedEquipment } from '../../../domain/training/assisted';
import type { LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { MesocycleRecord } from '../../../db/repositories/mesocycleRepository';
import type { WorkoutWithSets } from '../../../domain/training';
import { logFailure } from '../../../platform/desktop/log';
import { loadInjuries } from '../../settings/injuries/injuriesStore';
import { heldFor, type Held } from '../loadDisplay';
import { bodyweightNow, readBodyweight } from '../session/prescriptionContext';
import { readTrainingData } from '../trainingState';
import { localDayOf } from '../cycle/currentCycle';
import { reportRead } from '../historyReport';

/**
 * MAX-0340 (BL-225, D-1053 ; D-1244 à D-1250) : lecture de la séance effort maximal proposée et gestes (lancer, ignorer). Module chargé à la
 * demande par la carte « Séance du jour » et le bilan de l'écran Cycle : rien du moteur dans le départ. Règles : src/domain/training/maxEffort.ts.
 */

/** Q-229 B (D-1416) : mouvement testé et charge de son AMRAP. */
export interface MaxEffortMovement {
  readonly exerciseId: string;
  readonly name: string;
  readonly loadKg: number;
  readonly held: Held;
  /** Mouvement au poids du corps lesté : `loadKg` est le lest (0 : corps seul). */
  readonly ballast: boolean;
}

export interface MaxEffortProposal {
  /** Non proposée, et l'écran le dit : `unreadable` (D-1415) récupération illisible ; `importFailed` (D-1436, D-1447) import Santé en échec, score, sommeil ou FC du jour manquant ;
   *  `testedToday` (D-1438) un test est déjà fait aujourd'hui, `dayName` attend demain. */
  readonly kind: 'offer' | 'postponed' | 'testedToday' | 'unreadable' | 'importFailed';
  readonly cycleId: string;
  readonly blockIndex: number;
  readonly routineId: string;
  readonly dayId: string;
  readonly dayName: string;
  /** Séries de la séance (rampe puis AMRAP par mouvement), dans l'ordre des mouvements. */
  readonly plan: readonly PlannedSet[];
  /** Mouvements testés, dans l'ordre, avec la charge du test. */
  readonly movements: readonly MaxEffortMovement[];
  /** Raisons du report (D-1249, D-1414) ; vide si proposée ou récupération illisible. */
  readonly postponements: readonly MaxEffortPostponement[];
  /** Dernier jour de la fenêtre (D-1244) : rien ne sera reproposé demain. */
  readonly lastDay: boolean;
}

/**
 * Récupération du jour et des jours de la base de FC. Un jour ancien illisible : le jour même suffit au score et au sommeil, la base de FC vaut alors
 * comme insuffisante (elle ne reporte rien, D-1414). Jour même illisible : `unreadable` (D-1415). Chaque échec est journalisé.
 */
async function readRecoveryDays(access: DataAccess, today: LocalDate): Promise<readonly RecoveryDayView[] | 'unreadable'> {
  try {
    const repo = await access.repos.recovery();
    try {
      return (await repo.listDays(addDays(today, -RESTING_HR_WINDOW_DAYS), today)).map((d) => d.summary);
    } catch (error) {
      const now = await repo.getDay(today);
      logFailure('training', error);
      return now === null ? [] : [now.summary];
    }
  } catch (error) {
    logFailure('training', error);
    return 'unreadable';
  }
}

/**
 * D-1436 (Q-246 B) : échec gardé du dernier import Santé, tant que le fichier n'est pas lu (réglage LOCAL `recovery.importTrouble`, jamais connu du PC).
 * Les pas n'entrent pas dans la récupération : leur fichier ne compte pas. Import jamais réussi et aucun résumé : import non utilisé, rien (même règle
 * que la carte Récupération).
 */
async function healthImportFailed(access: DataAccess): Promise<boolean> {
  const trouble = parseImportTrouble(await access.repos.settings.get('recovery.importTrouble'));
  if (trouble === null || (trouble.whole === null && trouble.recomputeAt === null && !trouble.files.some((f) => f.type !== 'pas'))) return false;
  if ((await (await access.repos.recoverySamples()).listImportStates()).length > 0) return true;
  // Résumé présent mais illisible : il existe, l'échec compte.
  return (await access.repos.recovery()).latestDay().then(
    (latest) => latest !== null,
    () => true,
  );
}

/**
 * Proposition du jour pour le cycle `record` ; null : rien à proposer (hors fenêtre, refusée, faite, aucun mouvement testable). Gênes illisibles :
 * l'erreur remonte, rien n'est proposé (un mouvement évité ne serait plus reconnu) ; l'appelant journalise.
 */
export async function loadMaxEffortProposal(access: DataAccess, record: MesocycleRecord, today: LocalDate): Promise<MaxEffortProposal | null> {
  const window = maxEffortWindow(record, today, DEFAULT_GENERATION_CONFIG);
  if (window === null) return null;
  const [routine, closed, data, injuries, recoveryDays, importFailed, bodyweightKg] = await Promise.all([
    (await access.repos.trainingRoutines()).get(record.routineId),
    (await access.repos.workouts()).listClosed(50),
    readTrainingData(access),
    loadInjuries(access.repos),
    readRecoveryDays(access, today),
    healthImportFailed(access).catch((error: unknown) => {
      logFailure('training', error);
      return true;
    }),
    bodyweightNow(access),
  ]);
  if (routine === null) return null;
  const exerciseOf = (id: string): Exercise | undefined => data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id);
  const all = routine.days.flatMap((d) => d.exercises.map((l) => exerciseOf(l.exerciseId))).filter((e): e is Exercise => e !== undefined);
  const avoided = injuryAvoidance(injuries, all);
  const progression = await access.repos.progression();
  const plans = new Map<string, { readonly plan: PlannedSet[]; readonly movements: MaxEffortMovement[] }>();
  for (const day of [...routine.days].sort((a, b) => a.dayOrder - b.dayOrder)) {
    const ids = maxEffortMovements(
      day.exercises.flatMap((l) => {
        const e = exerciseOf(l.exerciseId);
        if (e === undefined) return [];
        const assisted = isAssistedEquipment(e.equipment);
        const isAvoided = avoided.patterns.includes(e.pattern) || avoided.exerciseIds.includes(e.id);
        return [{ exerciseId: l.exerciseId, position: l.position, pattern: e.pattern, kind: e.kind, metric: e.metric, assisted, avoided: isAvoided }];
      }),
    );
    const plan: PlannedSet[] = [];
    const movements: MaxEffortMovement[] = [];
    for (const id of ids) {
      const e = exerciseOf(id);
      const line = day.exercises.find((l) => l.exerciseId === id);
      if (e === undefined || line === undefined) continue;
      // Q-165 C (D-1343) : 85 % du 1RM borné, un seul 1RM partout ; lesté : charge totale moins le corps (Q-175 A, D-1355).
      const p = maxEffortPlanFor(await progression.history(id, undefined, reportRead), loadGrid(e.equipment, data.active)?.loads ?? null, DEFAULT_PROGRESSION_CONFIG, e, bodyweightKg);
      if (p === null) continue;
      plan.push(...maxEffortPlannedSets(id, line.exerciseName, p));
      movements.push({ exerciseId: id, name: line.exerciseName, loadKg: p.amrap.loadKg, held: heldFor(e, data.active), ballast: (e.bodyweightFraction ?? 0) > 0 });
    }
    if (plan.length > 0) plans.set(day.id, { plan, movements });
  }
  const eligibleDayIds = [...routine.days].sort((a, b) => a.dayOrder - b.dayOrder).map((d) => d.id).filter((id) => plans.has(id));
  const done = closed.filter((w) => w.maxEffort === true && w.routineId === routine.id).map((w) => ({ dayId: w.routineDayId, day: localDayOf(Date.parse(w.startedAt)) }));
  const doneDayIds = maxEffortDoneDays(record, window.blockIndex, done, DEFAULT_GENERATION_CONFIG);
  // D-1438 : un seul test par jour local, quelle que soit la routine.
  const testedToday = closed.some((w) => w.maxEffort === true && localDayOf(Date.parse(w.startedAt)) === today);
  // D-1414 : score, sommeil ou FC de repos ; D-1415 : lecture impossible, la protection n'a pas pu être vérifiée, la séance n'est pas proposée.
  const unreadable = recoveryDays === 'unreadable';
  const postponements = unreadable ? [] : maxEffortPostponements(recoveryDays, today, DEFAULT_PROGRESSION_CONFIG);
  const offer = maxEffortOffer({ spec: record, today, config: DEFAULT_GENERATION_CONFIG, lowRecovery: postponements.length > 0, eligibleDayIds, doneDayIds, testedToday });
  if (offer.kind === 'none') return null;
  const day = routine.days.find((d) => d.id === offer.dayId) as RoutineDay;
  const chosen = plans.get(offer.dayId) as { readonly plan: PlannedSet[]; readonly movements: MaxEffortMovement[] };
  const lastDay = maxEffortWindow(record, addDays(today, 1), DEFAULT_GENERATION_CONFIG)?.blockIndex !== window.blockIndex;
  return { kind: offer.kind === 'testedToday' ? offer.kind : unreadable ? 'unreadable' : offer.kind === 'offer' && importFailed && !recoveryReadFor(recoveryDays as readonly RecoveryDayView[], today) ? 'importFailed' : offer.kind, cycleId: record.id, blockIndex: offer.blockIndex, routineId: routine.id, dayId: day.id, dayName: day.name, plan: chosen.plan, movements: chosen.movements, postponements, lastDay };
}

/** D-1442 : test du remplaçant (rampe et série au maximum) ; `no` : il ne peut pas être testé ; null : aucune place de test à reprendre. */
export type ReplacementTest = MaxEffortPlan | 'no' | null;

/**
 * Remplaçant `exercise` d'un mouvement `fromId` de la séance ouverte : testé à sa place s'il respecte D-1246 (gênes relues) et a un 1RM connu.
 * Gênes illisibles : l'erreur remonte, rien n'est testé ; l'appelant journalise.
 */
export async function replacementTest(access: DataAccess, workout: WorkoutWithSets, fromId: string, exercise: Exercise): Promise<ReplacementTest> {
  if (!maxEffortSeatFree(workout, fromId, exercise.id)) return null;
  const [data, injuries, bodyweightKg, progression] = await Promise.all([readTrainingData(access), loadInjuries(access.repos), bodyweightNow(access), access.repos.progression()]);
  const avoid = injuryAvoidance(injuries, [exercise]);
  const present = new Set(workout.sets.map((s) => s.exerciseId));
  const others = (workout.maxEffortExercises ?? []).filter((id) => id !== fromId && present.has(id)).flatMap((id) => data.content.catalog.get(id)?.pattern ?? data.allCustoms.find((c) => c.id === id)?.pattern ?? []);
  const line = { exerciseId: exercise.id, pattern: exercise.pattern, kind: exercise.kind, metric: exercise.metric, assisted: isAssistedEquipment(exercise.equipment), avoided: avoid.patterns.includes(exercise.pattern) || avoid.exerciseIds.includes(exercise.id) };
  if (!maxEffortReplaces(line, others)) return 'no';
  const history = await progression.history(exercise.id, undefined, reportRead);
  return maxEffortPlanFor(history, loadGrid(exercise.equipment, data.active)?.loads ?? null, DEFAULT_PROGRESSION_CONFIG, exercise, bodyweightKg) ?? 'no';
}

/**
 * 1RM recalé d'un mouvement testé, pour le résumé de la séance. Lesté (D-1408) : charge totale et lest équivalent (`ballastKg`, null : exercice
 * ordinaire) ; poids de corps inconnu (`noWeight`) ou illisible : aucun 1RM, la raison.
 */
export type RecalibrationLine = { readonly exerciseId: string; readonly exerciseName: string } & (
  | { readonly kind: 'value'; readonly fromKg: number; readonly toKg: number; readonly bounded: 'up' | 'down' | null; readonly ballastKg: number | null }
  | { readonly kind: 'noWeight' | 'weightUnreadable' }
);

/** 1RM recalés par une séance effort maximal close, dans l'ordre des mouvements ; AMRAP raté ou sans 1RM d'avant : pas de ligne. */
export async function loadRecalibrations(access: DataAccess, workout: WorkoutWithSets): Promise<RecalibrationLine[]> {
  const names = new Map(workout.sets.filter((s) => s.setKind === 'work').map((s) => [s.exerciseId, s.exerciseName]));
  const [progression, data, weight] = await Promise.all([
    access.repos.progression(),
    readTrainingData(access),
    readBodyweight(access).catch((error: unknown) => {
      logFailure('training', error);
      return 'unreadable' as const;
    }),
  ]);
  const lines = await Promise.all(
    [...names].map(async ([exerciseId, exerciseName]): Promise<RecalibrationLine[]> => {
      const e = data.content.catalog.get(exerciseId) ?? data.allCustoms.find((c) => c.id === exerciseId);
      const body = e === undefined ? null : bodyLoadOf({ bodyweightFraction: e.bodyweightFraction, assisted: isAssistedEquipment(e.equipment) }, weight === 'unreadable' ? null : weight);
      const found = recalibrationOf(await progression.history(exerciseId, undefined, reportRead), workout.id, DEFAULT_PROGRESSION_CONFIG, body);
      if (found === null) return [];
      if (body === null && (e?.bodyweightFraction ?? 0) > 0) return [{ exerciseId, exerciseName, kind: weight === 'unreadable' ? 'weightUnreadable' : 'noWeight' }];
      return [{ exerciseId, exerciseName, kind: 'value', ...found, ballastKg: body === null ? null : ballastOf(found.toKg, body.baseKg) }];
    }),
  );
  return lines.flat();
}

/** Poids de corps des exercices lestés ou assistés d'une séance, pour leur repère de clôture (Q-175 A, D-1355) ; poids inconnu : vide. */
export async function maxEffortBodyLoads(access: DataAccess, exerciseIds: readonly string[]): Promise<ReadonlyMap<string, BodyLoad>> {
  const [data, bodyweightKg] = await Promise.all([readTrainingData(access), bodyweightNow(access)]);
  const loads = new Map<string, BodyLoad>();
  for (const id of new Set(exerciseIds)) {
    const e = data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id);
    const body = e === undefined ? null : bodyLoadOf({ bodyweightFraction: e.bodyweightFraction, assisted: isAssistedEquipment(e.equipment) }, bodyweightKg);
    if (body !== null) loads.set(id, body);
  }
  return loads;
}

/**
 * Issue du lancement ; hors `started`, rien n'est écrit : `open` (une séance est déjà ouverte), `changed` (autre jour, mouvements ou charges que ceux
 * affichés), `gone` (faite, refusée, reportée, hors fenêtre ou cycle clos).
 */
export type MaxEffortStart = 'started' | 'open' | 'changed' | 'gone';

/**
 * Lance la séance effort maximal du jour proposé (séries de la proposition, séance marquée). La proposition est relue dans la transaction : un écran
 * resté ouvert ne lance jamais une séance qui ne vaut plus, ni un plan d'avant une gêne déclarée ou un 1RM changé.
 */
export async function startMaxEffort(access: DataAccess, proposal: MaxEffortProposal, today: LocalDate): Promise<MaxEffortStart> {
  return access.transaction(async (repos) => {
    const workouts = await repos.workouts();
    if ((await workouts.getOpen()) !== null) return 'open';
    const record = await (await repos.mesocycles()).get(proposal.cycleId);
    if (record === null || record.status !== 'active') return 'gone';
    const now = await loadMaxEffortProposal({ ...access, repos }, record, today);
    if (now === null || now.kind !== 'offer' || now.blockIndex !== proposal.blockIndex) return 'gone';
    if (now.dayId !== proposal.dayId || JSON.stringify(now.plan) !== JSON.stringify(proposal.plan)) return 'changed';
    await workouts.start({ source: 'routine', routineId: proposal.routineId, dayId: proposal.dayId, maxEffortPlan: now.plan });
    return 'started';
  });
}

/** Ignore la séance effort maximal de ce bloc (refus publié sur le cycle, D-1245). Cycle changé entre-temps : rien n'est écrit. */
export async function ignoreMaxEffort(access: DataAccess, proposal: MaxEffortProposal): Promise<void> {
  await access.transaction(async (repos) => {
    const repo = await repos.mesocycles();
    const record = await repo.get(proposal.cycleId);
    if (record === null || record.status !== 'active') return;
    await repo.save(record.id, { ...record, maxEffortIgnoredBlock: proposal.blockIndex });
  });
}
