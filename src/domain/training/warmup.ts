import { isAssistedEquipment } from './assisted';
import { WARMUP_STEPS, type WarmupStep } from './config';
import { loadGrid, roundKg, snapDown, snapDownBallast } from './loadGrid';
import type { ExerciseBase, ProgressionEquipment, ProgressionExercise } from './types';

export type { WarmupStep } from './config';

/**
 * Rampes d'échauffement (PRD § 13.8 ; I2-03 ; D-72 point 11). Module pur.
 *
 * - Cibles : fractions de la charge de travail (`WARMUP_STEPS`, 40 % × 8, 60 % × 5, 80 % × 2), répétitions arrondies en dessous.
 * - Snap : charge disponible juste en dessous sur la grille du matériel (`loadGrid`) ; sous le minimum, le minimum (barre à vide). La règle
 *   « +1 répétition au-delà de 3 % » ne vaut que pour le travail : une rampe garde ses répétitions.
 * - Une rampe n'atteint jamais la charge de travail : une étape au-dessus ou égale est retirée ; deux étapes à la même charge n'en font
 *   qu'une (la première, aux répétitions les plus nombreuses). Sans grille connue (machine ou poulie « à vérifier », kettlebells sans pas,
 *   aucun profil), aucune rampe : jamais une charge que le matériel ne permet pas.
 * - Exercice assisté (FIX-ASSIST, audit C-002) : la charge saisie est l'assistance ; une fraction de l'assistance serait plus DURE que le
 *   travail, et sans poids de corps aucune rampe inversée n'est calculable : aucune rampe.
 * - Une rampe pour le PREMIER exercice composé chargé (`compound`, `load-reps`) de chaque pattern, dans l'ordre de la séance (§ 13.8).
 */

export interface WarmupSet {
  readonly loadKg: number;
  readonly reps: number;
}

const EPS = 1e-9;

/** Cibles avant snap ; charge de travail invalide (≤ 0, non finie) : aucune. Une étape à 0 répétition après arrondi est retirée. */
export function warmupTargets(workLoadKg: number, steps: readonly WarmupStep[] = WARMUP_STEPS): WarmupSet[] {
  if (!Number.isFinite(workLoadKg) || workLoadKg <= 0) return [];
  return steps.flatMap((step) => {
    const reps = Math.floor(step.reps + EPS);
    return reps >= 1 && Number.isFinite(step.ratio) && step.ratio > 0 ? [{ loadKg: roundKg(step.ratio * workLoadKg), reps }] : [];
  });
}

/** Rampe snappée sur les charges disponibles `loads` (croissantes) ; null ou vide : aucune rampe. */
export function warmupRamp(workLoadKg: number, loads: readonly number[] | null, steps: readonly WarmupStep[] = WARMUP_STEPS): WarmupSet[] {
  if (loads === null || loads.length === 0) return [];
  return rampOf(warmupTargets(workLoadKg, steps), workLoadKg, (kg) => snapDown(kg, loads));
}

/** Rampe d'un exercice lesté (C-030) : fractions de la charge TOTALE (`baseKg` + lest), rendues en lest ; lest nul ou grille inconnue : aucune. */
export function ballastRamp(workLoadKg: number, baseKg: number, loads: readonly number[] | null, steps: readonly WarmupStep[] = WARMUP_STEPS): WarmupSet[] {
  if (loads === null || loads.length === 0 || !(workLoadKg > 0)) return [];
  return rampOf(warmupTargets(baseKg + workLoadKg, steps), workLoadKg, (kg) => snapDownBallast(kg, baseKg, loads));
}

/** Étapes arrondies : jamais la charge de travail, jamais deux fois la même charge. */
function rampOf(targets: readonly WarmupSet[], workLoadKg: number, snap: (kg: number) => number): WarmupSet[] {
  const ramp: WarmupSet[] = [];
  for (const target of targets) {
    const loadKg = snap(target.loadKg);
    if (loadKg >= workLoadKg - EPS) continue;
    const last = ramp.at(-1);
    if (last !== undefined && loadKg <= last.loadKg + EPS) continue;
    ramp.push({ loadKg, reps: target.reps });
  }
  return ramp;
}

/**
 * Rampe d'un exercice avec ce profil : charge × répétitions seulement, grille du matériel de l'exercice. C-030 : exercice lesté
 * (`bodyweightFraction` > 0), les fractions s'appliquent à la charge TOTALE (corps × fraction + lest), le lest est ce total moins le corps,
 * arrondi vers le bas à la grille ; sous le premier lest disponible, poids du corps seul (lest 0, une seule étape). Poids de corps inconnu :
 * aucune rampe (40 % du lest seul ferait près de 95 % de la charge totale).
 */
export function warmupForExercise(
  exercise: Pick<ProgressionExercise, 'metric' | 'equipment'> & { readonly assisted?: boolean; readonly bodyweightFraction?: number | null },
  workLoadKg: number,
  profile: ProgressionEquipment | null,
  steps: readonly WarmupStep[] = WARMUP_STEPS,
  bodyweightKg: number | null = null,
): WarmupSet[] {
  if (exercise.metric !== 'load-reps' || exercise.assisted === true || isAssistedEquipment(exercise.equipment)) return [];
  const loads = loadGrid(exercise.equipment, profile)?.loads ?? null;
  const fraction = exercise.bodyweightFraction ?? null;
  if (fraction === null || !(fraction > 0)) return warmupRamp(workLoadKg, loads, steps);
  if (bodyweightKg === null || !(bodyweightKg > 0)) return [];
  return ballastRamp(workLoadKg, bodyweightKg * fraction, loads, steps);
}

export interface WarmupCandidate {
  readonly exerciseId: string;
  /** Exercice résolu ; absent (référence inconnue) : jamais désigné. */
  readonly exercise: Pick<ExerciseBase, 'pattern' | 'kind' | 'metric'> | undefined;
}

/** Exercices qui reçoivent une rampe : le premier composé chargé de chaque pattern, dans l'ordre reçu (ordre de la séance). */
export function warmupExerciseIds(candidates: readonly WarmupCandidate[]): ReadonlySet<string> {
  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const { exerciseId, exercise } of candidates) {
    if (exercise === undefined || exercise.kind !== 'compound' || exercise.metric !== 'load-reps' || seen.has(exercise.pattern)) continue;
    seen.add(exercise.pattern);
    ids.add(exerciseId);
  }
  return ids;
}
