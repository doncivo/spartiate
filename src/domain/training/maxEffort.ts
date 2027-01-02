import { isLocalDate, type LocalDate } from '../types';
import type { GenerationConfig, ProgressionConfig } from './config';
import { isSecondaryExercise } from './constraints';
import { analyzeHistory, bodyLoadOf, current1rmFromSessions, replacesRecalibration, type AmrapRecalibration, type AnalyzeOptions, type BodyLoad, type SessionEstimate } from './estimate1rm';
import { roundKg, snapDown, snapDownBallast } from './loadGrid';
import { maxEffortWeek, mesocycleState, validateMesocycleSpec, type MesocycleSpec } from './mesocycle';
import { daysBetween, pausedDaysUntil } from './programPause';
import type { PlannedSet, WorkoutSet } from './session';
import { isMiniSet } from './setTechnique';
import type { ExerciseKind, ExerciseMetric, ExercisePattern, ExerciseSession } from './types';
import { ballastRamp, warmupRamp, type WarmupSet } from './warmup';

/**
 * Séance effort maximal en fin de cycle (MAX-0340 ; BL-225, D-1053 ; règles d'Ali D-1244 à D-1250, Q-109 à Q-115 tranchées A le 15/12).
 * Module pur, sans horloge : la date locale du jour est fournie ; aucune fonction ne modifie son entrée.
 *
 * - Fenêtre (D-1244) : cycle fini (après la semaine de décharge, planifiée ou anticipée) et pas encore clos par le bilan, au plus
 *   `MAX_EFFORT_WINDOW_DAYS` jours effectifs après la décharge (jours de pause retirés) ; cycle illimité : première semaine de chaque bloc
 *   qui suit une décharge ; cycle clos (bilan, « Terminer maintenant ») ou en pause (D-1249) : jamais.
 * - Offre (D-1245, D-1249) : une séance par jour de la routine, dans l'ordre, tant qu'un jour à mouvement principal reste sans séance ;
 *   un seul test par jour local (D-1438) ;
 *   refus publié sur le cycle (`maxEffortIgnoredBlock`, bloc refusé) ; récupération basse : reportée, jamais allégée.
 * - Mouvements (D-1246) : premier composé chargé (`isSecondaryExercise` faux, métrique `load-reps`, non assisté, non évité) de chaque pattern.
 * - Déroulé (D-1247) : rampe d'échauffement existante (`warmupRamp`) puis une AMRAP à 85 % du 1RM courant arrondie vers le bas ; sans 1RM
 *   ou sans grille de charges connue : exercice retiré (jamais une charge que le matériel ne permet pas, règle de warmup.ts).
 * - Recalage (D-1248) : Epley de l'AMRAP borné à ± `maxGainPerSession` du 1RM courant ; raté (0 répétition), non validé : aucun ; la
 *   semaine 1 suivante part de `1RM recalé / (1 + (haut de plage + RIR) / 30)`, arrondi vers le bas, tant qu'aucune séance ordinaire à moitié faite au moins n'a suivi (D-1445).
 * - Mouvement lesté (Q-175 A, D-1355) : 1RM, repère, semaine 1 et AMRAP suivant sur la charge totale (corps + lest) ; lest = total moins le
 *   corps (`snapDownBallast`, C-030 : jamais négatif). Poids de corps inconnu : lest seul (REV-01), sans rampe (C-030).
 */

export const MAX_EFFORT_AMRAP_RATIO = 0.85;
export const MAX_EFFORT_REST_SEC = 180;
export const MAX_EFFORT_WINDOW_DAYS = 14;

const isFinitePositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Bloc dont la séance effort maximal est ouverte ce jour (cycle fini : 0), ou null. */
export function maxEffortWindow(spec: MesocycleSpec, today: LocalDate, config: GenerationConfig): { readonly blockIndex: number } | null {
  if (typeof today !== 'string' || !isLocalDate(today) || !validateMesocycleSpec(spec, config)) return null;
  const state = mesocycleState(spec, today, config);
  if (!maxEffortWeek(spec.unlimited, state)) return null;
  if (spec.unlimited) return { blockIndex: state.blockIndex };
  const deloadAt = spec.deloadWeek ?? spec.weeks;
  const effective = daysBetween(spec.startDate, today) - pausedDaysUntil(spec.pauses, today, config.lightWeekDays);
  const after = effective - deloadAt * 7;
  return after >= 0 && after < MAX_EFFORT_WINDOW_DAYS ? { blockIndex: 0 } : null;
}

export type MaxEffortOffer =
  | { readonly kind: 'none' }
  /** `testedToday` (D-1438) : un test est déjà fait ce jour, `dayId` attend le lendemain au plus tôt. */
  | { readonly kind: 'offer' | 'postponed' | 'testedToday'; readonly blockIndex: number; readonly dayId: string };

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
  /** D-1438 : une séance effort maximal a commencé ce jour local ; absent : non. */
  readonly testedToday?: boolean;
}

export function maxEffortOffer(input: MaxEffortOfferInput): MaxEffortOffer {
  const window = maxEffortWindow(input.spec, input.today, input.config);
  if (window === null || input.spec.maxEffortIgnoredBlock === window.blockIndex) return { kind: 'none' };
  const done = new Set(input.doneDayIds);
  const dayId = input.eligibleDayIds.find((id) => !done.has(id));
  if (dayId === undefined) return { kind: 'none' };
  return { kind: input.testedToday === true ? 'testedToday' : input.lowRecovery ? 'postponed' : 'offer', blockIndex: window.blockIndex, dayId };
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

/** D-1442 : ce remplaçant peut-il être testé ? Règle de D-1246 pour lui seul, et mouvement de base pas déjà testé par un autre exercice de la séance. */
export function maxEffortReplaces(candidate: Omit<MaxEffortLine, 'position'>, otherPatterns: readonly ExercisePattern[]): boolean {
  return maxEffortMovements([{ ...candidate, position: 0 }]).length === 1 && !otherPatterns.includes(candidate.pattern);
}

/**
 * D-1442 : `exerciseId` est prévu par le test de cette séance et sa série au maximum (première série de travail) reste à faire : sa place peut être
 * reprise. `returningId` : mouvement prévu qui revient à la place d'un remplaçant non testable ; sa place est libre s'il n'est plus dans la séance,
 * même si la série au maximum du remplacé est faite.
 */
export function maxEffortSeatFree(
  workout: { readonly maxEffort?: boolean; readonly maxEffortExercises?: readonly string[]; readonly sets: readonly (Pick<WorkoutSet, 'exerciseId' | 'setKind' | 'position' | 'done' | 'techniqueParentId'>)[] },
  exerciseId: string,
  returningId?: string,
): boolean {
  if (workout.maxEffort === true && returningId !== undefined && workout.maxEffortExercises?.includes(returningId) === true && !workout.sets.some((s) => s.exerciseId === returningId)) return true;
  if (workout.maxEffort !== true || workout.maxEffortExercises?.includes(exerciseId) !== true) return false;
  const amrap = workout.sets.filter((s) => s.exerciseId === exerciseId && s.setKind === 'work' && !isMiniSet(s)).sort((a, b) => a.position - b.position)[0];
  return amrap !== undefined && !amrap.done;
}

export interface MaxEffortPlan {
  readonly warmup: readonly WarmupSet[];
  readonly amrap: { readonly loadKg: number; readonly restSec: number };
}

/** Charge à saisir pour une charge totale : la charge arrondie vers le bas ; lesté (`body`), le lest. Jamais appelé pour un assisté (exclu, D-1246). */
const snapTotal = (totalKg: number, loads: readonly number[], body: BodyLoad | null): number => (body === null ? snapDown(totalKg, loads) : snapDownBallast(totalKg, body.baseKg, loads));

/** Rampe et AMRAP d'un mouvement ; null : exercice retiré (1RM inconnu, grille inconnue). */
export function maxEffortPlan(current1rmKg: number | null, loads: readonly number[] | null, body: BodyLoad | null = null): MaxEffortPlan | null {
  if (!isFinitePositive(current1rmKg) || loads === null || loads.length === 0) return null;
  const loadKg = snapTotal(roundKg(MAX_EFFORT_AMRAP_RATIO * current1rmKg), loads, body);
  return { warmup: body === null ? warmupRamp(loadKg, loads) : ballastRamp(loadKg, body.baseKg, loads), amrap: { loadKg, restSec: MAX_EFFORT_REST_SEC } };
}

/** Recalage d'un AMRAP : la borne est `boundedAmrap` (estimate1rm.ts), seule et partagée. */
export type Recalibration = AmrapRecalibration;

/** Charge (lest si `body`) de la semaine 1 suivante depuis le repère ; RIR absent : 0 ; null si entrée illisible ou grille inconnue. */
export function weekOneLoad(anchor1rmKg: number, repMax: number, rir: number | null, loads: readonly number[] | null, body: BodyLoad | null = null): number | null {
  if (!isFinitePositive(anchor1rmKg) || !Number.isInteger(repMax) || repMax < 1 || loads === null || loads.length === 0) return null;
  const r = rir !== null && Number.isFinite(rir) && rir > 0 ? rir : 0;
  return snapTotal(anchor1rmKg / (1 + (repMax + r) / 30), loads, body);
}

/**
 * Le repère vaut tant que la séance effort maximal est dans l'historique et qu'aucune séance ordinaire plus récente n'a au moins la
 * moitié de ses séries prévues faites (D-1445, `replacesRecalibration` ; exercice sauté ou à peine fait : le recalage vaut encore).
 */
export function maxEffortAnchorValid(
  workoutId: string | null,
  sessions: readonly Pick<ExerciseSession, 'workoutId' | 'endedAt' | 'maxEffort' | 'maxEffortUnknown' | 'sets'>[],
  config: ProgressionConfig,
  body: BodyLoad | null = null,
): boolean {
  if (workoutId === null) return false;
  const anchor = sessions.find((s) => s.workoutId === workoutId);
  if (anchor === undefined) return false;
  const at = Date.parse(anchor.endedAt);
  return !sessions.some((s) => s.workoutId !== workoutId && Date.parse(s.endedAt) > at && replacesRecalibration(s, config, body));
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
  const end = Date.parse(session.endedAt);
  const upTo = history.filter((s) => s.workoutId === workoutId || Date.parse(s.endedAt) < end);
  const estimate = analyzeHistory(upTo, config, body, options).estimates.find((e) => e.workoutId === workoutId);
  if (estimate?.recalibrated === undefined) return null;
  return { e1rmKg: estimate.e1rmKg, bounded: estimate.recalibrated.bounded };
}

/**
 * 1RM recalé qui vaut encore (D-1248, D-1343) : dernière estimation = AMRAP recalé, aucune séance ordinaire à moitié faite au moins depuis ; sinon null. Relu dans
 * l'historique, jamais dans le repère enregistré à la clôture : une série corrigée au journal change le recalage.
 */
export function anchor1rm(estimates: readonly SessionEstimate[], history: readonly ExerciseSession[], config: ProgressionConfig, body: BodyLoad | null = null): number | null {
  const latest = estimates[0];
  return latest?.recalibrated !== undefined && maxEffortAnchorValid(latest.workoutId, history, config, body) ? latest.e1rmKg : null;
}

/** 1RM courant d'estimations déjà bornées : le recalage tant que le repère vaut (`maxEffortAnchorValid`), sinon la moyenne du moteur. */
export function boundedCurrent1rm(estimates: readonly SessionEstimate[], history: readonly ExerciseSession[], config: ProgressionConfig, body: BodyLoad | null = null): number | null {
  return anchor1rm(estimates, history, config, body) ?? current1rmFromSessions(estimates, config);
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
  return { estimates, current1rmKg: boundedCurrent1rm(estimates, history, config, body) };
}

/**
 * Rampe et AMRAP de la prochaine séance effort maximal depuis l'historique : 85 % du 1RM borné (`boundedMaxEffortEstimates`), sur la charge
 * totale d'un lesté (Q-175 A, D-1355) ; poids de corps inconnu : lest seul, sans rampe (C-030).
 */
export function maxEffortPlanFor(
  history: readonly ExerciseSession[],
  loads: readonly number[] | null,
  config: ProgressionConfig,
  exercise: { readonly bodyweightFraction?: number | null; readonly assisted?: boolean } = {},
  bodyweightKg: number | null = null,
): MaxEffortPlan | null {
  const body = bodyLoadOf(exercise, bodyweightKg);
  const plan = maxEffortPlan(boundedMaxEffortEstimates(history, config, body).current1rmKg, loads, body);
  return plan !== null && body === null && (exercise.bodyweightFraction ?? 0) > 0 ? { ...plan, warmup: [] } : plan;
}

/** 1RM recalé annoncé au résumé (Q-115 A, D-1250) : 1RM d'avant la séance, 1RM recalé et sens de la borne ; null : aucun recalage. */
export function recalibrationOf(
  history: readonly ExerciseSession[],
  workoutId: string,
  config: ProgressionConfig,
  body: BodyLoad | null = null,
  options: AnalyzeOptions = {},
): { readonly fromKg: number; readonly toKg: number; readonly bounded: Recalibration['bounded'] } | null {
  const session = history.find((s) => s.workoutId === workoutId);
  const anchor = anchorOf(history, workoutId, config, body, options);
  if (session === undefined || anchor === null) return null;
  const end = Date.parse(session.endedAt);
  const from = boundedMaxEffortEstimates(history.filter((s) => Date.parse(s.endedAt) < end), config, body, options).current1rmKg;
  return from === null ? null : { fromKg: roundKg(from), toKg: anchor.e1rmKg, bounded: anchor.bounded };
}

/** Jours de la routine déjà faits dans la fenêtre `blockIndex` : la même fenêtre (jours effectifs, pauses retirées) relue au jour de chaque séance. */
export function maxEffortDoneDays(
  spec: MesocycleSpec,
  blockIndex: number,
  sessions: readonly { readonly dayId: string | null; readonly day: LocalDate }[],
  config: GenerationConfig,
): string[] {
  return sessions.flatMap((s) => (s.dayId !== null && maxEffortWindow(spec, s.day, config)?.blockIndex === blockIndex ? [s.dayId] : []));
}
