import type { BodySample } from '../../../domain/bodyProgress/period';
import { addDays } from '../../../domain/localDate';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { toMealEntryInput } from '../../../domain/nutrition/mealEntry';
import { monthBounds, type MonthlyReportInput, type ReportMonth } from '../../../domain/review/monthlyReport';
import type { ReferenceLift, StrengthExercise } from '../../../domain/training/strengthScore';
import type { MuscleWeight } from '../../../domain/training/types';
import type { IsoDateTime, LocalDate } from '../../../domain/types';
import type { FirstWeekday } from '../../../domain/week';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { localDayOf, readConstancy } from '../constancyData';
import { reportRead } from '../../training/historyReport';

/**
 * PDF-0330 (BL-210, D-1101) : lecture des données du bilan mensuel (repositories, lecture seule). Aucune règle ici : le modèle est calculé
 * par `monthlyReport` (domaine pur). Mêmes lectures que les écrans qui affichent ces valeurs (Progrès › Séances, Force, Corps, Récup ;
 * Nutrition), bornées au mois choisi.
 */

/** Pesées relues : de quoi couvrir les 12 mois proposés, plusieurs sources par jour comprises. */
export const MONTHLY_REPORT_WEIGHT_LIMIT = 1000;

export interface MonthlyReportLoaded {
  readonly input: MonthlyReportInput;
  readonly muscleName: (id: string) => string;
}

const localMidnightMs = (day: LocalDate): number => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).getTime();
};

export async function loadMonthlyReport(access: DataAccess, month: ReportMonth, today: LocalDate, firstWeekday: FirstWeekday): Promise<MonthlyReportLoaded> {
  const bounds = monthBounds(month, today);
  const endExclusiveMs = localMidnightMs(addDays(bounds.end, 1));
  const repos = access.repos;
  const [standardsModule, exercisesModule, musclesModule, profileRepo, weightsRepo, measuresRepo, progression, customsRepo, workoutsRepo, mealsRepo, completenessRepo, recoveryRepo, constancy] =
    await Promise.all([
      import('../../../../content/strength/standards.json'),
      import('../../../../content/exercises/exercises.json'),
      import('../../../../content/exercises/muscles.json'),
      repos.profile(),
      repos.bodyWeights(),
      repos.measurements(),
      repos.progression(),
      repos.exercises(),
      repos.workouts(),
      repos.mealEntries(),
      repos.dayCompleteness(),
      repos.recovery(),
      readConstancy(access),
    ]);
  const catalog = exercisesModule.default.exercises as readonly { readonly id: string; readonly nameFr: string; readonly muscles: readonly MuscleWeight[]; readonly strengthStandardKey: string | null }[];
  const keyed = catalog.filter((x): x is typeof x & { readonly strengthStandardKey: string } => x.strengthStandardKey !== null);
  const [profile, weights, measures, heights, customs, workouts, meals, declared, nights, exercises] = await Promise.all([
    profileRepo.get(),
    weightsRepo.listRecent(MONTHLY_REPORT_WEIGHT_LIMIT),
    measuresRepo.list(),
    measuresRepo.list('health_height_cm'),
    customsRepo.list({ includeDeleted: true }),
    workoutsRepo.closedSince(new Date(localMidnightMs(bounds.start)).toISOString() as IsoDateTime),
    mealsRepo.listBetween(bounds.start, bounds.end),
    completenessRepo.listBetween(bounds.start, bounds.end),
    recoveryRepo.listDays(bounds.start, bounds.end),
    Promise.all(keyed.map(async (x): Promise<StrengthExercise> => ({ id: x.id, nameFr: x.nameFr, key: x.strengthStandardKey, history: await progression.history(x.id, undefined, reportRead) }))),
  ]);
  const inMonth = workouts.filter((w) => Date.parse(w.startedAt) < endExclusiveMs);
  // Records : mêmes règles que le résumé de séance (BILAN-029), séance par séance.
  const summaries = await Promise.all(inMonth.map(async (w) => ({ day: localDayOf(Date.parse(w.startedAt)), summary: await workoutsRepo.summary(w.id) })));

  const muscles = new Map<string, readonly MuscleWeight[]>();
  for (const x of [...catalog, ...customs]) muscles.set(x.id, x.muscles.map((m) => ({ id: m.id, weight: m.weight })));
  const names = new Map((musclesModule.default as { readonly muscles: readonly { readonly id: string; readonly nameFr: string }[] }).muscles.map((m) => [m.id, m.nameFr]));
  const weighIns = [...weights]
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.measuredAt ?? '') < (b.measuredAt ?? '') ? -1 : (a.measuredAt ?? '') > (b.measuredAt ?? '') ? 1 : 0))
    .map((w) => ({ date: w.date, kg: w.kg }));
  const bodySamples: BodySample[] = [...measures, ...heights].map((m) => ({ kind: m.kind, date: m.day, value: m.value }));

  const input: MonthlyReportInput = {
    month,
    today,
    firstWeekday,
    weighIns,
    bodySamples,
    heightCm: profile?.heightCm ?? null,
    strength: { sex: profile?.sex ?? null, lifts: (standardsModule.default as unknown as { readonly lifts: readonly ReferenceLift[] }).lifts, exercises },
    endExclusiveMs,
    sessionDays: constancy.days,
    target: constancy.target,
    pauses: constancy.pauses,
    workouts: inMonth.map((w) => ({ day: localDayOf(Date.parse(w.startedAt)), sets: w.sets })),
    musclesOf: (id) => muscles.get(id) ?? null,
    records: summaries.flatMap(({ day, summary }) => summary.records.map((r) => ({ day, exerciseName: r.exerciseName, kind: r.kind, value: r.value }))),
    nutritionDays: aggregateDays(bounds.start, bounds.end, meals.map(toMealEntryInput), Object.fromEntries(declared)),
    recoveryDays: nights.map((n) => ({ day: n.summary.day, recovery: n.summary.recovery, hrvMs: n.summary.hrvMs, restingHr: n.summary.restingHr, sleepMinutes: n.summary.sleepMinutes })),
  };
  return { input, muscleName: (id) => names.get(id) ?? id };
}
