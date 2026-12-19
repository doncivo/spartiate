import type { IsoDateTime } from '../types';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { analyzeHistory, compareInstants } from './estimate1rm';
import type { ExerciseSession } from './types';

/**
 * SUCCES-0340 (BL-228, D-1056, D-1256) : note d'un exercice sur 10, à côté du 1RM de la fiche, expliquée derrière ⓘ (D-1257). Module pur,
 * importé directement par la fiche (hors de l'index du domaine).
 *
 * - Données : 1RM estimé de chaque séance valide du moteur (`analyzeHistory` : échauffements, dégressives, partielles, chronos, aberrantes
 *   non confirmées, séances à moins de 50 % et décharges exclus), des 12 dernières semaines ; au moins 3 séances, sinon aucune note.
 * - Stabilité (sur 5) = 5 × (1 − CV / 0,2), CV = écart type de population / moyenne de ces 1RM ; bornée de 0 à 5.
 * - Progression (sur 5, l'« amplitude » de D-1056) = 2,5 + 2,5 × (variation du 1RM entre la première et la dernière séance de la fenêtre /
 *   10 %) ; bornée de 0 à 5.
 * - Note = somme des deux parties arrondies chacune au dixième (D-1333) : les trois chiffres affichés concordent toujours (4,2 + 4,5 = 8,7).
 */

export const RATING_WINDOW_DAYS = 84;
export const RATING_MIN_SESSIONS = 3;
export const RATING_CV_SPAN = 0.2;
export const RATING_CHANGE_SPAN = 0.1;
const PART_MAX = 5;
const DAY_MS = 86_400_000;

const clampPart = (x: number): number => Math.min(PART_MAX, Math.max(0, x));
const tenth = (x: number): number => Math.round(x * 10) / 10;

export type ExerciseRating =
  | {
      readonly kind: 'value';
      /** Note sur 10 : somme de `stability` et `progression` (D-1333). */
      readonly score: number;
      /** Parties sur 5, au dixième. */
      readonly stability: number;
      readonly progression: number;
      /** Variation du 1RM sur la fenêtre (0,05 = +5 %). */
      readonly change: number;
      readonly sessions: number;
    }
  | { readonly kind: 'none'; readonly sessions: number };

/** Coefficient de variation (population) ; 0 si la moyenne n'est pas positive. */
export function coefficientOfVariation(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (!(mean > 0)) return 0;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) / mean;
}

export function exerciseRating(history: readonly ExerciseSession[], now: IsoDateTime): ExerciseRating {
  const from = Date.parse(now) - RATING_WINDOW_DAYS * DAY_MS;
  const points = analyzeHistory(history, DEFAULT_PROGRESSION_CONFIG)
    .estimates.filter((e) => Date.parse(e.endedAt) >= from && compareInstants(e.endedAt, now) <= 0)
    .sort((a, b) => compareInstants(a.endedAt, b.endedAt))
    .map((e) => e.e1rmKg);
  const first = points[0];
  const last = points.at(-1);
  if (points.length < RATING_MIN_SESSIONS || first === undefined || last === undefined || !(first > 0)) return { kind: 'none', sessions: points.length };
  const stability = clampPart(PART_MAX * (1 - coefficientOfVariation(points) / RATING_CV_SPAN));
  const change = (last - first) / first;
  const progression = clampPart(PART_MAX / 2 + (PART_MAX / 2) * (change / RATING_CHANGE_SPAN));
  const shown = { stability: tenth(stability), progression: tenth(progression) };
  // Somme refaite en dixièmes entiers : aucun résidu flottant (0,1 + 0,2).
  return { kind: 'value', score: Math.round(shown.stability * 10 + shown.progression * 10) / 10, ...shown, change, sessions: points.length };
}
