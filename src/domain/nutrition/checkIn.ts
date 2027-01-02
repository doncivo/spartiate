/**
 * Check-in hebdomadaire (PRD § 15.2 ; D-74). Le moteur PROPOSE : une proposition n'est jamais appliquée (`applied: false`) ; Ali accepte,
 * personnalise ou refuse (relançable), et sa modification est conservée avec sa source. Aucun ajustement sans couverture de 2 semaines ;
 * ± 150 kcal / semaine ; protéines 1,6–2,2 g/kg (± 2 g par check-in ; en perte, plafond de 2,6 g/kg, ou 3,1 g/kg de masse maigre si
 * elle est connue et date de 90 jours au plus, D-1340 et D-1405 ; plafond jamais sous le minimum, D-1404 ; première proposition comprise, D-1441) ; lipides ≥ 0,6 g/kg ; l'énergie passe par les glucides ;
 * plancher 1 200 kcal (800 sur confirmation) ; perte ≤ 1 %/semaine ; prise ≤ 0,5 %/semaine (D-1339) ; cible hors de ± 25 % de la dépense : alerte et révision manuelle.
 */

import { GOAL_RATE_MAX_KG } from '../bodyProfile';
import { addDays } from '../localDate';
import type { LocalDate } from '../types';
import { twoWeekCoverage, type TwoWeekCoverage } from './coverage';
import { KCAL_PER_G, NUTRITION_CONFIG, NUTRITION_ENGINE_VERSION } from './config';
import { lowestKcal } from './floor';
import { shiftTarget, weeklyAverageTarget, type RestPlan } from './restDay';
import type { DayTotals, Target, WeighIn } from './types';

export type CheckInStyle = 'guided' | 'collaborative' | 'manual';
export type CheckInAction = 'accept' | 'customize' | 'refuse';

export type Goal =
  | { readonly kind: 'maintain' }
  | { readonly kind: 'loss' | 'gain'; readonly weeklyRateKg: number };

export interface CheckInInput {
  readonly style: CheckInStyle;
  readonly weekEnd: LocalDate;
  readonly days: readonly DayTotals[];
  readonly weighIns: readonly WeighIn[];
  /** Dépense retenue (`estimateTdee().value`). */
  readonly tdee: number | null;
  /** Poids de tendance. */
  readonly weightKg: number | null;
  readonly goal: Goal;
  readonly currentTarget: Target | null;
  /** Ali a confirmé explicitement que la cible peut descendre sous 1 200 kcal (jamais sous 800). */
  readonly lowFloorConfirmed: boolean;
  /** PROG-01 (D-272) : cible des jours de repos ; `currentTarget` est alors celle des jours d'entraînement. Absente : comportement d'avant. */
  readonly restPlan?: RestPlan | null;
  /** D-1340 : masse maigre connue (kg) ; plafond protéines en perte à 3,1 g/kg de masse maigre. Absente : 2,6 g/kg du poids. */
  readonly leanMassKg?: number | null | undefined;
}

export type CheckInReason = 'manual-style' | 'insufficient-coverage' | 'no-tdee' | 'no-weight' | 'no-goal-rate';
export type Clamp = 'max-weekly-delta' | 'max-loss-rate' | 'max-gain-rate' | 'floor';

export interface Proposal {
  readonly target: Target;
  /** PROG-01 : nouvelle cible des jours de repos (même écart que `target`) ; clé absente sans cible de repos. */
  readonly restTarget?: Target;
  readonly previousTarget: Target | null;
  readonly deltaKcal: number | null;
  readonly initial: boolean;
  readonly clampedBy: readonly Clamp[];
  /** Cible sous 1 200 kcal : n'existe que sur confirmation explicite d'Ali. */
  readonly belowStandardFloor: boolean;
  readonly options: readonly CheckInAction[];
  readonly alternatives: readonly { readonly kind: 'hold'; readonly target: Target }[];
  /** Toujours faux : le moteur ne modifie aucune cible. */
  readonly applied: false;
  readonly trace: {
    readonly engineVersion: number;
    readonly tdee: number;
    readonly desiredKcal: number;
    readonly weeklyRateKg: number;
    readonly weightKg: number;
  };
}

export type CheckInAlert =
  | { readonly kind: 'below-floor'; readonly currentKcal: number }
  | { readonly kind: 'target-vs-tdee'; readonly ratio: number }
  | { readonly kind: 'macros-infeasible'; readonly kcal: number; readonly minimumKcal: number };

export interface CheckInResult {
  readonly engineVersion: number;
  readonly style: CheckInStyle;
  readonly status: 'proposal' | 'suspended' | 'alert' | 'manual';
  readonly reasons: readonly CheckInReason[];
  readonly coverage: TwoWeekCoverage | null;
  readonly proposal: Proposal | null;
  readonly alert: CheckInAlert | null;
}

const EPS = 1e-9;
const ceilEps = (x: number): number => Math.ceil(x - EPS);
const floorEps = (x: number): number => Math.floor(x + EPS);
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** D-1340 : masse maigre dont dépend le plafond protéines (kg) ; `null` quand le plafond se calcule sur le poids (hors perte, ou inconnue). */
export const leanMassCeilingKg = (goalKind?: Goal['kind'], leanMassKg?: number | null): number | null =>
  goalKind === 'loss' && leanMassKg != null && Number.isFinite(leanMassKg) && leanMassKg > 0 ? leanMassKg : null;

/** D-1405 : masse maigre mesurée encore valable à `today` (90 jours au plus, 90e jour compris, en dates civiles) ; `null` : aucune, trop ancienne ou inexploitable. */
export const leanMassInForceKg = (measure: { readonly date: LocalDate; readonly kg: number } | null, today: LocalDate): number | null =>
  measure !== null && Number.isFinite(measure.kg) && measure.kg > 0 && measure.date >= addDays(today, -NUTRITION_CONFIG.leanMassMaxAgeDays) ? measure.kg : null;

/** D-1432 : mesure exploitable mais écartée par son âge (plus de 90 jours). */
export const isLeanMassOutdated = (measure: { readonly date: LocalDate; readonly kg: number } | null, today: LocalDate): boolean =>
  measure !== null && Number.isFinite(measure.kg) && measure.kg > 0 && leanMassInForceKg(measure, today) === null;

/** D-1340 : en perte, plafond 3,1 g/kg de masse maigre si elle est connue, sinon 2,6 g/kg du poids ; autres objectifs 2,2 g/kg. D-1404 : jamais sous le minimum. */
export const proteinRange = (kg: number, goalKind?: Goal['kind'], leanMassKg?: number | null): { min: number; max: number } => {
  const cfg = NUTRITION_CONFIG;
  const lean = leanMassCeilingKg(goalKind, leanMassKg);
  const max = lean !== null ? cfg.proteinMaxPerKgLeanMass * lean : (goalKind === 'loss' ? cfg.proteinMaxPerKgLoss : cfg.proteinMaxPerKg) * kg;
  const min = ceilEps(cfg.proteinMinPerKg * kg);
  return { min, max: Math.max(min, floorEps(max)) };
};
/** D-1431 : en perte, la masse maigre donnerait un plafond sous le minimum ; il est relevé au minimum (D-1404), et l'explication le dit. */
export const isProteinCeilingRaised = (kg: number, goalKind?: Goal['kind'], leanMassKg?: number | null): boolean => {
  const lean = leanMassCeilingKg(goalKind, leanMassKg);
  return lean !== null && floorEps(NUTRITION_CONFIG.proteinMaxPerKgLeanMass * lean) < ceilEps(NUTRITION_CONFIG.proteinMinPerKg * kg);
};
/**
 * D-1339, D-1407 : rythme maximal appliqué au poids (kg par semaine), au centième comme l'accueil l'enregistre et jamais au-delà du maximum du
 * champ (1 kg). Affichage et repère « rythme plafonné » seulement : le calcul garde le plafond exact.
 */
export const weeklyRateCapKg = (kind: 'loss' | 'gain', kg: number): number =>
  Math.min(GOAL_RATE_MAX_KG, Math.round(kg * ((kind === 'loss' ? NUTRITION_CONFIG.maxLossPerWeekFraction : NUTRITION_CONFIG.maxGainPerWeekFraction) * 100)) / 100);
/**
 * D-1339 : le repère « rythme plafonné » n'est dit que si la demande dépasse le plafond arrondi au centième de kg, comme l'accueil enregistre
 * le rythme (81,3 kg à 0,5 % : 0,41 pour 0,4065). Affichage seul : le calcul garde le plafond exact.
 */
const beyondShownCap = (rate: number, kg: number, kind: 'loss' | 'gain'): boolean => rate > weeklyRateCapKg(kind, kg) + EPS;
const fatMin = (kg: number): number => ceilEps(NUTRITION_CONFIG.fatMinPerKg * kg);

function result(
  input: CheckInInput,
  status: CheckInResult['status'],
  extra: Partial<Pick<CheckInResult, 'reasons' | 'coverage' | 'proposal' | 'alert'>> = {},
): CheckInResult {
  return {
    engineVersion: NUTRITION_ENGINE_VERSION,
    style: input.style,
    status,
    reasons: extra.reasons ?? [],
    coverage: extra.coverage ?? null,
    proposal: extra.proposal ?? null,
    alert: extra.alert ?? null,
  };
}

export function proposeCheckIn(input: CheckInInput): CheckInResult {
  const plan = input.restPlan ?? null;
  if (plan === null || input.currentTarget === null) return proposeSingle(input);
  // D-272 : le check-in raisonne sur la moyenne hebdomadaire, puis applique le même écart aux deux cibles (différence conservée).
  const training = input.currentTarget;
  const average = weeklyAverageTarget(training, plan);
  const floor = input.lowFloorConfirmed ? NUTRITION_CONFIG.confirmedFloorKcal : NUTRITION_CONFIG.floorKcal;
  // FIX-PLANCHER (C-031) : le plancher vaut pour la plus basse des deux cibles, pas seulement pour la moyenne.
  const lowestNow = lowestKcal(training, plan);
  if (input.style !== 'manual' && lowestNow < floor && input.tdee !== null && input.weightKg !== null) {
    const coverage = twoWeekCoverage(input.days, input.weighIns, input.weekEnd);
    if (coverage.sufficient) return result(input, 'alert', { coverage, alert: { kind: 'below-floor', currentKcal: lowestNow } });
  }
  const single = proposeSingle({ ...input, currentTarget: average, restPlan: null });
  if (single.proposal === null) return single;
  const p = single.proposal;
  const delta = p.target.kcal - average.kcal;
  const clampedBy: Clamp[] = [...p.clampedBy];
  // Chaque cible est relevée au plancher en vigueur ; l'écart d'avant est conservé tant qu'il ne la fait pas passer dessous.
  const bounded = (base: Target): Target => {
    const shifted = shiftTarget(base, delta, p.target.proteinG, p.target.fatG);
    if (shifted.kcal >= floor) return shifted;
    if (!clampedBy.includes('floor')) clampedBy.push('floor');
    return shiftTarget(base, floor - base.kcal, p.target.proteinG, p.target.fatG);
  };
  const target = bounded(training);
  const restTarget = bounded(plan.rest);
  const proposal: Proposal = {
    ...p,
    target,
    restTarget,
    previousTarget: training,
    clampedBy,
    belowStandardFloor: lowestKcal(target, { rest: restTarget, trainingDays: plan.trainingDays }) < NUTRITION_CONFIG.floorKcal,
    alternatives: p.alternatives.length > 0 ? [{ kind: 'hold', target: training }] : [],
  };
  return { ...single, proposal };
}

function proposeSingle(input: CheckInInput): CheckInResult {
  const cfg = NUTRITION_CONFIG;
  const current = input.currentTarget;
  const coverage = current === null ? null : twoWeekCoverage(input.days, input.weighIns, input.weekEnd);

  if (input.style === 'manual') return result(input, 'manual', { reasons: ['manual-style'], coverage });

  const reasons: CheckInReason[] = [];
  if (input.weightKg === null || !(input.weightKg > 0)) reasons.push('no-weight');
  if (input.tdee === null || !(input.tdee > 0)) reasons.push('no-tdee');
  if (coverage !== null && !coverage.sufficient) reasons.push('insufficient-coverage');
  // C-125 : un objectif de perte ou de gain sans rythme exploitable n'est jamais lu comme « maintien » en silence.
  const goal = input.goal;
  if (goal.kind !== 'maintain' && !(Number.isFinite(goal.weeklyRateKg) && goal.weeklyRateKg > 0)) reasons.push('no-goal-rate');
  if (reasons.length > 0 || input.tdee === null || input.weightKg === null) {
    return result(input, 'suspended', { reasons, coverage });
  }
  const { tdee, weightKg } = input;

  const floor = input.lowFloorConfirmed ? cfg.confirmedFloorKcal : cfg.floorKcal;
  if (current !== null && current.kcal < floor) {
    return result(input, 'alert', { coverage, alert: { kind: 'below-floor', currentKcal: current.kcal } });
  }

  const clampedBy: Clamp[] = [];
  let rate = input.goal.kind === 'maintain' || !Number.isFinite(input.goal.weeklyRateKg) ? 0 : Math.max(0, input.goal.weeklyRateKg);
  if (input.goal.kind === 'loss' && rate > cfg.maxLossPerWeekFraction * weightKg) {
    if (beyondShownCap(rate, weightKg, 'loss')) clampedBy.push('max-loss-rate');
    rate = cfg.maxLossPerWeekFraction * weightKg;
  }
  if (input.goal.kind === 'gain' && rate > cfg.maxGainPerWeekFraction * weightKg) {
    if (beyondShownCap(rate, weightKg, 'gain')) clampedBy.push('max-gain-rate');
    rate = cfg.maxGainPerWeekFraction * weightKg;
  }
  const sign = input.goal.kind === 'loss' ? -1 : 1;
  const desiredKcal = Math.round(tdee + (sign * rate * cfg.kcalPerKg) / 7);

  let kcal: number;
  if (current === null) {
    kcal = desiredKcal;
  } else {
    const step = clamp(desiredKcal - current.kcal, -cfg.maxWeeklyDelta, cfg.maxWeeklyDelta);
    if (step !== desiredKcal - current.kcal) clampedBy.push('max-weekly-delta');
    kcal = current.kcal + step;
  }
  if (kcal < floor) {
    kcal = floor;
    clampedBy.push('floor');
  }

  const ratio = (kcal - tdee) / tdee;
  if (Math.abs(ratio) > cfg.alertTdeeFraction) {
    return result(input, 'alert', { coverage, alert: { kind: 'target-vs-tdee', ratio } });
  }

  const { min: pMin, max: pMax } = proteinRange(weightKg, input.goal.kind, input.leanMassKg);
  const fMin = fatMin(weightKg);
  let proteinG: number;
  let fatG: number;
  if (current === null) {
    proteinG = Math.round(cfg.initialProteinPerKg * weightKg);
    // D-1441 (Q-254 B) : en perte, la première proposition ne dépasse pas le plafond annoncé ; les glucides prennent la différence.
    if (input.goal.kind === 'loss') proteinG = Math.min(proteinG, pMax);
    fatG = Math.round(cfg.initialFatPerKg * weightKg);
  } else {
    proteinG = current.proteinG;
    if (proteinG < pMin) proteinG = Math.min(proteinG + cfg.proteinStepG, pMin);
    else if (proteinG > pMax) proteinG = Math.max(proteinG - cfg.proteinStepG, pMax);
    fatG = Math.max(current.fatG, fMin);
  }
  const remainder = kcal - KCAL_PER_G.protein * proteinG - KCAL_PER_G.fat * fatG;
  if (remainder < 0) {
    const minimumKcal = KCAL_PER_G.protein * proteinG + KCAL_PER_G.fat * fatG;
    return result(input, 'alert', { coverage, alert: { kind: 'macros-infeasible', kcal, minimumKcal } });
  }

  const proposal: Proposal = {
    target: { kcal, proteinG, fatG, carbG: Math.round(remainder / KCAL_PER_G.carb) },
    previousTarget: current,
    deltaKcal: current === null ? null : kcal - current.kcal,
    initial: current === null,
    clampedBy,
    belowStandardFloor: kcal < cfg.floorKcal,
    options: ['accept', 'customize', 'refuse'],
    alternatives: input.style === 'collaborative' && current !== null ? [{ kind: 'hold', target: current }] : [],
    applied: false,
    trace: { engineVersion: NUTRITION_ENGINE_VERSION, tdee, desiredKcal, weeklyRateKg: rate, weightKg },
  };
  return result(input, 'proposal', { coverage, proposal });
}

export type CheckInDecision =
  | { readonly action: 'accept' }
  | { readonly action: 'customize'; readonly target: Target }
  | { readonly action: 'refuse' };

export type CheckInWarning = 'below-floor' | 'protein-out-of-range' | 'fat-below-min' | 'beyond-weekly-delta';

export interface CheckInOutcome {
  readonly action: CheckInAction | 'rejected' | 'confirmation-required';
  /** Cible à enregistrer ; `null` si la décision est rejetée ou s'il n'y a pas de cible. */
  readonly target: Target | null;
  /** `nutrition_target.source` : `accepted` (proposition telle quelle) ou `manual` (modifiée par Ali) ; `null` si rien n'est enregistré. */
  readonly source: 'accepted' | 'manual' | null;
  /** Refus : la proposition peut être relancée. */
  readonly retryable: boolean;
  readonly proposedTarget: Target;
  readonly warnings: readonly CheckInWarning[];
}

const validTarget = (t: Target): boolean =>
  Number.isFinite(t.kcal) &&
  t.kcal > 0 &&
  [t.proteinG, t.fatG, t.carbG].every((g) => Number.isFinite(g) && g >= 0);

/**
 * Applique la décision d'Ali : il a le dernier mot, ses valeurs hors règles sont conservées et signalées, jamais corrigées, SAUF le
 * plancher du § 15.2 : sous 800 kcal rejeté, sous 1 200 kcal « confirmation requise » tant que `lowFloorConfirmed` n'est pas donné.
 */
export function resolveCheckIn(input: {
  readonly proposal: Proposal;
  readonly currentTarget: Target | null;
  readonly weightKg: number;
  /** Ali a confirmé explicitement une cible sous 1 200 kcal (§ 15.2). */
  readonly lowFloorConfirmed: boolean;
  readonly decision: CheckInDecision;
  /** D-1340 : objectif et masse maigre pour le plafond protéines ; absents : plafond 2,2 g/kg. */
  readonly goalKind?: Goal['kind'] | undefined;
  readonly leanMassKg?: number | null | undefined;
}): CheckInOutcome {
  const { proposal, currentTarget, decision } = input;
  const proposedTarget = proposal.target;
  if (decision.action === 'accept') {
    return { action: 'accept', target: proposedTarget, source: 'accepted', retryable: false, proposedTarget, warnings: [] };
  }
  if (decision.action === 'refuse') {
    return { action: 'refuse', target: currentTarget, source: null, retryable: true, proposedTarget, warnings: [] };
  }
  if (!validTarget(decision.target) || decision.target.kcal < NUTRITION_CONFIG.confirmedFloorKcal) {
    return { action: 'rejected', target: null, source: null, retryable: true, proposedTarget, warnings: [] };
  }
  const t = decision.target;
  if (t.kcal < NUTRITION_CONFIG.floorKcal && !input.lowFloorConfirmed) {
    return { action: 'confirmation-required', target: null, source: null, retryable: true, proposedTarget, warnings: ['below-floor'] };
  }
  const { min, max } = proteinRange(input.weightKg, input.goalKind, input.leanMassKg);
  const warnings: CheckInWarning[] = [];
  if (t.kcal < NUTRITION_CONFIG.floorKcal) warnings.push('below-floor');
  if (t.proteinG < min || t.proteinG > max) warnings.push('protein-out-of-range');
  if (t.fatG < fatMin(input.weightKg)) warnings.push('fat-below-min');
  if (currentTarget !== null && Math.abs(t.kcal - currentTarget.kcal) > NUTRITION_CONFIG.maxWeeklyDelta) {
    warnings.push('beyond-weekly-delta');
  }
  return { action: 'customize', target: t, source: 'manual', retryable: false, proposedTarget, warnings };
}
