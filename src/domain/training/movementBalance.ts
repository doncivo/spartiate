import type { LocalDate } from '../types';
import { DEFAULT_PROGRESS_CONFIG, type ProgressConfig } from './config';
import type { FirstWeekday } from '../week';
import { trailingWeeks, volumeUnits, type ProgressWorkout } from './progressStats';

/**
 * CARTE-0340 (D-1052, BL-224) : « Équilibre des mouvements », poussée / tirage et haut / bas. Séries validées des types comptés par le
 * volume (`volumeSetKinds`, § 17.1), comptées comme lui (mini-séries à ⅔, 3 séries au plus : D-1353, D-1354 ; comptes au dixième). Le classement d'un exercice (`categoryOf`) et la fenêtre (`from`, `to`) sont fournis par l'appelant ;
 * les règles d'Ali (D-1241, D-1242) sont en bas du module. Fonctions pures, entrées non modifiées.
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
  /** Séries entières d'exercices introuvables (supprimés du contenu), non attribuées, mini-séries hors du compte : règle du volume par muscle. */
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
    for (const { set, units } of volumeUnits(workout.sets, config)) {
      const category = input.categoryOf(set.exerciseId);
      if (category === null) {
        // Comme le volume par muscle (`unknownSets`, progressStats.ts) : séries entières, mini-séries hors du compte (relecture #375, 3).
        if ((set.techniqueParentId ?? null) === null) unknownSets += 1;
        continue;
      }
      if (category.pushPull === 'push') push += units;
      else if (category.pushPull === 'pull') pull += units;
      if (category.upperLower === 'upper') upper += units;
      else if (category.upperLower === 'lower') lower += units;
      if (category.pushPull === null && category.upperLower === null) unclassifiedSets += units;
    }
  }
  // Sommes entières en 1/perSet de série, ramenées en séries au dixième.
  const sets = (units: number): number => Math.round((units / config.techniqueVolume.perSet) * 10) / 10;
  return { push: sets(push), pull: sets(pull), upper: sets(upper), lower: sets(lower), unclassifiedSets: sets(unclassifiedSets), unknownSets };
}

/** Parts entières de deux comptes, dont la somme fait 100 ; aucune série : `null` (jamais un faux 50 / 50). */
export function sharePercent(a: number, b: number): readonly [number, number] | null {
  const total = a + b;
  if (!(total > 0)) return null;
  const first = Math.round((a / total) * 100);
  return [first, 100 - first];
}

// --- Règles d'Ali du 15/12 (D-1241, D-1242) --------------------------------------------------------------------------------------------

/** Groupes d'affichage du contenu (champ `group`) rangés en haut et en bas pour les isolations (D-1241). */
const UPPER_GROUPS: ReadonlySet<string> = new Set(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms']);
const LOWER_GROUPS: ReadonlySet<string> = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves']);
const LOWER_PATTERNS: ReadonlySet<string> = new Set(['squat', 'lunge', 'hinge']);

/**
 * D-1241 (Q-106 A) : classement par le `pattern` du contenu. Poussée = push-*, tirage = pull-*, tous deux en haut ; squat, fente et charnière
 * en bas ; isolations rangées en haut ou en bas par leur groupe, jamais en poussée / tirage ; gainage, portés et pattern inconnu : hors des deux.
 * Un exercice personnalisé n'a pas de groupe : son isolation reste hors du haut / bas.
 */
export function movementCategoryOf(exercise: { readonly pattern: string; readonly group?: string | null }): MovementCategory {
  const { pattern } = exercise;
  if (pattern.startsWith('push-')) return { pushPull: 'push', upperLower: 'upper' };
  if (pattern.startsWith('pull-')) return { pushPull: 'pull', upperLower: 'upper' };
  if (LOWER_PATTERNS.has(pattern)) return { pushPull: null, upperLower: 'lower' };
  if (pattern === 'isolation') {
    const group = exercise.group ?? '';
    return { pushPull: null, upperLower: UPPER_GROUPS.has(group) ? 'upper' : LOWER_GROUPS.has(group) ? 'lower' : null };
  }
  return { pushPull: null, upperLower: null };
}

/** D-1242 (Q-107 A) : fenêtre de 4 semaines complètes et minimum de séries classées pour un rapport. */
export const BALANCE_WEEKS = 4;
export const BALANCE_MIN_SETS = 10;

/** Les 4 dernières semaines complètes : du début de la semaine S-4 (compris) au début de la semaine en cours (exclu). */
export function balanceWindow(today: LocalDate, first: FirstWeekday): { readonly from: LocalDate; readonly to: LocalDate } {
  const weeks = trailingWeeks(today, BALANCE_WEEKS + 1, first);
  return { from: weeks[0] ?? today, to: weeks[BALANCE_WEEKS] ?? today };
}

/** Rapport de deux comptes : `null` sous `BALANCE_MIN_SETS` séries classées (« pas assez de séances »), sinon comptes et parts. */
export function balanceRatio(a: number, b: number): { readonly a: number; readonly b: number; readonly shares: readonly [number, number] } | null {
  if (a + b < BALANCE_MIN_SETS) return null;
  const shares = sharePercent(a, b);
  return shares === null ? null : { a, b, shares };
}
