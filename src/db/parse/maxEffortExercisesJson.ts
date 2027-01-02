import { decodeJson } from './jsonText';

/** MAX-0340 (D-1435) : exercices prévus par une séance effort maximal, stockés en JSON dans `workout.max_effort_exercises` (écrit à la main, ADR 0008). */

/** Longueur maximale du texte stocké (colonne bornée par la migration 0031). */
export const MAX_EFFORT_EXERCISES_MAX = 4096;

const isExerciseId = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 128;

/**
 * Lecture : les identifiants (liste vide : plus aucun mouvement testé, chaque exercice compte comme en séance ordinaire), ou `null` si le texte est
 * absent, illisible ou d'une autre forme (liste inconnue : aucun exercice n'est deviné).
 */
export function parseMaxEffortExercises(text: string | null | undefined): readonly string[] | null {
  const raw = decodeJson(text ?? null);
  return Array.isArray(raw) && raw.every(isExerciseId) ? raw : null;
}

/** Écriture stricte, sans doublon ; `null` si un identifiant est invalide ou le texte trop long (à l'appelant de refuser). Liste vide : `[]`. */
export function serializeMaxEffortExercises(exerciseIds: readonly string[]): string | null {
  const unique = [...new Set(exerciseIds)];
  if (!unique.every(isExerciseId)) return null;
  const text = JSON.stringify(unique);
  return text.length > MAX_EFFORT_EXERCISES_MAX ? null : text;
}
