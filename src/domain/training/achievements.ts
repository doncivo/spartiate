import { addDays } from '../localDate';
import type { IsoDateTime, LocalDate } from '../types';
import type { FirstWeekday } from '../week';
import { DEFAULT_GENERATION_CONFIG, DEFAULT_PROGRESSION_CONFIG, STRENGTH_LEVELS, type GenerationConfig, type StrengthLevel } from './config';
import { analyzeHistory, compareInstants, current1rmFromSessions } from './estimate1rm';
import { mesocycleState, type MesocyclePause, type MesocycleSpec } from './mesocycle';
import { constancy, type WeeklyTarget } from './progressStats';
import { strengthScore, type StrengthGroup, type StrengthInput } from './strengthScore';
import type { ExerciseSession } from './types';

/**
 * SUCCES-0340 (BL-228, D-1056, D-1251 à D-1255) : succès de constance et de records, recalculés depuis l'historique à chaque lecture (aucune
 * table, aucune synchro, D-1255). Module pur, importé directement par les blocs à la demande (hors de l'index du domaine). Aucune règle copiée :
 *
 * - Semaines d'affilée (D-1251, D-1252) : la série de `constancy` (objectif du programme, 1 séance sans programme, semaine avec pause gelée),
 *   évaluée au jour de chaque séance ; la meilleure série de l'historique fixe les paliers 4, 8, 12, 26, 52 puis toutes les 52. La série en
 *   cours (au jour `today`) est rendue avec le record (D-1332) : elle retombe à 0 après une semaine sans séance.
 * - Cycles terminés (D-1251, D-1252) : cycle à durée fixe clos au bilan (répéter, régénérer, changer ; jamais « arrêté ») ; cycle illimité :
 *   un cycle par bloc fini (`mesocycleState`, pauses comprises). Paliers 1, 3, 5, 10 puis tous les 10.
 * - Paliers de 1RM (D-1253) : 1RM estimé de la fiche (`analyzeHistory`, `current1rmFromSessions`) après chaque séance, arrondi au kg comme à
 *   l'écran (D-1200) ; chaque multiple de 10 kg (5 kg aux haltères, D-261) dès 20 kg. L'appelant n'envoie que les exercices à charge.
 * - Strength Score (D-1254) : `strengthScore` à la fin de chaque séance d'un mouvement de référence ; première montée à chaque niveau (Novice
 *   à Élite), au global et dans chacun des 8 groupes.
 * Un succès reste acquis (D-1252, D-1254) ; il dépend de l'historique : corriger ou supprimer une séance peut le retirer (D-1255).
 */

export const STREAK_MILESTONES: readonly number[] = Object.freeze([4, 8, 12, 26, 52]);
export const STREAK_EVERY = 52;
export const CYCLE_MILESTONES: readonly number[] = Object.freeze([1, 3, 5, 10]);
export const CYCLE_EVERY = 10;
export const ONE_RM_FIRST_KG = 20;
export const ONE_RM_STEP_KG = 10;
export const ONE_RM_DUMBBELL_STEP_KG = 5;

/** Paliers d'une suite fixe prolongée tous les `every` après sa dernière valeur, jusqu'à `value` comprise. */
export function milestonesUpTo(value: number, base: readonly number[], every: number): number[] {
  const out = base.filter((m) => m <= value);
  const last = base.at(-1);
  if (last === undefined) return out;
  for (let m = last + every; m <= value; m += every) out.push(m);
  return out;
}

/** Prochain palier strictement au-dessus de `value`. */
export function nextMilestone(value: number, base: readonly number[], every: number): number {
  const fixed = base.find((m) => m > value);
  if (fixed !== undefined) return fixed;
  const last = base.at(-1) ?? 0;
  return last + every * (Math.floor((value - last) / every) + 1);
}

/** Paliers de 1RM atteints par `kg` (multiples de `step` dès 20 kg). */
export function oneRmMilestones(kg: number, step: number): number[] {
  const out: number[] = [];
  for (let m = Math.ceil(ONE_RM_FIRST_KG / step) * step; m <= kg; m += step) out.push(m);
  return out;
}

export function nextOneRmMilestone(kg: number | null, step: number): number {
  const first = Math.ceil(ONE_RM_FIRST_KG / step) * step;
  if (kg === null || kg < first) return first;
  return (Math.floor(kg / step) + 1) * step;
}

export type StrengthScope = StrengthGroup | 'global';

export type Achievement =
  | { readonly kind: 'streak'; readonly key: string; readonly weeks: number; readonly on: LocalDate }
  | { readonly kind: 'cycles'; readonly key: string; readonly count: number; readonly on: LocalDate }
  | { readonly kind: 'oneRm'; readonly key: string; readonly exerciseId: string; readonly nameFr: string; readonly kg: number; readonly on: IsoDateTime }
  | { readonly kind: 'strength'; readonly key: string; readonly scope: StrengthScope; readonly level: StrengthLevel; readonly on: IsoDateTime };

export interface StreakHistoryInput {
  /** Jour local du début de chaque séance close (une entrée par séance). */
  readonly days: readonly LocalDate[];
  readonly target: WeeklyTarget | null;
  readonly pauses: readonly MesocyclePause[];
  readonly firstWeekday?: FirstWeekday;
}

/** Meilleure série de l'historique et jour où chaque palier a été atteint. */
export function streakAchievements(input: StreakHistoryInput): { readonly best: number; readonly reached: readonly Extract<Achievement, { kind: 'streak' }>[] } {
  const sorted = [...input.days].sort();
  const reached: Extract<Achievement, { kind: 'streak' }>[] = [];
  let best = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const today = sorted[i] as LocalDate;
    if (sorted[i + 1] === today) continue;
    const streak = constancy({ days: sorted.slice(0, i + 1), today, target: input.target, pauses: input.pauses, ...(input.firstWeekday === undefined ? {} : { firstWeekday: input.firstWeekday }) }).streakWeeks;
    if (streak <= best) continue;
    for (const weeks of milestonesUpTo(streak, STREAK_MILESTONES, STREAK_EVERY)) if (weeks > best) reached.push({ kind: 'streak', key: `streak:${String(weeks)}`, weeks, on: today });
    best = streak;
  }
  return { best, reached };
}

/** Série en cours au jour `today` (D-1332) : même règle que la constance de Progrès. */
export function currentStreak(input: StreakHistoryInput, today: LocalDate): number {
  return constancy({ days: input.days, today, target: input.target, pauses: input.pauses, ...(input.firstWeekday === undefined ? {} : { firstWeekday: input.firstWeekday }) }).streakWeeks;
}

/** Jours de fin des cycles terminés (D-1251), du plus ancien au plus récent ; `today` borne les cycles illimités encore suivis. */
export function cycleCompletions(cycles: readonly MesocycleSpec[], today: LocalDate, config: GenerationConfig = DEFAULT_GENERATION_CONFIG): LocalDate[] {
  const out: LocalDate[] = [];
  for (const spec of cycles) {
    if (!spec.unlimited) {
      if (spec.status === 'completed' && spec.outcome !== null && spec.outcome !== 'stopped' && spec.endedOn !== null) out.push(spec.endedOn);
      continue;
    }
    const until = spec.status === 'completed' && spec.endedOn !== null ? spec.endedOn : today;
    let blocks = mesocycleState(spec, spec.startDate, config).blockIndex;
    for (let day = addDays(spec.startDate, 1); day <= until; day = addDays(day, 1)) {
      const state = mesocycleState(spec, day, config);
      if (state.phase === 'invalid') break;
      for (; blocks < state.blockIndex; blocks += 1) out.push(day);
    }
  }
  return out.sort();
}

export function cycleAchievements(completions: readonly LocalDate[]): { readonly count: number; readonly reached: readonly Extract<Achievement, { kind: 'cycles' }>[] } {
  const sorted = [...completions].sort();
  const marks = new Set(milestonesUpTo(sorted.length, CYCLE_MILESTONES, CYCLE_EVERY));
  const reached = sorted.flatMap((on, i) => (marks.has(i + 1) ? [{ kind: 'cycles' as const, key: `cycles:${String(i + 1)}`, count: i + 1, on }] : []));
  return { count: sorted.length, reached };
}

/** Exercice à charge suivi pour les paliers de 1RM ; `step` : 10 kg, 5 kg aux haltères (D-261, D-1253). */
export interface OneRmExercise {
  readonly id: string;
  readonly nameFr: string;
  readonly step: number;
  readonly history: readonly ExerciseSession[];
}

export interface OneRmProgress {
  readonly exerciseId: string;
  readonly nameFr: string;
  /** Plus haut palier atteint ; null : aucun. */
  readonly best: number | null;
  readonly next: number;
  readonly reached: readonly Extract<Achievement, { kind: 'oneRm' }>[];
}

const byInstant = (a: ExerciseSession, b: ExerciseSession): number => compareInstants(a.endedAt, b.endedAt);

export function oneRmAchievements(exercise: OneRmExercise): OneRmProgress {
  const sorted = [...exercise.history].sort(byInstant);
  const reached: Extract<Achievement, { kind: 'oneRm' }>[] = [];
  let best = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const raw = current1rmFromSessions(analyzeHistory(sorted.slice(0, i + 1), DEFAULT_PROGRESSION_CONFIG).estimates, DEFAULT_PROGRESSION_CONFIG);
    if (raw === null) continue;
    const kg = Math.round(raw);
    if (kg <= best) continue;
    const on = (sorted[i] as ExerciseSession).endedAt;
    for (const m of oneRmMilestones(kg, exercise.step)) if (m > best) reached.push({ kind: 'oneRm', key: `oneRm:${exercise.id}:${String(m)}`, exerciseId: exercise.id, nameFr: exercise.nameFr, kg: m, on });
    best = kg;
  }
  const top = reached.at(-1)?.kg ?? null;
  return { exerciseId: exercise.id, nameFr: exercise.nameFr, best: top, next: nextOneRmMilestone(best === 0 ? null : best, exercise.step), reached };
}

export interface StrengthProgress {
  /** Plus haut niveau atteint par portée (jamais redescendu) ; absent : aucun score. */
  readonly best: ReadonlyMap<StrengthScope, StrengthLevel>;
  readonly reached: readonly Extract<Achievement, { kind: 'strength' }>[];
}

const levelRank = (level: StrengthLevel): number => STRENGTH_LEVELS.indexOf(level);

export function strengthAchievements(input: StrengthInput): StrengthProgress {
  const keys = new Set(input.lifts.map((l) => l.key));
  const instants = [...new Set(input.exercises.filter((e) => keys.has(e.key)).flatMap((e) => e.history.map((s) => s.endedAt)))].sort(compareInstants);
  const best = new Map<StrengthScope, StrengthLevel>();
  const reached: Extract<Achievement, { kind: 'strength' }>[] = [];
  const raise = (scope: StrengthScope, level: StrengthLevel, on: IsoDateTime): void => {
    const from = best.has(scope) ? levelRank(best.get(scope) as StrengthLevel) : 0;
    for (let r = from + 1; r <= levelRank(level); r += 1) {
      const l = STRENGTH_LEVELS[r] as StrengthLevel;
      reached.push({ kind: 'strength', key: `strength:${scope}:${l}`, scope, level: l, on });
    }
    if (!best.has(scope) || levelRank(level) > from) best.set(scope, level);
  };
  for (const at of instants) {
    const result = strengthScore({
      ...input,
      exercises: input.exercises.map((e) => ({ ...e, history: e.history.filter((s) => compareInstants(s.endedAt, at) <= 0) })),
      weighIns: input.weighIns.filter((w) => w.date <= at.slice(0, 10)),
    });
    for (const g of result.groups) if (g.kind === 'value') raise(g.group, g.level, at);
    if (result.global !== null) raise('global', result.global.level, at);
  }
  return { best, reached };
}

export interface AchievementsInput {
  readonly today: LocalDate;
  readonly streak: StreakHistoryInput;
  readonly cycles: readonly MesocycleSpec[];
  readonly oneRm: readonly OneRmExercise[];
  /** null : aucun mouvement de référence lu. */
  readonly strength: StrengthInput | null;
}

export interface AchievementsResult {
  /** Tous les succès acquis, du plus récent au plus ancien. */
  readonly list: readonly Achievement[];
  /** `current` : série en cours au jour `today` (D-1332) ; `best` : record de l'historique. */
  readonly streak: { readonly current: number; readonly best: number; readonly next: number };
  readonly cycles: { readonly count: number; readonly next: number };
  /** Exercices ayant au moins une séance retenue, par nom. */
  readonly oneRm: readonly OneRmProgress[];
  readonly strength: StrengthProgress;
}

/** Instant de comparaison d'un succès : jour local à midi UTC, instant ISO tel quel. */
const sortKey = (a: Achievement): string => (a.kind === 'streak' || a.kind === 'cycles' ? `${a.on}T12:00:00.000Z` : a.on);

export function achievements(input: AchievementsInput): AchievementsResult {
  const streak = streakAchievements(input.streak);
  const cycles = cycleAchievements(cycleCompletions(input.cycles, input.today));
  const oneRm = input.oneRm.map(oneRmAchievements).filter((p) => p.best !== null).sort((a, b) => a.nameFr.localeCompare(b.nameFr, 'fr'));
  const strength = input.strength === null ? { best: new Map<StrengthScope, StrengthLevel>(), reached: [] } : strengthAchievements(input.strength);
  const list: Achievement[] = [...streak.reached, ...cycles.reached, ...oneRm.flatMap((p) => p.reached), ...strength.reached];
  list.sort((a, b) => compareInstants(sortKey(b), sortKey(a)) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return {
    list,
    streak: { current: currentStreak(input.streak, input.today), best: streak.best, next: nextMilestone(streak.best, STREAK_MILESTONES, STREAK_EVERY) },
    cycles: { count: cycles.count, next: nextMilestone(cycles.count, CYCLE_MILESTONES, CYCLE_EVERY) },
    oneRm,
    strength,
  };
}

/** Succès présents dans `after` et absents de `before` (annonce du résumé de fin de séance, D-1255). */
export function newAchievements(after: readonly Achievement[], before: readonly Achievement[]): Achievement[] {
  const known = new Set(before.map((a) => a.key));
  return after.filter((a) => !known.has(a.key));
}

/**
 * Historique sans la séance `workoutId` (début local `day`) : base du « avant » de l'annonce du résumé (D-1255). Une seule occurrence du
 * jour est retirée de la constance (une séance = une entrée) ; les séances de l'exercice et des mouvements de référence sont filtrées.
 */
export function withoutWorkout(input: AchievementsInput, workoutId: string, day: LocalDate): AchievementsInput {
  const index = input.streak.days.indexOf(day);
  const days = index < 0 ? input.streak.days : [...input.streak.days.slice(0, index), ...input.streak.days.slice(index + 1)];
  const drop = (history: readonly ExerciseSession[]): ExerciseSession[] => history.filter((s) => s.workoutId !== workoutId);
  return {
    ...input,
    streak: { ...input.streak, days },
    oneRm: input.oneRm.map((e) => ({ ...e, history: drop(e.history) })),
    strength: input.strength === null ? null : { ...input.strength, exercises: input.strength.exercises.map((e) => ({ ...e, history: drop(e.history) })) },
  };
}

/** Famille d'un succès : la série, les cycles, un exercice, une portée du Strength Score. */
const familyOf = (a: Achievement): string => (a.kind === 'oneRm' ? `oneRm:${a.exerciseId}` : a.kind === 'strength' ? `strength:${a.scope}` : a.kind);
const rankOf = (a: Achievement): number => (a.kind === 'streak' ? a.weeks : a.kind === 'cycles' ? a.count : a.kind === 'oneRm' ? a.kg : levelRank(a.level));

/** Annonce en une ligne (D-1255, D-1202) : le plus haut palier de chaque famille, dans l'ordre de `list`. */
export function condense(list: readonly Achievement[]): Achievement[] {
  const top = new Map<string, Achievement>();
  for (const a of list) {
    const current = top.get(familyOf(a));
    if (current === undefined || rankOf(a) > rankOf(current)) top.set(familyOf(a), a);
  }
  const kept = new Set(top.values());
  return list.filter((a) => kept.has(a));
}
