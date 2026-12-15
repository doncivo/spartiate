import type { LocalDate } from '../types';
import { DEFAULT_PROGRESS_CONFIG, type ProgressConfig } from './config';
import type { ProgressWorkout } from './progressStats';

/**
 * CARTE-0340 (D-1052, BL-224) : « Équilibre des mouvements », poussée / tirage et haut / bas. Séries validées des types comptés par le
 * volume (`volumeSetKinds`, § 17.1). Le classement d'un exercice (`categoryOf`) et la fenêtre (`from`, `to`) sont fournis par l'appelant :
 * ils attendent les réponses d'Ali (Q-CARTE-4 et 5, docs/CARTE-0340.md ; D-1110, D-1140). Fonction pure, entrées non modifiées.
 */

export interface MovementCategory {
  readonly pushPull: 'push' | 'pull' | null;
  readonly upperLower: 'upper' | 'lower' | null;
}

export interface MovementBalanceInput {
  /** Séances closes, rattachées au jour local de leur début. */
  readonly workouts: readonly ProgressWorkout[];
  /** Catégorie d'un exercice ; `null` : exercice introuvable. */
  readonly categoryOf: (exerciseId: string) => MovementCategory | null;
  /** Premier jour compris. */
  readonly from: LocalDate;
  /** Premier jour exclu. */
  readonly to: LocalDate;
  readonly config?: ProgressConfig;
}

export interface MovementBalance {
  readonly push: number;
  readonly pull: number;
  readonly upper: number;
  readonly lower: number;
  /** Séries d'exercices connus rangés dans aucun des deux rapports. */
  readonly unclassifiedSets: number;
  /** Séries d'exercices introuvables (supprimés du contenu), non attribuées. */
  readonly unknownSets: number;
}

export function movementBalance(input: MovementBalanceInput): MovementBalance {
  const config = input.config ?? DEFAULT_PROGRESS_CONFIG;
  let push = 0;
  let pull = 0;
  let upper = 0;
  let lower = 0;
  let unclassifiedSets = 0;
  let unknownSets = 0;
  for (const workout of input.workouts) {
    if (workout.day < input.from || workout.day >= input.to) continue;
    for (const set of workout.sets) {
      if (!set.done || !config.volumeSetKinds.includes(set.setKind)) continue;
      const category = input.categoryOf(set.exerciseId);
      if (category === null) {
        unknownSets += 1;
        continue;
      }
      if (category.pushPull === 'push') push += 1;
      else if (category.pushPull === 'pull') pull += 1;
      if (category.upperLower === 'upper') upper += 1;
      else if (category.upperLower === 'lower') lower += 1;
      if (category.pushPull === null && category.upperLower === null) unclassifiedSets += 1;
    }
  }
  return { push, pull, upper, lower, unclassifiedSets, unknownSets };
}

/** Parts entières de deux comptes, dont la somme fait 100 ; aucune série : `null` (jamais un faux 50 / 50). */
export function sharePercent(a: number, b: number): readonly [number, number] | null {
  const total = a + b;
  if (!(total > 0)) return null;
  const first = Math.round((a / total) * 100);
  return [first, 100 - first];
}
