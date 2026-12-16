import { reviewCycleMarker } from '../../domain/review/weeklyReview';
import { weekSummary, weekSummaryRange } from '../../domain/review/weekSummary';
import { loadFieldOf, type LoadField } from '../../domain/training/assisted';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { mesocycleState } from '../../domain/training/mesocycle';
import type { IsoDateTime, LocalDate } from '../../domain/types';
import type { FirstWeekday } from '../../domain/week';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { weekSummaryText } from '../../i18n/weekSummaryText';
import { localDayOf } from './constancyData';

/**
 * RESUME-0340 (BL-226, D-1054) : lecture seule des séances de la période (repositories) et texte du résumé. Tables lues : séances, séries,
 * exercices personnalisés (sens de la charge), cycles (décharge). AUCUNE table corporelle (poids, mensurations, récupération, photos) n'est
 * ouverte ici ; les notes de séance ne sont pas lues par le domaine (recopie champ par champ, D-1150).
 */

export const WEEK_SUMMARY_TABLES = ['workout', 'workout_set', 'exercise', 'mesocycle'] as const;

interface LoadFieldSource {
  readonly id: string;
  readonly metric: string;
  readonly equipment: readonly string[];
  readonly bodyweightFraction?: number | null;
}

const localMidnightIso = (day: LocalDate): IsoDateTime => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toISOString() as IsoDateTime;
};

export async function loadWeekSummaryText(access: DataAccess, today: LocalDate, first: FirstWeekday): Promise<string> {
  const { start, end } = weekSummaryRange(today, first);
  const repos = access.repos;
  const [exercisesModule, customsRepo, workoutsRepo, mesocyclesRepo] = await Promise.all([
    import('../../../content/exercises/exercises.json'),
    repos.exercises(),
    repos.workouts(),
    repos.mesocycles(),
  ]);
  const [customs, workouts, cycles] = await Promise.all([customsRepo.list({ includeDeleted: true }), workoutsRepo.closedSince(localMidnightIso(start)), mesocyclesRepo.list()]);
  // Records : mêmes règles que le résumé de séance (historique antérieur, aberrantes et assistés exclus).
  const summaries = await Promise.all(workouts.map(async (w) => ({ id: w.id, summary: await workoutsRepo.summary(w.id) })));

  const fields = new Map<string, LoadField>();
  const catalog = exercisesModule.default.exercises as readonly LoadFieldSource[];
  for (const x of [...catalog, ...(customs as readonly LoadFieldSource[])]) fields.set(x.id, loadFieldOf({ id: x.id, metric: x.metric, equipment: x.equipment, bodyweightFraction: x.bodyweightFraction ?? null }));
  const live = cycles.filter((c) => c.deletedAt === null).sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
  const deloadAt = (day: LocalDate): boolean => {
    const cycle = live.find((c) => c.startDate <= day);
    return cycle !== undefined && reviewCycleMarker(mesocycleState(cycle, day, DEFAULT_GENERATION_CONFIG))?.deload === true;
  };

  const summary = weekSummary({
    start,
    end,
    loadFieldOf: (id) => fields.get(id) ?? 'load',
    workouts: workouts.map((w) => {
      const day = localDayOf(Date.parse(w.startedAt));
      return { id: w.id, name: w.name, day, startedAt: w.startedAt, closed: w.endedAt !== null, deload: deloadAt(day), sets: w.sets };
    }),
    records: summaries.flatMap(({ id, summary: s }) => s.records.map((r) => ({ workoutId: id, exerciseName: r.exerciseName, kind: r.kind, value: r.value, previous: r.previous }))),
  });
  return weekSummaryText(summary);
}
