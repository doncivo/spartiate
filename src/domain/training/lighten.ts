import type { ProgressionConfig } from './config';
import { isRedDay } from './redDay';
import type { RecoverySnapshot } from './types';

/**
 * ALLEGER-0330 (BL-207, D-1027, D-1032, D-1105) : « Alléger la séance », proposé par la carte « Séance du jour ». Module pur.
 *
 * - Offre : comme la journée rouge (Recovery du jour finie, dans [0, 100], ≤ `lowRecovery`, 33) ; Recovery nulle, absente ou illisible :
 *   aucune offre.
 * - Accord d'Ali (un geste) : journée rouge acceptée (charges × 0,95 arrondies au matériel vers le bas, jamais sous la charge minimale,
 *   D-170, tous les exercices) ET une série de travail de moins sur les exercices SECONDAIRES seulement (isolation, `isSecondaryExercise`),
 *   jamais sous une, après la décharge (D-1105 (3), Ali le 15/12) ; les principaux gardent leurs séries.
 *   Le × 0,95 n'est appliqué qu'une fois : la séance allégée EST la journée rouge acceptée, le bandeau ne la repropose pas.
 */

/** Séries retirées par exercice secondaire dans une séance allégée (D-1105). */
export const LIGHTEN_SET_CUT = 1;

/** Séries d'un exercice secondaire dans une séance allégée : une de moins, jamais sous une (un exercice à une série la garde). */
export const lightenedSetCount = (sets: number): number => (sets <= 1 ? sets : Math.max(1, sets - LIGHTEN_SET_CUT));

export const canLighten = (recovery: number | null | undefined, config: ProgressionConfig): boolean => isRedDay(recovery, config);

/** Snapshot du moteur d'une séance allégée ; null sans offre. */
export function lightenSnapshot(recovery: number | null | undefined, config: ProgressionConfig): RecoverySnapshot | null {
  if (!canLighten(recovery, config)) return null;
  return { recovery: recovery as number, sleepHours: null, restingHrDelta: null, redDay: true, lightened: true };
}
