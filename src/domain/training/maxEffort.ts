import { isLocalDate, type LocalDate } from '../types';
import type { GenerationConfig, ProgressionConfig } from './config';
import { isSecondaryExercise } from './constraints';
import { analyzeHistory, current1rmFromSessions, epley, totalLoad, type AnalyzeOptions, type BodyLoad, type SessionEstimate } from './estimate1rm';
import { roundKg, snapDown } from './loadGrid';
import { mesocycleState, validateMesocycleSpec, type MesocycleSpec } from './mesocycle';
import { daysBetween, pausedDaysUntil } from './programPause';
import type { PlannedSet } from './session';
import type { ExerciseKind, ExerciseMetric, ExercisePattern, ExerciseSession } from './types';
import { warmupRamp, type WarmupSet } from './warmup';

/**
 * Séance effort maximal en fin de cycle (MAX-0340 ; BL-225, D-1053 ; règles d'Ali D-1244 à D-1250, Q-109 à Q-115 tranchées A le 15/12).
 * Module pur, sans horloge : la date locale du jour est fournie ; aucune fonction ne modifie son entrée.
 *
 * - Fenêtre (D-1244) : cycle fini (après la semaine de décharge, planifiée ou anticipée) et pas encore clos par le bilan, au plus
 *   `MAX_EFFORT_WINDOW_DAYS` jours effectifs après la décharge (jours de pause retirés) ; cycle illimité : première semaine de chaque bloc
 *   qui suit une décharge ; cycle clos (bilan, « Terminer maintenant ») ou en pause (D-1249) : jamais.
 * - Offre (D-1245, D-1249) : une séance par jour de la routine, dans l'ordre, tant qu'un jour à mouvement principal reste sans séance ;
 *   refus publié sur le cycle (`maxEffortIgnoredBlock`, bloc refusé) ; récupération basse : reportée, jamais allégée.
 * - Mouvements (D-1246) : premier composé chargé (`isSecondaryExercise` faux, métrique `load-reps`, non assisté, non évité) de chaque pattern.
 * - Déroulé (D-1247) : rampe d'échauffement existante (`warmupRamp`) puis une AMRAP à 85 % du 1RM courant arrondie vers le bas ; sans 1RM
 *   ou sans grille de charges connue : exercice retiré (jamais une charge que le matériel ne permet pas, règle de warmup.ts).
 * - Recalage (D-1248) : Epley de l'AMRAP borné à ± `maxGainPerSession` du 1RM courant ; raté (0 répétition), non validé : aucun ; la
 *   semaine 1 suivante part de `1RM recalé / (1 + (haut de plage + RIR) / 30)`, arrondi vers le bas, tant qu'aucune séance ordinaire n'a suivi.
 */

export const MAX_EFFORT_AMRAP_RATIO = 0.85;
export const MAX_EFFORT_REST_SEC = 180;
export const MAX_EFFORT_WINDOW_DAYS = 14;

const isFinitePositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Bloc dont la séance effort maximal est ouverte ce jour (cycle fini : 0), ou null. */
export function maxEffortWindow(spec: MesocycleSpec, today: LocalDate, config: GenerationConfig): { readonly blockIndex: number } | null {
  if (typeof today !== 'string' || !isLocalDate(today) || !validateMesocycleSpec(spec, config)) return null;
  const state = mesocycleState(spec, today, config);
  if (spec.unlimited) return state.phase === 'active' && state.blockWeek === 1 && state.blockIndex >= 1 ? { blockIndex: state.blockIndex } : null;
  if (state.phase !== 'finished') return null;
  const deloadAt = spec.deloadWeek ?? spec.weeks;
  const effective = daysBetween(spec.startDate, today) - pausedDaysUntil(spec.pauses, today, config.lightWeekDays);
  const after = effective - deloadAt * 7;
  return after >= 0 && after < MAX_EFFORT_WINDOW_DAYS ? { blockIndex: 0 } : null;
}

export type MaxEffortOffer =
  | { readonly kind: 'none' }
  | { readonly kind: 'offer' | 'postponed'; readonly blockIndex: number; readonly dayId: string };

export interface MaxEffortOfferInput {
  readonly spec: MesocycleSpec;
  readonly today: LocalDate;
  readonly config: GenerationConfig;
  /** Récupération basse du jour (`isLowRecovery`, § 11.3). */
  readonly lowRecovery: boolean;
  /** Jours de la routine (ordre de la routine) ayant au moins un mouvement principal. */
  readonly eligibleDayIds: readonly string[];
  /** Jours déjà faits en séance effort maximal pendant cette fenêtre. */
  readonly doneDayIds: readonly string[];
}

export function maxEffortOffer(input: MaxEffortOfferInput): MaxEffortOffer {
  const window = maxEffortWindow(input.spec, input.today, input.config);
  if (window === null || input.spec.maxEffortIgnoredBlock === window.blockIndex) return { kind: 'none' };
  const done = new Set(input.doneDayIds);
  const dayId = input.eligibleDayIds.find((id) => !done.has(id));
  if (dayId === undefined) return { kind: 'none' };
  return { kind: input.lowRecovery ? 'postponed' : 'offer', blockIndex: window.blockIndex, dayId };
}

export interface MaxEffortLine {
  readonly exerciseId: string;
  readonly position: number;
  readonly pattern: ExercisePattern;
  readonly kind: ExerciseKind | undefined;
  readonly metric: ExerciseMetric;
  readonly assisted: boolean;
  /** Évité par une gêne déclarée (injuries.ts). */
  readonly avoided: boolean;
}

/** Exercices testés d'un jour, dans l'ordre des positions. */
export function maxEffortMovements(lines: readonly MaxEffortLine[]): string[] {
  const seen = new Set<ExercisePattern>();
  const out: string[] = [];
  for (const l of [...lines].sort((a, b) => a.position - b.position)) {
    if (isSecondaryExercise(l.kind) || l.metric !== 'load-reps' || l.assisted || l.avoided || seen.has(l.pattern)) continue;
    seen.add(l.pattern);
    out.push(l.exerciseId);
  }
  return out;
}

export interface MaxEffortPlan {
  readonly warmup: readonly WarmupSet[];
  readonly amrap: { readonly loadKg: number; readonly restSec: number };
}

/** Rampe et AMRAP d'un mouvement ; null : exercice retiré (1RM inconnu, grille inconnue). */
export function maxEffortPlan(current1rmKg: number | null, loads: readonly number[] | null): MaxEffortPlan | null {
  if (!isFinitePositive(current1rmKg) || loads === null || loads.length === 0) return null;
  const loadKg = snapDown(roundKg(MAX_EFFORT_AMRAP_RATIO * current1rmKg), loads);
  return { warmup: warmupRamp(loadKg, loads), amrap: { loadKg, restSec: MAX_EFFORT_REST_SEC } };
}

export interface Recalibration {
  readonly e1rmKg: number;
  /** Borné par le plafond de ± `maxGainPerSession` (dit à l'écran). */
  readonly bounded: 'up' | 'down' | null;
}

/** 1RM recalé par l'AMRAP ; null : aucun recalage (raté, non validé, 1RM courant inconnu). */
export function recalibrated1rm(
  amrap: { readonly loadKg: number | null; readonly reps: number | null; readonly done: boolean },
  current1rmKg: number | null,
  config: ProgressionConfig,
): Recalibration | null {
  if (!amrap.done || !isFinitePositive(amrap.loadKg) || amrap.reps === null || !Number.isInteger(amrap.reps) || amrap.reps < 1) return null;
  if (!isFinitePositive(current1rmKg)) return null;
  const raw = epley(amrap.loadKg, amrap.reps);
  const hi = current1rmKg * (1 + config.maxGainPerSession);
  const lo = current1rmKg * (1 - config.maxGainPerSession);
  if (raw > hi) return { e1rmKg: roundKg(hi), bounded: 'up' };
  if (raw < lo) return { e1rmKg: roundKg(lo), bounded: 'down' };
  return { e1rmKg: roundKg(raw), bounded: null };
}

/** Charge de la semaine 1 suivante depuis le repère ; RIR absent : 0 ; null si entrée illisible ou grille inconnue. */
export function weekOneLoad(anchor1rmKg: number, repMax: number, rir: number | null, loads: readonly number[] | null): number | null {
  if (!isFinitePositive(anchor1rmKg) || !Number.isInteger(repMax) || repMax < 1 || loads === null || loads.length === 0) return null;
  const r = rir !== null && Number.isFinite(rir) && rir > 0 ? rir : 0;
  return snapDown(anchor1rmKg / (1 + (repMax + r) / 30), loads);
}

/** Le repère vaut tant que la séance effort maximal est dans l'historique et qu'aucune séance ordinaire plus récente ne l'a suivie. */
export function maxEffortAnchorValid(
  workoutId: string | null,
  sessions: readonly { readonly workoutId: string; readonly endedAt: string; readonly maxEffort?: boolean }[],
): boolean {
  if (workoutId === null) return false;
  const anchor = sessions.find((s) => s.workoutId === workoutId);
  if (anchor === undefined) return false;
  const at = Date.parse(anchor.endedAt);
  return !sessions.some((s) => s.maxEffort !== true && s.workoutId !== workoutId && Date.parse(s.endedAt) > at);
}

/** Séries d'un mouvement : rampe (`warmup`), puis l'AMRAP (série de travail, au moins 1 répétition, sans plafond, repos `MAX_EFFORT_REST_SEC`). */
export function maxEffortPlannedSets(exerciseId: string, exerciseName: string, plan: MaxEffortPlan): PlannedSet[] {
  return [
    ...plan.warmup.map((w): PlannedSet => ({ exerciseId, exerciseName, setKind: 'warmup', targetRepsMin: w.reps, targetRepsMax: w.reps, targetLoadKg: w.loadKg, targetRestSec: null })),
    { exerciseId, exerciseName, setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: plan.amrap.loadKg, targetRestSec: plan.amrap.restSec },
  ];
}

/**
 * Repère établi par la séance effort maximal `workoutId` (clôture) : son estimation dans l'analyse du moteur arrêtée à cette séance (séances
 * postérieures exclues). L'analyse recale l'AMRAP en une passe (estimate1rm.ts, Q-165 C, D-1343) : Epley de sa première série de travail, charge
 * totale avec le poids de corps (lest absent lu 0), borné à ± `maxGainPerSession` du 1RM d'avant, lui-même tiré des estimations déjà bornées.
 * Séance absente, non marquée, AMRAP raté ou sans 1RM d'avant : null (rien ne change).
 */
export function anchorOf(history: readonly ExerciseSession[], workoutId: string, config: ProgressionConfig, body: BodyLoad | null = null, options: AnalyzeOptions = {}): Recalibration | null {
  const session = history.find((s) => s.workoutId === workoutId);
  if (session === undefined || session.maxEffort !== true) return null;
  const amrap = [...session.sets].filter((s) => s.setKind === 'work').sort((a, b) => a.position - b.position)[0];
  if (amrap === undefined || amrap.reps === null) return null;
  const end = Date.parse(session.endedAt);
  const upTo = history.filter((s) => s.workoutId === workoutId || Date.parse(s.endedAt) < end);
  const estimate = analyzeHistory(upTo, config, body, options).estimates.find((e) => e.workoutId === workoutId);
  if (estimate?.recalibrated !== true) return null;
  const raw = epley(body === null ? (amrap.loadKg ?? 0) : totalLoad(amrap.loadKg ?? 0, body), amrap.reps);
  const bounded = raw > estimate.e1rmKg + ROUNDING_KG ? 'up' : raw < estimate.e1rmKg - ROUNDING_KG ? 'down' : null;
  return { e1rmKg: estimate.e1rmKg, bounded };
}

/** Écart d'arrondi du recalage (`roundKg`, au centième). */
const ROUNDING_KG = 0.01;

/** 1RM courant d'estimations déjà bornées : le recalage tant que le repère vaut (`maxEffortAnchorValid`), sinon la moyenne du moteur. */
export function boundedCurrent1rm(estimates: readonly SessionEstimate[], history: readonly ExerciseSession[], config: ProgressionConfig): number | null {
  const latest = estimates[0];
  if (latest?.recalibrated === true && maxEffortAnchorValid(latest.workoutId, history)) return latest.e1rmKg;
  return current1rmFromSessions(estimates, config);
}

/**
 * 1RM de la fiche (Q-165 C, D-1343, Ali le 18/12) : un seul 1RM partout. L'analyse du moteur remplace l'estimation de chaque séance effort
 * maximal par son recalage (une passe chronologique, coût linéaire) ; tant que le repère vaut, le 1RM est ce recalage, celui de la phrase de la
 * semaine 1 ; ensuite, la moyenne du moteur sur les estimations bornées. Séance sans recalage (aucun 1RM d'avant) : son estimation telle quelle.
 * Lu par la fiche, la courbe de Progrès, le Strength Score, la prescription, la saisie aberrante et l'AMRAP suivant (maxEffort.concordance.test.ts).
 */
export function boundedMaxEffortEstimates(
  history: readonly ExerciseSession[],
  config: ProgressionConfig,
  body: BodyLoad | null = null,
  options: AnalyzeOptions = {},
): { readonly estimates: readonly SessionEstimate[]; readonly current1rmKg: number | null } {
  const estimates = analyzeHistory(history, config, body, options).estimates;
  return { estimates, current1rmKg: boundedCurrent1rm(estimates, history, config) };
}

/** Rampe et AMRAP de la prochaine séance effort maximal depuis l'historique : 85 % du 1RM borné (`boundedMaxEffortEstimates`). */
export function maxEffortPlanFor(history: readonly ExerciseSession[], loads: readonly number[] | null, config: ProgressionConfig): MaxEffortPlan | null {
  return maxEffortPlan(boundedMaxEffortEstimates(history, config).current1rmKg, loads);
}
