import type { AchievementsInput, OneRmExercise } from '../../domain/training/achievements';
import { dumbbellsHeld } from '../../domain/training/dumbbellPair';
import { loadUnavailable } from '../../domain/training/exerciseSheet';
import type { ReferenceLift, StrengthExercise } from '../../domain/training/strengthScore';
import type { ExerciseMetric, ExerciseSession } from '../../domain/training/types';
import type { IsoDateTime, LocalDate } from '../../domain/types';
import type { FirstWeekday } from '../../domain/week';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { CONSTANCY_TABLES, readConstancy } from './constancyData';
import { reportRead } from '../training/historyReport';

/**
 * SUCCES-0340 (D-1255) : lecture de l'historique d'où les succès sont recalculés (aucune table propre) : constance, cycles, historique clos
 * de chaque exercice fait, mouvements de référence, profil et pesées. Partagée par Progrès › Entraînement et le résumé de fin de séance
 * (blocs à la demande, jamais dans le départ).
 */

/** Tables lues : un lot reçu qui en touche une relit les succès. */
export const ACHIEVEMENT_TABLES = [...new Set([...CONSTANCY_TABLES, 'workout_set', 'exercise', 'profile', 'body_weight', 'recommendation_decision'])];

const EPOCH = '1970-01-01T00:00:00.000Z' as IsoDateTime;
/** Toutes les pesées : le Strength Score est rejoué à la date de chaque séance, depuis la première (relecture de #360). */
const ALL_WEIGH_INS = Number.MAX_SAFE_INTEGER;

interface CatalogExercise {
  readonly id: string;
  readonly nameFr: string;
  readonly metric: ExerciseMetric;
  readonly bodyweightFraction: number | null;
  readonly equipment: readonly string[];
  readonly strengthStandardKey?: string | null;
}

export interface AchievementsData {
  readonly input: AchievementsInput;
  /** Exercices tenus avec deux haltères (charge affichée « 2 × », D-261). */
  readonly pairs: ReadonlySet<string>;
}

export async function readAchievements(access: DataAccess, today: LocalDate, firstWeekday: FirstWeekday): Promise<AchievementsData> {
  const [catalogModule, referenceModule, customsRepo, workoutsRepo, progression, profileRepo, weightsRepo, mesocycleRepo] = await Promise.all([
    import('../../../content/exercises/exercises.json'),
    import('../../../content/strength/standards.json'),
    access.repos.exercises(),
    access.repos.workouts(),
    access.repos.progression(),
    access.repos.profile(),
    access.repos.bodyWeights(),
    access.repos.mesocycles(),
  ]);
  const [customs, workouts, profile, weights, cycles, constancyData] = await Promise.all([
    customsRepo.list({ includeDeleted: true }),
    workoutsRepo.closedSince(EPOCH),
    profileRepo.get(),
    weightsRepo.listRecent(ALL_WEIGH_INS),
    mesocycleRepo.list(),
    readConstancy(access),
  ]);
  const catalog = catalogModule.default.exercises as unknown as readonly CatalogExercise[];
  const known = new Map<string, CatalogExercise>();
  for (const x of [...catalog, ...customs]) known.set(x.id, x);
  const ids = [...new Set(workouts.flatMap((w) => w.sets.map((s) => s.exerciseId)))].filter((id) => known.has(id)).sort();
  const histories = new Map<string, readonly ExerciseSession[]>(await Promise.all(ids.map(async (id) => [id, await progression.history(id, undefined, reportRead)] as const)));
  const oneRm: OneRmExercise[] = [];
  const pairs = new Set<string>();
  for (const id of ids) {
    const x = known.get(id) as CatalogExercise;
    if (loadUnavailable({ metric: x.metric, bodyweightFraction: x.bodyweightFraction, equipment: x.equipment }) !== null) continue;
    const held = dumbbellsHeld({ id, equipment: x.equipment }, undefined);
    if (held === 2) pairs.add(id);
    oneRm.push({ id, nameFr: x.nameFr, step: held === null ? 10 : 5, history: histories.get(id) ?? [] });
  }
  const lifts = (referenceModule.default as unknown as { readonly lifts: readonly ReferenceLift[] }).lifts;
  const strengthExercises: StrengthExercise[] = catalog.flatMap((x) =>
    typeof x.strengthStandardKey === 'string' && histories.has(x.id) ? [{ id: x.id, nameFr: x.nameFr, key: x.strengthStandardKey, history: histories.get(x.id) ?? [] }] : [],
  );
  return {
    input: {
      today,
      streak: { days: constancyData.days, target: constancyData.target, pauses: constancyData.pauses, firstWeekday },
      cycles,
      oneRm,
      strength: { sex: profile?.sex ?? null, weighIns: weights.map((w) => ({ date: w.date as LocalDate, kg: w.kg })), lifts, exercises: strengthExercises },
    },
    pairs,
  };
}
