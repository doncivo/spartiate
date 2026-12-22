import type { SetEntry, SetSides, SetTechnique, WorkoutSet } from './session';
import type { Exercise, ExerciseSession, HistorySet } from './types';

/**
 * MYO-0340 (lot 0.34, point 3 ; D-1051, BL-223) : myo-reps, rest-pause et gauche/droite. Module pur.
 *
 * Forme (D-1170) : chaque ligne reste une série `work` ; la série d'activation (ou initiale) porte `technique`, chaque mini-série porte la même
 * `technique` et `techniqueParentId` = l'activation. Une série gauche/droite garde `sides` et enregistre le côté le plus faible dans `reps`
 * (ou `durationSec`).
 *
 * Règles d'Ali (15/12) :
 * - D-1216 (Q-MYO-1 A) : une ligne pour l'activation, une ligne cochable par mini-série, nombre libre ;
 * - D-1217 (Q-MYO-2 A), amendée par D-1347 (Q-169 B, 18/12) : repos de 20 s (myo-reps comme rest-pause) après l'activation et entre deux
 *   mini-séries ; après la dernière, le repos normal de l'exercice ;
 * - D-1218 (Q-MYO-3 A) : 1RM et records : l'activation compte comme une série normale, une mini-série jamais ;
 * - D-1219 (Q-MYO-4 A), amendée par D-1342 puis D-1353 et D-1354 (Q-173 B, Q-174 B, 22/12) : volume : une série myo-reps ou rest-pause
 *   vaut 1 + ⅔ par mini-série validée, 3 au plus (`volumeUnits`, progressStats.ts) ; kg soulevés : toutes les lignes ;
 * - D-1220 (Q-MYO-5 A) : moteur : l'activation est lue comme une série normale, son RIR ne bloque pas la hausse ; mini-séries ignorées ;
 * - D-1221 (Q-MYO-6 A) : gauche/droite sur les exercices `unilateral` du contenu sauf la distance ; deux champs, une coche ;
 * - D-1222 (Q-MYO-7 A et a) : 1RM, records et progression sur le côté le plus faible ; kg soulevés = charge × (G + D).
 */

export { SET_TECHNIQUES, type SetSides, type SetTechnique } from './session';

/** D-1217, D-1347 : repos entre mini-séries, en secondes (rest-pause 20 s comme les myo-reps, au lieu de 15 s). */
export const MINI_REST_SEC: Readonly<Record<SetTechnique, number>> = Object.freeze({ myo: 20, rest_pause: 20 });

interface TechniqueFields {
  readonly technique?: SetTechnique | null;
  readonly techniqueParentId?: string | null;
}

/** Mini-série d'une série myo-reps ou rest-pause. */
export const isMiniSet = (set: TechniqueFields): boolean => (set.techniqueParentId ?? null) !== null;

/** Série d'activation (myo-reps) ou initiale (rest-pause). */
export const isTechniqueLead = (set: TechniqueFields): boolean => (set.technique ?? null) !== null && !isMiniSet(set);

/**
 * D-1217 : repos lancé à la validation de `setId` quand c'est une série à technique : court après l'activation et entre deux mini-séries,
 * null (repos normal de l'exercice) après la dernière mini-série à faire, ou hors technique.
 */
export function techniqueRestSeconds(sets: readonly WorkoutSet[], setId: string): number | null {
  const set = sets.find((s) => s.id === setId);
  const technique = set?.technique ?? null;
  if (set === undefined || technique === null) return null;
  if (isTechniqueLead(set)) return MINI_REST_SEC[technique];
  const later = sets.some((s) => s.id !== set.id && (s.deletedAt ?? null) === null && !s.done && s.techniqueParentId === set.techniqueParentId && s.position > set.position);
  return later ? MINI_REST_SEC[technique] : null;
}

/** Rang (1, 2…) de la mini-série dans son groupe, par position ; null hors mini-série. */
export function miniRank(sets: readonly WorkoutSet[], set: WorkoutSet): number | null {
  if (!isMiniSet(set)) return null;
  const group = sets.filter((s) => (s.deletedAt ?? null) === null && s.techniqueParentId === set.techniqueParentId).sort((a, b) => a.position - b.position);
  return group.findIndex((s) => s.id === set.id) + 1;
}

/** Q-139 A (D-1313) : mini-séries vivantes de l'activation `setId`, par position ; aucune pour une autre ligne. */
export function miniSetsOf(sets: readonly WorkoutSet[], setId: string): readonly WorkoutSet[] {
  return sets.filter((s) => (s.deletedAt ?? null) === null && isMiniSet(s) && s.techniqueParentId === setId).sort((x, y) => x.position - y.position);
}

/** Dernière ligne (activation ou mini-série) d'un groupe dont l'activation est `leadId`, par position ; null si l'activation est absente. */
export function lastOfGroup(sets: readonly WorkoutSet[], leadId: string): WorkoutSet | null {
  const live = sets.filter((s) => (s.deletedAt ?? null) === null && (s.id === leadId || s.techniqueParentId === leadId));
  if (!live.some((s) => s.id === leadId && isTechniqueLead(s))) return null;
  return [...live].sort((a, b) => a.position - b.position).at(-1) ?? null;
}

/**
 * D-1220, D-1171 : séance vue par le moteur : mini-séries retirées, RIR de l'activation ignoré (série normale, sans blocage de la hausse).
 * Une séance sans technique est rendue telle quelle (même objet).
 */
export function engineSession(session: ExerciseSession): ExerciseSession {
  if (!session.sets.some((s) => (s.technique ?? null) !== null || isMiniSet(s))) return session;
  const sets = session.sets
    .filter((s) => !isMiniSet(s))
    .map((s): HistorySet => {
      if (!isTechniqueLead(s)) return s;
      const { technique: _technique, techniqueParentId: _parent, ...plain } = s;
      return { ...plain, rir: null };
    });
  return { ...session, sets };
}

// --- Gauche/droite ---------------------------------------------------------------------------------------------------------------------

/** D-1221 : exercice saisi en deux côtés : unilatéral du contenu, hors distance ; jamais un exercice personnel. */
export const tracksSides = (exercise: Exercise | undefined): boolean => exercise !== undefined && exercise.origin === 'embedded' && exercise.unilateral === true && exercise.metric !== 'distance';

/** D-1222 : saisie à deux côtés : le plus faible devient les répétitions (ou la durée, `timed`). */
/**
 * Relecture #354 (3, D-26) : répétitions (ou secondes) d'une série gauche/droite recalculées à la lecture = côté le plus faible. Deux appareils
 * qui corrigent hors ligne chacun un côté fusionnent champ par champ : la colonne `reps` peut alors ne plus être le minimum ; les côtés font foi.
 */
export function weakSideValues(reps: number | null, durationSec: number | null, sides: SetSides | null): { readonly reps: number | null; readonly durationSec: number | null } {
  if (sides === null) return { reps, durationSec };
  const weak = Math.min(sides.left, sides.right);
  return reps === null && durationSec !== null ? { reps, durationSec: weak } : { reps: weak, durationSec };
}

export function sidedEntry(entry: SetEntry, sides: SetSides, timed: boolean): SetEntry {
  const weaker = Math.min(sides.left, sides.right);
  return timed ? { ...entry, reps: null, durationSec: weaker, sides } : { ...entry, reps: weaker, sides };
}

/** D-1222 (a) : répétitions comptées dans les kg soulevés : G + D d'une série à deux côtés, sinon les répétitions. */
export function liftedReps(set: Pick<WorkoutSet, 'reps' | 'sides'>): number | null {
  const sides = set.sides ?? null;
  return sides === null ? set.reps : sides.left + sides.right;
}
