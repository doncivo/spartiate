import { addDays } from '../localDate';
import type { LoadField } from '../training/assisted';
import type { SetKind, WorkoutSet } from '../training/session';
import type { LocalDate } from '../types';
import { weekStartOf, type FirstWeekday } from '../week';

/**
 * RESUME-0340 (BL-226, D-1054) : modèle du résumé de la semaine copié pour Claude, pur et sans horloge. Séances seules : exercices, charges,
 * répétitions, RIR, durée, distance, records. AUCUNE donnée corporelle (poids, HRV, FC, sommeil, mensurations, photos) ni note libre : chaque
 * valeur est recopiée champ par champ, jamais un objet entier (D-1150), de sorte qu'une colonne en trop dans une ligne lue ne passe jamais.
 * Le poids de corps n'est jamais lu : la charge est dite telle que saisie, avec son sens (charge, lest, assistance).
 */

export type WeekSummaryPeriod = 'last-7-days' | 'current-week' | 'last-complete-week';

/**
 * Point unique des choix posés à Ali (docs/RESUME-0340.md, Q-RESUME-2, 4, 5, 6 ; D-1110) : valeurs = recommandations, en attente de réponse.
 * Les notes de séance ne sont jamais lues (Q-RESUME-7 A : texte libre, peut contenir une donnée corporelle).
 */
export interface WeekSummaryChoices {
  readonly period: WeekSummaryPeriod;
  readonly includeWarmups: boolean;
  readonly includeOpenWorkout: boolean;
  readonly markDeload: boolean;
}
export const WEEK_SUMMARY_CHOICES: WeekSummaryChoices = { period: 'last-7-days', includeWarmups: false, includeOpenWorkout: false, markDeload: true };

/** Champs lus d'une série (les autres colonnes ne sont jamais lues). */
export type WeekSummarySetInput = Pick<WorkoutSet, 'exerciseId' | 'exerciseName' | 'position' | 'setKind' | 'reps' | 'loadKg' | 'durationSec' | 'rir' | 'done' | 'deletedAt' | 'distanceM'>;

export interface WeekSummaryWorkoutInput {
  readonly id: string;
  readonly name: string;
  /** Jour local de début de la séance. */
  readonly day: LocalDate;
  /** Début ISO : ordre de deux séances du même jour. */
  readonly startedAt: string;
  readonly closed: boolean;
  /** Semaine de décharge du cycle ce jour-là. */
  readonly deload: boolean;
  readonly sets: readonly WeekSummarySetInput[];
}

export interface WeekSummaryRecordInput {
  readonly workoutId: string;
  readonly exerciseName: string;
  readonly kind: 'load' | 'set-volume';
  readonly value: number;
  readonly previous: number;
}

export interface WeekSummaryInput {
  readonly start: LocalDate;
  readonly end: LocalDate;
  readonly workouts: readonly WeekSummaryWorkoutInput[];
  readonly records: readonly WeekSummaryRecordInput[];
  readonly loadFieldOf: (exerciseId: string) => LoadField;
}

export interface WeekSummarySet {
  readonly kind: SetKind;
  readonly loadKg: number | null;
  readonly reps: number | null;
  readonly rir: number | null;
  readonly durationSec: number | null;
  readonly distanceM: number | null;
}

export interface WeekSummaryExercise {
  readonly name: string;
  readonly loadField: LoadField;
  readonly sets: readonly WeekSummarySet[];
}

export interface WeekSummaryRecord {
  readonly exerciseName: string;
  readonly kind: 'load' | 'set-volume';
  readonly value: number;
  readonly previous: number;
}

export interface WeekSummarySession {
  readonly day: LocalDate;
  readonly name: string;
  readonly deload: boolean;
  readonly exercises: readonly WeekSummaryExercise[];
  readonly records: readonly WeekSummaryRecord[];
}

export interface WeekSummary {
  readonly start: LocalDate;
  readonly end: LocalDate;
  readonly sessions: readonly WeekSummarySession[];
  /** Séries retenues, toutes séances confondues. */
  readonly setCount: number;
}

/** Période du résumé ; `today` compris quand la période le contient. */
export function weekSummaryRange(today: LocalDate, first: FirstWeekday, period: WeekSummaryPeriod = WEEK_SUMMARY_CHOICES.period): { start: LocalDate; end: LocalDate } {
  if (period === 'last-7-days') return { start: addDays(today, -6), end: today };
  const current = weekStartOf(today, first);
  if (period === 'current-week') return { start: current, end: today };
  return { start: addDays(current, -7), end: addDays(current, -1) };
}

const keptSet = (s: WeekSummarySetInput): boolean => s.done && s.deletedAt === null && (WEEK_SUMMARY_CHOICES.includeWarmups || s.setKind !== 'warmup');

export function weekSummary(input: WeekSummaryInput): WeekSummary {
  const workouts = input.workouts
    .filter((w) => w.day >= input.start && w.day <= input.end && (w.closed || WEEK_SUMMARY_CHOICES.includeOpenWorkout))
    .slice()
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0));
  let setCount = 0;
  const sessions = workouts.map((w): WeekSummarySession => {
    const order: string[] = [];
    const byExercise = new Map<string, { name: string; sets: WeekSummarySet[] }>();
    for (const s of w.sets.filter(keptSet).sort((a, b) => a.position - b.position)) {
      let entry = byExercise.get(s.exerciseId);
      if (entry === undefined) {
        entry = { name: s.exerciseName, sets: [] };
        byExercise.set(s.exerciseId, entry);
        order.push(s.exerciseId);
      }
      entry.sets.push({ kind: s.setKind, loadKg: s.loadKg, reps: s.reps, rir: s.rir, durationSec: s.durationSec, distanceM: s.distanceM ?? null });
      setCount += 1;
    }
    return {
      day: w.day,
      name: w.name,
      deload: WEEK_SUMMARY_CHOICES.markDeload && w.deload,
      exercises: order.map((id) => {
        const entry = byExercise.get(id) as { name: string; sets: WeekSummarySet[] };
        return { name: entry.name, loadField: input.loadFieldOf(id), sets: entry.sets };
      }),
      records: input.records.filter((r) => r.workoutId === w.id).map((r) => ({ exerciseName: r.exerciseName, kind: r.kind, value: r.value, previous: r.previous })),
    };
  });
  return { start: input.start, end: input.end, sessions, setCount };
}
