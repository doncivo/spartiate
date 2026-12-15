import { daysBetween, kindSeries, type BodySample } from '../bodyProgress/period';
import { MEASUREMENT_KINDS, measurementChange, type MeasurementKind } from '../bodyProgress/measurements';
import { bodyRatios, BODY_RATIOS, type BodyRatioKind } from '../bodyProgress/ratios';
import { addDays, daysInMonth, makeLocalDate } from '../localDate';
import { computeTrend } from '../nutrition/weightTrend';
import type { WeighIn } from '../nutrition/types';
import { recoveryTrends, type TrendDay } from '../recovery/trends';
import type { StrengthGroup, StrengthLevel } from '../training/config';
import type { MesocyclePause } from '../training/mesocycle';
import { adherence, trailingWeeks, weeklyMuscleVolume, type Adherence, type ProgressWorkout, type WeeklyTarget } from '../training/progressStats';
import { strengthScore, type StrengthInput } from '../training/strengthScore';
import type { MuscleWeight } from '../training/types';
import type { LocalDate } from '../types';
import type { FirstWeekday } from '../week';

/**
 * PDF-0330 (BL-210, D-1028, D-1101) : modèle du bilan mensuel, pur et sans horloge (le mois et aujourd'hui sont fournis). Chaque section
 * réutilise le calcul du domaine qui sert déjà à l'écran (tendance de poids, mesures, ratios, Strength Score, adhérence, volume, tendances de
 * récupération) sur les données du mois ; aucune règle recopiée. Une section sans donnée vaut `{ status: 'empty' }`, jamais un 0 ; un 0 n'est
 * écrit que s'il est un fait (aucun record dans un mois avec séances). Les entrées ne sont jamais modifiées.
 */

/** Mois `AAAA-MM`. */
export type ReportMonth = string;

export const MONTHLY_REPORT_CONFIG = {
  /** Mois proposés : le mois en cours et les 11 précédents. */
  months: 12,
  /** Muscles cités dans le volume du mois. */
  volumeTop: 8,
  /** Semaines couvertes par le volume : un mois en touche au plus 6. */
  volumeWeeks: 6,
} as const;

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isReportMonth = (value: string): value is ReportMonth => MONTH_RE.test(value);

/** Mois proposés, le plus récent d'abord (mois de `today` compris). */
export function reportMonths(today: LocalDate, count: number = MONTHLY_REPORT_CONFIG.months): ReportMonth[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const index = year * 12 + (month - 1) - i;
    return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

/** Mois choisi par défaut : le mois précédent (le premier mois complet). */
export const defaultReportMonth = (today: LocalDate): ReportMonth => reportMonths(today, 2)[1] ?? today.slice(0, 7);

export interface MonthBounds {
  readonly month: ReportMonth;
  readonly start: LocalDate;
  /** Dernier jour du mois, ou aujourd'hui pour le mois en cours. */
  readonly end: LocalDate;
  /** Vrai : mois en cours, arrêté à aujourd'hui. */
  readonly partial: boolean;
}

export function monthBounds(month: ReportMonth, today: LocalDate): MonthBounds {
  const match = MONTH_RE.exec(month);
  if (match === null) throw new RangeError(`mois invalide : ${month}`);
  const year = Number(match[1]);
  const m = Number(match[2]);
  const start = makeLocalDate(year, m, 1);
  const last = makeLocalDate(year, m, daysInMonth(year, m));
  const partial = today >= start && today < last;
  return { month, start, end: partial ? today : last, partial };
}

export type Section<T> = { readonly status: 'empty' } | ({ readonly status: 'ready' } & T);

export interface WeightSection {
  /** Tendance à la première et à la dernière pesée du mois (kg, au dixième). */
  readonly startKg: number;
  readonly endKg: number;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
  /** Fin moins début, au dixième ; `null` avec une seule pesée dans le mois. */
  readonly deltaKg: number | null;
  readonly weighIns: number;
}

export interface MeasurementLine {
  readonly kind: MeasurementKind;
  readonly value: number;
  readonly date: LocalDate;
  /** Changement depuis la mesure précédente (`measurementChange`) ; `null` sans mesure précédente. */
  readonly delta: number | null;
  readonly from: LocalDate | null;
}

export interface RatioLine {
  readonly kind: BodyRatioKind;
  readonly value: number;
  /** Évolution sur 4 semaines (`bodyRatios`) ; `null` : inconnue. */
  readonly delta: number | null;
}

export interface BodySection {
  readonly measurements: readonly MeasurementLine[];
  readonly ratios: readonly RatioLine[];
}

export type StrengthSection =
  | { readonly status: 'empty' }
  | { readonly status: 'unknown'; readonly reason: 'noSex' | 'noBodyweight' }
  | {
      readonly status: 'ready';
      readonly global: { readonly score: number; readonly level: StrengthLevel; readonly counted: number } | null;
      readonly bodyweightKg: number;
      readonly groups: readonly { readonly group: StrengthGroup; readonly score: number | null; readonly level: StrengthLevel | null; readonly liftName: string | null }[];
    };

export interface TrainingSection {
  readonly sessions: number;
  /** Adhérence des semaines complètes finissant au plus tard à `adherenceUntil` ; `null` : sans programme ou aucune semaine comptée. */
  readonly adherence: Adherence | null;
  readonly adherenceUntil: LocalDate;
  readonly volume: readonly { readonly muscleId: string; readonly sets: number }[];
}

export interface NutritionSection {
  /** Jours complets à énergie connue dans le mois. */
  readonly days: number;
  readonly kcal: number;
  readonly proteinG: number | null;
  readonly fatG: number | null;
  readonly carbG: number | null;
}

export interface MetricMean {
  readonly mean: number;
  readonly measured: number;
}

export interface RecoverySection {
  readonly recovery: MetricMean | null;
  readonly hrv: MetricMean | null;
  readonly restingHr: MetricMean | null;
  readonly sleepMinutes: MetricMean | null;
}

export interface MonthRecord {
  readonly day: LocalDate;
  readonly exerciseName: string;
  readonly kind: 'load' | 'set-volume';
  readonly value: number;
}

export type RecordsSection = { readonly status: 'noSession' } | { readonly status: 'ready'; readonly items: readonly MonthRecord[] };

export interface MonthlyReport {
  readonly bounds: MonthBounds;
  readonly weight: Section<WeightSection>;
  readonly body: Section<BodySection>;
  readonly strength: StrengthSection;
  readonly training: Section<TrainingSection>;
  readonly nutrition: Section<NutritionSection>;
  readonly recovery: Section<RecoverySection>;
  readonly records: RecordsSection;
}

export interface MonthlyReportInput {
  readonly month: ReportMonth;
  readonly today: LocalDate;
  readonly firstWeekday?: FirstWeekday;
  readonly weighIns: readonly WeighIn[];
  /** Mesures saisies et hauteurs de Santé (comme Progrès › Corps). */
  readonly bodySamples: readonly BodySample[];
  readonly heightCm: number | null;
  /** Entrée du Strength Score sans les pesées (filtrées ici à la fin du mois) ; historiques complets. */
  readonly strength: Omit<StrengthInput, 'weighIns'>;
  /** Instant (ms) du début local du jour qui suit la fin du bilan : seules les séances closes avant comptent pour le score. */
  readonly endExclusiveMs: number;
  /** Jour local du début de chaque séance close. */
  readonly sessionDays: readonly LocalDate[];
  readonly target: WeeklyTarget | null;
  readonly pauses: readonly MesocyclePause[];
  readonly workouts: readonly ProgressWorkout[];
  readonly musclesOf: (exerciseId: string) => readonly MuscleWeight[] | null;
  /** Records des séances closes (règles du résumé de séance), au jour local de la séance. */
  readonly records: readonly MonthRecord[];
  /** Jours du journal (`DayTotals`) ; seuls les jours complets à énergie connue comptent. */
  readonly nutritionDays: readonly { readonly date: LocalDate; readonly usableForTdee: boolean; readonly kcal: number | null; readonly proteinG: number | null; readonly fatG: number | null; readonly carbG: number | null }[];
  readonly recoveryDays: readonly TrendDay[];
}

const tenth = (n: number): number => Math.round(n * 10) / 10;
const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
const inRange = (day: LocalDate, b: MonthBounds): boolean => day >= b.start && day <= b.end;
const meanOf = (values: readonly number[]): number | null => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

function weightSection(input: MonthlyReportInput, b: MonthBounds): Section<WeightSection> {
  const trend = computeTrend(input.weighIns.filter((w) => w.date <= b.end));
  const month = trend.filter((p) => inRange(p.date, b));
  const first = month[0];
  const last = month.at(-1);
  if (first === undefined || last === undefined) return { status: 'empty' };
  const delta = first.date === last.date ? null : tenth(last.trend - first.trend);
  return {
    status: 'ready',
    startKg: tenth(first.trend),
    endKg: tenth(last.trend),
    startDate: first.date,
    endDate: last.date,
    deltaKg: delta === 0 ? 0 : delta,
    weighIns: new Set(month.map((p) => p.date)).size,
  };
}

function bodySection(input: MonthlyReportInput, b: MonthBounds): Section<BodySection> {
  const upToEnd = input.bodySamples.filter((s) => s.date <= b.end);
  const measurements: MeasurementLine[] = [];
  for (const kind of MEASUREMENT_KINDS) {
    const series = kindSeries(upToEnd, kind);
    const last = series.filter((p) => inRange(p.date, b)).at(-1);
    if (last === undefined) continue;
    const change = measurementChange(series);
    measurements.push({ kind, value: last.value, date: last.date, delta: change?.delta ?? null, from: change?.from ?? null });
  }
  const all = bodyRatios(upToEnd, input.heightCm, '4w', b.end);
  const ratios: RatioLine[] = [];
  for (const kind of BODY_RATIOS) {
    const r = all[kind];
    if (r.current.status !== 'known' || r.current.numeratorDate < b.start) continue;
    ratios.push({ kind, value: r.current.value, delta: r.evolution.status === 'known' ? r.evolution.delta : null });
  }
  return measurements.length === 0 && ratios.length === 0 ? { status: 'empty' } : { status: 'ready', measurements, ratios };
}

function strengthSection(input: MonthlyReportInput, b: MonthBounds): StrengthSection {
  const exercises = input.strength.exercises.map((x) => ({ ...x, history: x.history.filter((s) => Date.parse(s.endedAt) < input.endExclusiveMs) }));
  const result = strengthScore({ ...input.strength, exercises, weighIns: input.weighIns.filter((w) => w.date <= b.end) });
  if (input.strength.sex === null) return { status: 'unknown', reason: 'noSex' };
  if (result.bodyweightKg === null) return { status: 'unknown', reason: 'noBodyweight' };
  const groups = result.groups.map((g) => (g.kind === 'value' ? { group: g.group, score: g.score, level: g.level, liftName: g.lift.nameFr } : { group: g.group, score: null, level: null, liftName: null }));
  if (groups.every((g) => g.score === null)) return { status: 'empty' };
  return { status: 'ready', global: result.global, bodyweightKg: tenth(result.bodyweightKg), groups };
}

function trainingSection(input: MonthlyReportInput, b: MonthBounds): Section<TrainingSection> {
  const first = input.firstWeekday ?? 'monday';
  const sessions = input.sessionDays.filter((d) => inRange(d, b)).length;
  // Semaines complètes avant la semaine du jour qui suit le bilan (mois passé) ou de aujourd'hui (mois en cours) : jamais une semaine à venir.
  const reference = b.partial ? b.end : addDays(b.end, 1);
  const adherenceUntil = addDays(trailingWeeks(reference, 1, first)[0] ?? reference, -1);
  const a = adherence({ days: input.sessionDays, today: reference, target: input.target, pauses: input.pauses, firstWeekday: first });
  const volume = weeklyMuscleVolume({
    workouts: input.workouts.filter((w) => inRange(w.day, b)),
    musclesOf: input.musclesOf,
    today: b.end,
    firstWeekday: first,
    weeks: MONTHLY_REPORT_CONFIG.volumeWeeks,
  });
  const top = volume.muscles.slice(0, MONTHLY_REPORT_CONFIG.volumeTop).map((m) => ({ muscleId: m.muscleId, sets: m.total }));
  if (sessions === 0 && a === null) return { status: 'empty' };
  return { status: 'ready', sessions, adherence: a, adherenceUntil, volume: top };
}

function nutritionSection(input: MonthlyReportInput, b: MonthBounds): Section<NutritionSection> {
  const byDate = new Map<LocalDate, MonthlyReportInput['nutritionDays'][number]>();
  for (const d of input.nutritionDays) if (d.usableForTdee && finite(d.kcal) && inRange(d.date, b)) byDate.set(d.date, d);
  const days = [...byDate.values()];
  const kcal = meanOf(days.map((d) => d.kcal).filter(finite));
  if (kcal === null) return { status: 'empty' };
  const macro = (pick: (d: (typeof days)[number]) => number | null): number | null => {
    const m = meanOf(days.map(pick).filter(finite));
    return m === null ? null : Math.round(m);
  };
  return { status: 'ready', days: days.length, kcal: Math.round(kcal), proteinG: macro((d) => d.proteinG), fatG: macro((d) => d.fatG), carbG: macro((d) => d.carbG) };
}

function recoverySection(input: MonthlyReportInput, b: MonthBounds): Section<RecoverySection> {
  const trends = recoveryTrends(input.recoveryDays, b.end, daysBetween(b.start, b.end) + 1);
  const metric = (key: keyof typeof trends.series): MetricMean | null => {
    const s = trends.series[key];
    return s.mean30 === null || s.measured === 0 ? null : { mean: s.mean30, measured: s.measured };
  };
  const section: RecoverySection = { recovery: metric('recovery'), hrv: metric('hrv'), restingHr: metric('restingHr'), sleepMinutes: metric('sleep') };
  return Object.values(section).every((m) => m === null) ? { status: 'empty' } : { status: 'ready', ...section };
}

function recordsSection(input: MonthlyReportInput, b: MonthBounds): RecordsSection {
  if (!input.sessionDays.some((d) => inRange(d, b))) return { status: 'noSession' };
  const items = input.records
    .filter((r) => inRange(r.day, b) && finite(r.value))
    .sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : x.exerciseName.localeCompare(y.exerciseName, 'fr')));
  return { status: 'ready', items };
}

/** Bilan du mois `input.month` (bornes comprises ; mois en cours arrêté à `input.today`). */
export function monthlyReport(input: MonthlyReportInput): MonthlyReport {
  const bounds = monthBounds(input.month, input.today);
  return {
    bounds,
    weight: weightSection(input, bounds),
    body: bodySection(input, bounds),
    strength: strengthSection(input, bounds),
    training: trainingSection(input, bounds),
    nutrition: nutritionSection(input, bounds),
    recovery: recoverySection(input, bounds),
    records: recordsSection(input, bounds),
  };
}
