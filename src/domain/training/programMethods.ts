/**
 * PROG-0340 (BL-221, D-1049, D-1074, ADR 0021, D-1121) : règles des méthodes de progression des programmes connus. Module pur.
 *
 * - 5/3/1 (Wendler) : cycle de 4 semaines en pourcentage de la training max (TM), TM relevée d'un incrément par cycle.
 * - Linéaire (StrongLifts 5×5, PPL de Reddit) : + incrément à chaque réussite ; après `failuresBeforeDeload` échecs consécutifs
 *   (3, D-1049), charge × `deloadFactor` (0,9, soit −10 %).
 * - GZCLP : T1 et T2 descendent d'un palier à chaque échec (T1 5×3 → 6×2 → 10×1, T2 3×10 → 3×8 → 3×6) ; après le dernier palier,
 *   T1 : test d'un nouveau 5RM et reprise à 85 %, T2 : palier 1 plus lourd (Q-PROG-5 B, D-1227) ; T3 monte quand la dernière série atteint
 *   un seuil (25 reps).
 * - nSuns : séries en pourcentage de la TM ; hausse de la TM selon les reps de la série de progression (tableau fourni).
 *
 * Incréments, tranches nSuns et règles de reprise sont publiés par chaque programme et portés par son fichier de contenu (Q-PROG-2, Q-PROG-3,
 * Q-PROG-5, D-1224, D-1225, D-1227) : ce sont des paramètres, aucune constante ici ; les charges de départ sont saisies par Ali (Q-PROG-4 B). Les charges rendues sont brutes, au centième de kg ;
 * l'arrondi au matériel reste l'étape 7 du § 11.2 (snap).
 */

export type ProgramMethod = 'double-progression' | 'wendler-531' | 'linear' | 'gzclp' | 'nsuns';
export const PROGRAM_METHODS: readonly ProgramMethod[] = ['double-progression', 'wendler-531', 'linear', 'gzclp', 'nsuns'];

/** Série prescrite en part de la TM. */
export interface PercentSet {
  readonly percent: number;
  readonly reps: number;
  readonly amrap: boolean;
}
/** Série rendue en kg (brute, avant snap). */
export interface LoadedSet {
  readonly loadKg: number;
  readonly reps: number;
  readonly amrap: boolean;
}

const finitePositive = (n: number): boolean => Number.isFinite(n) && n > 0;
const isShare = (n: number): boolean => Number.isFinite(n) && n > 0 && n <= 1;
/** Centième de kg, sans dérive des flottants (92,5 × 0,75 = 69,375 → 69,38). */
const kg = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

function assert(ok: boolean, message: string): void {
  if (!ok) throw new RangeError(message);
}

/** TM = part du 1RM (0,9 pour le 5/3/1 et le nSuns) ; `null` si le 1RM ou la part sont invalides (aucun nombre inventé). */
export function trainingMaxKg(oneRmKg: number, share: number): number | null {
  return finitePositive(oneRmKg) && isShare(share) ? kg(oneRmKg * share) : null;
}

/** TM du cycle suivant (5/3/1) : + incrément, jamais en baisse. */
export function nextCycleTrainingMax(tmKg: number, incrementKg: number): number {
  assert(finitePositive(tmKg), 'TM invalide');
  assert(Number.isFinite(incrementKg) && incrementKg >= 0, 'incrément invalide');
  return kg(tmKg + incrementKg);
}

/** Séries en pourcentage d'une TM (nSuns, série complémentaire du 5/3/1), dans l'ordre. */
export function percentSetsKg(scheme: readonly PercentSet[], tmKg: number): LoadedSet[] {
  assert(finitePositive(tmKg), 'TM invalide');
  return scheme.map((s) => {
    assert(isShare(s.percent), 'pourcentage hors ]0, 1]');
    return { loadKg: kg(tmKg * s.percent), reps: s.reps, amrap: s.amrap };
  });
}

/** Séries de la semaine `week` (1 = première semaine) ; le cycle se répète (semaine 5 = semaine 1 du cycle suivant). */
export function wendlerWeek(weeks: readonly (readonly PercentSet[])[], week: number, tmKg: number): LoadedSet[] {
  assert(weeks.length > 0, 'cycle vide');
  assert(Number.isInteger(week) && week >= 1, 'semaine invalide');
  return percentSetsKg(weeks[(week - 1) % weeks.length] as readonly PercentSet[], tmKg);
}

/** Tranche d'incrément nSuns : à partir de `minReps` reps sur la série de progression, + `incrementKg` à la TM. */
export interface AmrapStep {
  readonly minReps: number;
  readonly incrementKg: number;
}

/** Hausse de la TM : tranche la plus haute atteinte ; aucune tranche atteinte, tableau vide ou reps invalides : 0. */
export function amrapIncrementKg(reps: number, table: readonly AmrapStep[]): number {
  if (!Number.isFinite(reps) || reps < 0) return 0;
  let best: AmrapStep | null = null;
  for (const step of table) if (reps >= step.minReps && (best === null || step.minReps > best.minReps)) best = step;
  return best ? best.incrementKg : 0;
}

/** Réussite linéaire : chacune des séries prévues faite, au moins au nombre de reps visé. */
export function isLinearSuccess(target: { readonly sets: number; readonly reps: number }, doneReps: readonly number[]): boolean {
  if (doneReps.length < target.sets || target.sets < 1) return false;
  return doneReps.slice(0, target.sets).every((r) => r >= target.reps);
}

export interface LinearState {
  readonly loadKg: number;
  /** Échecs consécutifs à cette charge. */
  readonly failures: number;
}
export interface LinearRule {
  readonly incrementKg: number;
  readonly failuresBeforeDeload: number;
  readonly deloadFactor: number;
}
export type LinearAction = 'increase' | 'hold' | 'deload';

export function nextLinear(state: LinearState, success: boolean, rule: LinearRule): LinearState & { readonly action: LinearAction } {
  assert(finitePositive(state.loadKg), 'charge invalide');
  assert(Number.isInteger(rule.failuresBeforeDeload) && rule.failuresBeforeDeload >= 1, 'échecs avant décharge invalides');
  assert(Number.isFinite(rule.deloadFactor) && rule.deloadFactor > 0 && rule.deloadFactor < 1, 'facteur de décharge invalide');
  assert(Number.isFinite(rule.incrementKg) && rule.incrementKg >= 0, 'incrément invalide');
  if (success) return { loadKg: kg(state.loadKg + rule.incrementKg), failures: 0, action: 'increase' };
  const failures = state.failures + 1;
  if (failures >= rule.failuresBeforeDeload) return { loadKg: kg(state.loadKg * rule.deloadFactor), failures: 0, action: 'deload' };
  return { loadKg: state.loadKg, failures, action: 'hold' };
}

export interface GzclpStage {
  readonly sets: number;
  readonly reps: number;
}
export interface GzclpState {
  /** Index du palier, 0 = premier. */
  readonly stage: number;
  readonly loadKg: number;
  /** Dernière charge faite au premier palier (T2 : base de la reprise plus lourde) ; null si inconnue. */
  readonly lastFirstStageLoadKg: number | null;
}
/** Reprise publiée après l'échec au dernier palier : T1, test d'un nouveau 5RM puis 85 % ; T2, palier 1 plus lourd (~10 kg). */
export type GzclpLastStageRule =
  | { readonly kind: 'retest-5rm'; readonly restartShare: number }
  | { readonly kind: 'restart-heavier'; readonly overLastFirstStageKg: number };
export type GzclpAction = 'increase' | 'next-stage' | 'retest-5rm' | 'restart';

/**
 * T1 et T2 (GZCLP publié) : réussite → même palier, + incrément ; échec → palier suivant à la même charge ; échec au dernier palier →
 * `retest-5rm` (état inchangé : la reprise vient de `gzclpRestartFromFiveRm` après le test) ou `restart` (palier 1, dernière charge
 * du palier 1 + l'écart publié ; sans elle, la charge courante).
 */
export function nextGzclp(stages: readonly GzclpStage[], state: GzclpState, success: boolean, incrementKg: number, onLast: GzclpLastStageRule): GzclpState & { readonly action: GzclpAction } {
  assert(stages.length > 0, 'paliers vides');
  assert(Number.isInteger(state.stage) && state.stage >= 0 && state.stage < stages.length, 'palier hors des paliers');
  assert(finitePositive(state.loadKg), 'charge invalide');
  assert(Number.isFinite(incrementKg) && incrementKg >= 0, 'incrément invalide');
  const lastFirstStageLoadKg = state.stage === 0 ? state.loadKg : state.lastFirstStageLoadKg;
  if (success) return { stage: state.stage, loadKg: kg(state.loadKg + incrementKg), lastFirstStageLoadKg, action: 'increase' };
  if (state.stage + 1 < stages.length) return { stage: state.stage + 1, loadKg: state.loadKg, lastFirstStageLoadKg, action: 'next-stage' };
  if (onLast.kind === 'retest-5rm') {
    assert(isShare(onLast.restartShare), 'part de reprise invalide');
    return { stage: state.stage, loadKg: state.loadKg, lastFirstStageLoadKg, action: 'retest-5rm' };
  }
  assert(Number.isFinite(onLast.overLastFirstStageKg) && onLast.overLastFirstStageKg >= 0, 'écart de reprise invalide');
  return { stage: 0, loadKg: kg((lastFirstStageLoadKg ?? state.loadKg) + onLast.overLastFirstStageKg), lastFirstStageLoadKg, action: 'restart' };
}

/** T1 après le test d'un nouveau 5RM : palier 1 à `restartShare` (85 %) du 5RM. */
export function gzclpRestartFromFiveRm(fiveRmKg: number, rule: { readonly kind: 'retest-5rm'; readonly restartShare: number }): GzclpState {
  assert(finitePositive(fiveRmKg), '5RM invalide');
  assert(isShare(rule.restartShare), 'part de reprise invalide');
  return { stage: 0, loadKg: kg(fiveRmKg * rule.restartShare), lastFirstStageLoadKg: null };
}

/** T3 : + incrément quand la dernière série atteint `increaseAtReps` reps ; sinon charge maintenue. */
export function nextGzclpT3(state: { readonly loadKg: number }, lastSetReps: number, increaseAtReps: number, incrementKg: number): { readonly loadKg: number; readonly action: 'increase' | 'hold' } {
  assert(finitePositive(state.loadKg), 'charge invalide');
  assert(Number.isFinite(incrementKg) && incrementKg >= 0, 'incrément invalide');
  if (Number.isFinite(lastSetReps) && lastSetReps >= increaseAtReps) return { loadKg: kg(state.loadKg + incrementKg), action: 'increase' };
  return { loadKg: state.loadKg, action: 'hold' };
}
