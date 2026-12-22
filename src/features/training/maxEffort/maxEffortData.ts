import { DEFAULT_GENERATION_CONFIG, DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import { bodyLoadOf, type BodyLoad } from '../../../domain/training/estimate1rm';
import { isLowRecovery } from '../../../domain/training/constraints';
import { injuryAvoidance } from '../../../domain/training/injuries';
import { loadGrid } from '../../../domain/training/loadGrid';
import { maxEffortDoneDays, maxEffortMovements, maxEffortOffer, maxEffortPlanFor, maxEffortPlannedSets, maxEffortWindow, recalibrationOf } from '../../../domain/training/maxEffort';
import type { PlannedSet } from '../../../domain/training/session';
import type { Exercise, RoutineDay } from '../../../domain/training/types';
import { isAssistedEquipment } from '../../../domain/training/assisted';
import type { LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { MesocycleRecord } from '../../../db/repositories/mesocycleRepository';
import type { WorkoutWithSets } from '../../../domain/training';
import { logFailure } from '../../../platform/desktop/log';
import { loadInjuries } from '../../settings/injuries/injuriesStore';
import { bodyweightNow } from '../session/prescriptionContext';
import { readTrainingData } from '../trainingState';
import { localDayOf } from '../cycle/currentCycle';

/**
 * MAX-0340 (BL-225, D-1053 ; D-1244 à D-1250) : lecture de la séance effort maximal proposée et gestes (lancer, ignorer). Module chargé à la
 * demande par la carte « Séance du jour » et le bilan de l'écran Cycle : rien du moteur dans le départ. Règles : src/domain/training/maxEffort.ts.
 */

export interface MaxEffortProposal {
  readonly kind: 'offer' | 'postponed';
  readonly cycleId: string;
  readonly blockIndex: number;
  readonly routineId: string;
  readonly dayId: string;
  readonly dayName: string;
  /** Séries de la séance (rampe puis AMRAP par mouvement), dans l'ordre des mouvements. */
  readonly plan: readonly PlannedSet[];
  /** Noms des mouvements testés, dans l'ordre. */
  readonly names: readonly string[];
  /** Recovery du jour (reportée) ; null : autre donnée basse ou inconnue. */
  readonly recovery: number | null;
}

/**
 * Proposition du jour pour le cycle `record` ; null : rien à proposer (hors fenêtre, refusée, faite, aucun mouvement testable). Gênes illisibles :
 * l'erreur remonte, rien n'est proposé (un mouvement évité ne serait plus reconnu) ; l'appelant journalise.
 */
export async function loadMaxEffortProposal(access: DataAccess, record: MesocycleRecord, today: LocalDate): Promise<MaxEffortProposal | null> {
  const window = maxEffortWindow(record, today, DEFAULT_GENERATION_CONFIG);
  if (window === null) return null;
  const [routine, closed, data, injuries, recoveryDay, bodyweightKg] = await Promise.all([
    (await access.repos.trainingRoutines()).get(record.routineId),
    (await access.repos.workouts()).listClosed(50),
    readTrainingData(access),
    loadInjuries(access.repos),
    access.repos
      .recovery()
      .then((repo) => repo.getDay(today))
      .catch((error: unknown) => {
        logFailure('training', error);
        return null;
      }),
    bodyweightNow(access),
  ]);
  if (routine === null) return null;
  const exerciseOf = (id: string): Exercise | undefined => data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id);
  const all = routine.days.flatMap((d) => d.exercises.map((l) => exerciseOf(l.exerciseId))).filter((e): e is Exercise => e !== undefined);
  const avoided = injuryAvoidance(injuries, all);
  const progression = await access.repos.progression();
  const plans = new Map<string, { readonly plan: PlannedSet[]; readonly names: string[] }>();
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
    const names: string[] = [];
    for (const id of ids) {
      const e = exerciseOf(id);
      const line = day.exercises.find((l) => l.exerciseId === id);
      if (e === undefined || line === undefined) continue;
      // Q-165 C (D-1343) : 85 % du 1RM borné, un seul 1RM partout ; lesté : charge totale moins le corps (Q-175 A, D-1355).
      const p = maxEffortPlanFor(await progression.history(id), loadGrid(e.equipment, data.active)?.loads ?? null, DEFAULT_PROGRESSION_CONFIG, e, bodyweightKg);
      if (p === null) continue;
      plan.push(...maxEffortPlannedSets(id, line.exerciseName, p));
      names.push(line.exerciseName);
    }
    if (plan.length > 0) plans.set(day.id, { plan, names });
  }
  const eligibleDayIds = [...routine.days].sort((a, b) => a.dayOrder - b.dayOrder).map((d) => d.id).filter((id) => plans.has(id));
  const done = closed.filter((w) => w.maxEffort === true && w.routineId === routine.id).map((w) => ({ dayId: w.routineDayId, day: localDayOf(Date.parse(w.startedAt)) }));
  const doneDayIds = maxEffortDoneDays(record, window.blockIndex, done, DEFAULT_GENERATION_CONFIG);
  const summary = recoveryDay?.summary ?? null;
  const snapshot = summary === null ? null : { recovery: summary.recovery ?? null, sleepHours: null, restingHrDelta: null };
  const offer = maxEffortOffer({ spec: record, today, config: DEFAULT_GENERATION_CONFIG, lowRecovery: isLowRecovery(snapshot, DEFAULT_PROGRESSION_CONFIG), eligibleDayIds, doneDayIds });
  if (offer.kind === 'none') return null;
  const day = routine.days.find((d) => d.id === offer.dayId) as RoutineDay;
  const chosen = plans.get(offer.dayId) as { readonly plan: PlannedSet[]; readonly names: string[] };
  return { kind: offer.kind, cycleId: record.id, blockIndex: offer.blockIndex, routineId: routine.id, dayId: day.id, dayName: day.name, plan: chosen.plan, names: chosen.names, recovery: snapshot?.recovery ?? null };
}

/** 1RM recalé d'un mouvement testé, pour le résumé de la séance. */
export interface RecalibrationLine {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly fromKg: number;
  readonly toKg: number;
  readonly bounded: 'up' | 'down' | null;
}

/** 1RM recalés par une séance effort maximal close, dans l'ordre des mouvements ; AMRAP raté ou sans 1RM d'avant : pas de ligne. */
export async function loadRecalibrations(access: DataAccess, workout: WorkoutWithSets): Promise<RecalibrationLine[]> {
  const names = new Map(workout.sets.filter((s) => s.setKind === 'work').map((s) => [s.exerciseId, s.exerciseName]));
  const [progression, bodyLoads] = await Promise.all([access.repos.progression(), maxEffortBodyLoads(access, [...names.keys()])]);
  const lines = await Promise.all(
    [...names].map(async ([exerciseId, exerciseName]) => {
      const found = recalibrationOf(await progression.history(exerciseId), workout.id, DEFAULT_PROGRESSION_CONFIG, bodyLoads.get(exerciseId) ?? null);
      return found === null ? [] : [{ exerciseId, exerciseName, ...found }];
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

/** Lance la séance effort maximal du jour proposé (séries de la proposition, séance marquée). */
export async function startMaxEffort(access: DataAccess, proposal: MaxEffortProposal): Promise<void> {
  await access.transaction(async (repos) => {
    await (await repos.workouts()).start({ source: 'routine', routineId: proposal.routineId, dayId: proposal.dayId, maxEffortPlan: proposal.plan });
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
