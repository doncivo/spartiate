import { withExerciseOverrides, ENGINE_VERSION, REASON_ORDER, STRENGTH_BODYWEIGHT_EXPONENT, STRENGTH_LIFT_THRESHOLDS, STRENGTH_NORMALIZED_BODYWEIGHT_KG, type ProgressionConfig } from './config';
import { activeConstraints, reduces, reducedTarget, type ActiveConstraints, type ConstraintContext } from './constraints';
import { compareInstants, epley } from './estimate1rm';
import { loadGrid, nextLoadAbove, roundKg, snapDown } from './loadGrid';
import {
  amrapIncrementKg,
  gzclpRestartFromFiveRm,
  isLinearSuccess,
  nextCycleTrainingMax,
  nextGzclp,
  nextLinear,
  percentSetsKg,
  trainingMaxKg,
  wendlerWeek,
  type AmrapStep,
  type GzclpLastStageRule,
  type GzclpStage,
  type PercentSet,
  type ProgramMethod,
} from './programMethods';
import type { PrescribeInput, Prescription, PrescriptionHeadline, ReasonCode } from './types';

/**
 * PROG-0341 (BL-221, ADR 0021, D-1223, D-1226, D-1230, D-1286 à D-1290) : moteur branché par méthode. Module pur : même entrée → même sortie,
 * aucune horloge, aucune I/O.
 *
 * - Une ligne de routine issue d'un programme connu porte une méthode (`LineMethod`, colonne `routine_exercise.method_prescription`, JSON
 *   versionné, lu strictement : illisible = double progression et erreur dite par l'appelant). Chaque ligne est autonome : les constantes publiées
 *   de la méthode (semaines du 5/3/1, paliers GZCLP, échecs avant décharge…) y sont copiées au chargement du programme.
 * - L'état de méthode (TM, charge, palier, échecs, semaines faites, test du 5RM attendu, +1 cran attendu) est rangé par routine, exercice et
 *   emplacement (`MethodSlot`) : deux lignes du même mouvement et du même emplacement partagent l'état (squat 3×5+ des jours 3 et 6 du PPL).
 * - Prescription (`prescribeMethod`) : la règle de méthode remplace les étapes 3 à 5 du § 11.2 ; journée rouge, séance allégée, inactivité et
 *   décharge s'appliquent ensuite EN BAISSE SEULEMENT (Q-95 A, D-1230), puis l'arrondi au matériel (vers le bas, comme l'étape 7).
 * - Clôture (`closeExerciseMethods`) : état suivant depuis les séries FAITES (une charge modifiée par Ali est la référence), jamais sur une séance
 *   partielle (§ 11.5) ; une même séance n'est jamais appliquée deux fois (`lastWorkoutId`).
 */

export type MethodSlot = 'tm' | 'linear' | 'T1' | 'T2' | 'T3';
export const METHOD_SLOTS: readonly MethodSlot[] = ['tm', 'linear', 'T1', 'T2', 'T3'];
export type GzclpTier = 'T1' | 'T2' | 'T3';

/** Version du JSON d'une ligne à méthode (`routine_exercise.method_prescription`). */
export const LINE_METHOD_VERSION = 1;

export type LineMethod =
  | { readonly kind: 'linear'; readonly incrementKg: number; readonly amrapLastSet: boolean; readonly failuresBeforeDeload: number; readonly deloadFactor: number }
  | { readonly kind: 'wendler-main'; readonly cycleIncrementKg: number; readonly weeks: readonly (readonly PercentSet[])[] }
  | { readonly kind: 'wendler-supplemental'; readonly tmOf: string; readonly percentOfTm: number }
  | {
      readonly kind: 'gzclp';
      readonly tier: GzclpTier;
      /** Null : +1 cran du matériel (T3, Q-PROG-2). */
      readonly incrementKg: number | null;
      readonly stages: readonly GzclpStage[];
      readonly amrapLastSet: boolean;
      readonly onLastStageFailure: GzclpLastStageRule | null;
      readonly increaseAtReps: number | null;
    }
  | { readonly kind: 'percent-sets'; readonly tmOf: string; readonly sets: readonly PercentSet[]; readonly progressionSet: number | null; readonly amrapTable: readonly AmrapStep[] | null }
  | { readonly kind: 'double-progression'; readonly incrementKg: number };

// -----------------------------------------------------------------------------------------------------------------------------------
// Lecture stricte et écriture du JSON d'une ligne
// -----------------------------------------------------------------------------------------------------------------------------------

type Json = Readonly<Record<string, unknown>>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPos = (v: unknown): v is number => isNum(v) && v > 0;
const isNonNeg = (v: unknown): v is number => isNum(v) && v >= 0;
const isInt = (v: unknown, min: number, max: number): v is number => isNum(v) && Number.isInteger(v) && v >= min && v <= max;
const isShare = (v: unknown): v is number => isNum(v) && v > 0 && v <= 1;
const isExerciseId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.includes('|');

function percentSet(v: unknown): PercentSet | null {
  if (!isObj(v) || !isShare(v['percent']) || !isInt(v['reps'], 1, 100) || typeof v['amrap'] !== 'boolean') return null;
  return { percent: v['percent'], reps: v['reps'], amrap: v['amrap'] };
}
function percentSets(v: unknown, max: number): PercentSet[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > max) return null;
  const out = v.map(percentSet);
  return out.every((s): s is PercentSet => s !== null) ? out : null;
}
function stages(v: unknown): GzclpStage[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > 6) return null;
  const out = v.map((s) => (isObj(s) && isInt(s['sets'], 1, 20) && isInt(s['reps'], 1, 100) ? { sets: s['sets'], reps: s['reps'] } : null));
  return out.every((s): s is GzclpStage => s !== null) ? out : null;
}
function lastStageRule(v: unknown): GzclpLastStageRule | null | undefined {
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  if (v['kind'] === 'retest-5rm' && isShare(v['restartShare'])) return { kind: 'retest-5rm', restartShare: v['restartShare'] };
  if (v['kind'] === 'restart-heavier' && isNonNeg(v['overLastFirstStageKg'])) return { kind: 'restart-heavier', overLastFirstStageKg: v['overLastFirstStageKg'] };
  return undefined;
}
function amrapTable(v: unknown): AmrapStep[] | null | undefined {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v) || v.length > 10) return undefined;
  const out = v.map((s) => (isObj(s) && isInt(s['minReps'], 0, 100) && isNonNeg(s['incrementKg']) ? { minReps: s['minReps'], incrementKg: s['incrementKg'] } : null));
  return out.every((s): s is AmrapStep => s !== null) ? out : undefined;
}

/** Ligne à méthode depuis un objet (JSON de la colonne ou bloc du contenu) ; null si un champ manque ou sort de ses bornes. */
export function lineMethodOf(v: unknown): LineMethod | null {
  if (!isObj(v)) return null;
  switch (v['kind']) {
    case 'linear':
      return isNonNeg(v['incrementKg']) && typeof v['amrapLastSet'] === 'boolean' && isInt(v['failuresBeforeDeload'], 1, 20) && isNum(v['deloadFactor']) && v['deloadFactor'] > 0 && v['deloadFactor'] < 1
        ? { kind: 'linear', incrementKg: v['incrementKg'], amrapLastSet: v['amrapLastSet'], failuresBeforeDeload: v['failuresBeforeDeload'], deloadFactor: v['deloadFactor'] }
        : null;
    case 'wendler-main': {
      if (!isNonNeg(v['cycleIncrementKg']) || !Array.isArray(v['weeks']) || v['weeks'].length < 1 || v['weeks'].length > 8) return null;
      const weeks = v['weeks'].map((w) => percentSets(w, 10));
      return weeks.every((w): w is PercentSet[] => w !== null) ? { kind: 'wendler-main', cycleIncrementKg: v['cycleIncrementKg'], weeks } : null;
    }
    case 'wendler-supplemental':
      return isExerciseId(v['tmOf']) && isShare(v['percentOfTm']) ? { kind: 'wendler-supplemental', tmOf: v['tmOf'], percentOfTm: v['percentOfTm'] } : null;
    case 'gzclp': {
      const tier = v['tier'];
      if (tier !== 'T1' && tier !== 'T2' && tier !== 'T3') return null;
      const st = stages(v['stages']);
      const onLast = lastStageRule(v['onLastStageFailure'] ?? null);
      const increment = v['incrementKg'] ?? null;
      const atReps = v['increaseAtReps'] ?? null;
      if (st === null || onLast === undefined || typeof v['amrapLastSet'] !== 'boolean') return null;
      if (increment !== null && !isNonNeg(increment)) return null;
      if (atReps !== null && !isInt(atReps, 1, 100)) return null;
      // T3 : un seul palier, seuil de hausse ; T1 et T2 : règle du dernier palier.
      if (tier === 'T3' ? atReps === null : onLast === null) return null;
      return { kind: 'gzclp', tier, incrementKg: increment, stages: st, amrapLastSet: v['amrapLastSet'], onLastStageFailure: onLast, increaseAtReps: atReps };
    }
    case 'percent-sets': {
      const sets = percentSets(v['sets'], 12);
      const table = amrapTable(v['amrapTable']);
      const progression = v['progressionSet'] ?? null;
      if (!isExerciseId(v['tmOf']) || sets === null || table === undefined) return null;
      if (progression !== null && !(isInt(progression, 1, sets.length) && sets[progression - 1]?.amrap === true && table !== null)) return null;
      return { kind: 'percent-sets', tmOf: v['tmOf'], sets, progressionSet: progression, amrapTable: progression === null ? null : table };
    }
    case 'double-progression':
      return isPos(v['incrementKg']) ? { kind: 'double-progression', incrementKg: v['incrementKg'] } : null;
    default:
      return null;
  }
}

/** JSON de la colonne (`{ v: 1, … }`). */
export function serializeLineMethod(method: LineMethod): string {
  return JSON.stringify({ v: LINE_METHOD_VERSION, ...method });
}

/** Lecture de la colonne : `null` (aucune méthode), méthode lue, ou illisible (version inconnue, JSON cassé, champ hors bornes). */
export function readLineMethod(raw: string | null | undefined): { readonly method: LineMethod | null; readonly unreadable: boolean } {
  if (raw === null || raw === undefined) return { method: null, unreadable: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { method: null, unreadable: true };
  }
  if (!isObj(parsed) || parsed['v'] !== LINE_METHOD_VERSION) return { method: null, unreadable: true };
  const method = lineMethodOf(parsed);
  return method === null ? { method: null, unreadable: true } : { method, unreadable: false };
}

/**
 * Ligne à méthode depuis le contenu au schéma 2 (bloc `progression` du programme, `prescription` de la ligne) : les constantes de la méthode sont
 * copiées dans la ligne. Double progression sans incrément publié : null (ligne ordinaire, cran du matériel, D-1291).
 */
export function lineMethodFromContent(progression: unknown, prescription: unknown): LineMethod | null {
  if (!isObj(progression) || !isObj(prescription)) return null;
  const p = prescription;
  switch (p['kind']) {
    case 'linear':
      return lineMethodOf({ ...p, failuresBeforeDeload: progression['failuresBeforeDeload'], deloadFactor: progression['deloadFactor'] });
    case 'wendler-main':
      return lineMethodOf({ ...p, weeks: progression['weeks'] });
    case 'gzclp': {
      const tiers = progression['tiers'];
      const tier = isObj(tiers) && typeof p['tier'] === 'string' ? tiers[p['tier']] : undefined;
      if (!isObj(tier)) return null;
      return lineMethodOf({ kind: 'gzclp', tier: p['tier'], incrementKg: p['incrementKg'] ?? null, stages: tier['stages'], amrapLastSet: tier['amrapLastSet'], onLastStageFailure: tier['onLastStageFailure'] ?? null, increaseAtReps: tier['increaseAtReps'] ?? null });
    }
    case 'double-progression':
      return p['incrementKg'] === undefined || p['incrementKg'] === null ? null : lineMethodOf(p);
    default:
      return lineMethodOf(p);
  }
}

// -----------------------------------------------------------------------------------------------------------------------------------
// État de méthode
// -----------------------------------------------------------------------------------------------------------------------------------

export type MethodAction = 'start' | 'increase' | 'hold' | 'deload' | 'next-stage' | 'retest-5rm' | 'restart' | 'week' | 'cycle';

export interface MethodState {
  readonly exerciseId: string;
  readonly slot: MethodSlot;
  /** Charge courante (linéaire, GZCLP) ; null : à saisir. */
  readonly loadKg: number | null;
  /** Training max (5/3/1, nSuns) ; null : à saisir. */
  readonly tmKg: number | null;
  /** Palier GZCLP (0 = premier). */
  readonly stage: number;
  /** Échecs consécutifs à cette charge (linéaire). */
  readonly failures: number;
  /** Dernière charge faite au premier palier (GZCLP T2). */
  readonly anchorKg: number | null;
  /** Semaines du 5/3/1 faites depuis le début (le cycle avance aux séances faites, D-1289). */
  readonly weeksDone: number;
  /** GZCLP T1 : test du 5RM proposé à la prochaine séance (D-1288). */
  readonly retest: boolean;
  /** GZCLP T3 sans incrément publié : +1 cran du matériel à la prochaine séance. */
  readonly bump: boolean;
  /** Dernière règle appliquée (texte de la proposition) ; null : aucune séance encore. */
  readonly lastAction: MethodAction | null;
  /** Séance dont la clôture a produit cet état (une séance n'est jamais appliquée deux fois). */
  readonly lastWorkoutId: string | null;
}

/** Emplacement d'état d'une ligne : mouvement qui porte l'état et emplacement ; null : aucune (double progression). */
export function methodSlotOf(method: LineMethod, exerciseId: string): { readonly exerciseId: string; readonly slot: MethodSlot } | null {
  switch (method.kind) {
    case 'linear':
      return { exerciseId, slot: 'linear' };
    case 'wendler-main':
      return { exerciseId, slot: 'tm' };
    case 'wendler-supplemental':
    case 'percent-sets':
      return { exerciseId: method.tmOf, slot: 'tm' };
    case 'gzclp':
      return { exerciseId, slot: method.tier };
    case 'double-progression':
      return null;
  }
}

/** Identifiant naturel de la ligne d'état : deux appareils qui créent le même état écrivent la même ligne. */
export const methodStateId = (routineId: string, exerciseId: string, slot: MethodSlot): string => `${routineId}|${slot}|${exerciseId}`;

/**
 * PROG-0341, relecture (point 5) : l'état d'un mouvement est publié comme UN SEUL champ JSON versionné (`program_method_state.state`) : une
 * écriture atomique, un HLC ; un appareil ne reçoit jamais un mélange palier / charge / échecs qu'aucun n'a calculé.
 */
export const METHOD_STATE_VERSION = 1;
const METHOD_ACTIONS: readonly MethodAction[] = ['start', 'increase', 'hold', 'deload', 'next-stage', 'retest-5rm', 'restart', 'week', 'cycle'];
const positiveOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 2000);
const countUpTo = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** Valeurs de l'état dans leurs bornes (écriture refusée sinon ; lecture : état illisible). */
export function methodStateInBounds(s: MethodState): boolean {
  return (
    positiveOrNull(s.loadKg) &&
    positiveOrNull(s.tmKg) &&
    positiveOrNull(s.anchorKg) &&
    countUpTo(s.stage, 20) &&
    countUpTo(s.failures, 100) &&
    countUpTo(s.weeksDone, 100000) &&
    typeof s.retest === 'boolean' &&
    typeof s.bump === 'boolean' &&
    (s.lastAction === null || METHOD_ACTIONS.includes(s.lastAction)) &&
    (s.lastWorkoutId === null || (typeof s.lastWorkoutId === 'string' && s.lastWorkoutId.length > 0 && s.lastWorkoutId.length <= 64))
  );
}

/** JSON publié de l'état (sans l'exercice ni l'emplacement, portés par la ligne). */
export function serializeMethodState(s: MethodState): string {
  return JSON.stringify({ v: METHOD_STATE_VERSION, loadKg: s.loadKg, tmKg: s.tmKg, stage: s.stage, failures: s.failures, anchorKg: s.anchorKg, weeksDone: s.weeksDone, retest: s.retest, bump: s.bump, lastAction: s.lastAction, lastWorkoutId: s.lastWorkoutId });
}

/** Lecture stricte : version, clés et bornes ; illisible (reçu d'un autre appareil) : null, jamais un calcul faux. */
export function readMethodState(raw: unknown, exerciseId: string, slot: MethodSlot): MethodState | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o['v'] !== METHOD_STATE_VERSION) return null;
  const state = {
    exerciseId,
    slot,
    loadKg: o['loadKg'] as number | null,
    tmKg: o['tmKg'] as number | null,
    stage: o['stage'] as number,
    failures: o['failures'] as number,
    anchorKg: o['anchorKg'] as number | null,
    weeksDone: o['weeksDone'] as number,
    retest: o['retest'] as boolean,
    bump: o['bump'] as boolean,
    lastAction: o['lastAction'] as MethodAction | null,
    lastWorkoutId: o['lastWorkoutId'] as string | null,
  } satisfies MethodState;
  return METHOD_SLOTS.includes(slot) && methodStateInBounds(state) ? state : null;
}

export function emptyMethodState(exerciseId: string, slot: MethodSlot): MethodState {
  return { exerciseId, slot, loadKg: null, tmKg: null, stage: 0, failures: 0, anchorKg: null, weeksDone: 0, retest: false, bump: false, lastAction: null, lastWorkoutId: null };
}

export type MethodStateLookup = (exerciseId: string, slot: MethodSlot) => MethodState | null;

/** Semaine du 5/3/1 de la routine (1 = première) : la semaine la moins avancée des mouvements principaux (D-1289). */
export function wendlerRoutineWeek(mainStates: readonly MethodState[]): number {
  if (mainStates.length === 0) return 1;
  return Math.min(...mainStates.map((s) => s.weeksDone)) + 1;
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Plan d'un exercice dans un jour
// -----------------------------------------------------------------------------------------------------------------------------------

export interface MethodLineInput {
  readonly method: LineMethod;
  readonly sets: number;
  readonly repMin: number;
  readonly repMax: number;
}

/** Série prévue par la méthode, brute (avant contraintes et arrondi) ; charge null : à saisir. */
export interface MethodSet {
  readonly reps: number;
  readonly loadKg: number | null;
  /** Série « + » : au maximum de répétitions (D-1287). */
  readonly amrap: boolean;
}

/** Étape dite par la proposition (D-1287). */
export type MethodStep =
  | { readonly kind: 'linear'; readonly sets: number; readonly reps: number; readonly amrap: boolean; readonly action: MethodAction | null; readonly incrementKg: number; readonly loadKg: number | null }
  | { readonly kind: 'wendler-main'; readonly week: number; readonly sets: readonly PercentSet[]; readonly tmKg: number | null }
  | { readonly kind: 'wendler-supplemental'; readonly sets: number; readonly reps: number; readonly percent: number; readonly tmKg: number | null }
  | { readonly kind: 'gzclp'; readonly tier: GzclpTier; readonly sets: number; readonly reps: number; readonly amrap: boolean; readonly retest: boolean; readonly action: MethodAction | null }
  | { readonly kind: 'percent-sets'; readonly sets: readonly PercentSet[]; readonly tmKg: number | null; readonly progressionSet: number | null }
  | { readonly kind: 'double-progression'; readonly incrementKg: number };

export interface MethodPlan {
  readonly method: ProgramMethod;
  readonly sets: readonly MethodSet[];
  readonly steps: readonly MethodStep[];
}

const methodOfLine = (m: LineMethod): ProgramMethod =>
  m.kind === 'linear' ? 'linear' : m.kind === 'wendler-main' || m.kind === 'wendler-supplemental' ? 'wendler-531' : m.kind === 'gzclp' ? 'gzclp' : m.kind === 'percent-sets' ? 'nsuns' : 'double-progression';

/** Nombre de séries prévues d'une ligne (palier GZCLP courant, test du 5RM : une série de 5). */
export function plannedSetCount(line: MethodLineInput, state: MethodState | null): number {
  const m = line.method;
  if (m.kind === 'gzclp') {
    if (m.tier === 'T1' && state?.retest === true) return 1;
    const stage = m.stages[Math.min(state?.stage ?? 0, m.stages.length - 1)] ?? m.stages[0];
    return stage?.sets ?? line.sets;
  }
  if (m.kind === 'wendler-main') return Math.max(...m.weeks.map((w) => w.length));
  if (m.kind === 'percent-sets') return m.sets.length;
  return line.sets;
}

/** Plus petit cran du matériel au-dessus d'une charge (T3 sans incrément publié) ; null au maximum. */
export type StepUp = (loadKg: number) => number | null;

/**
 * Séries d'un exercice dans un jour : ses lignes à méthode dans l'ordre (5/3/1 : séries principales puis 5 × 10 « Boring But Big » du même
 * mouvement). Null si aucune ligne n'a de méthode d'état (double progression seule : le moteur du § 11 garde la main).
 */
export function methodPlan(lines: readonly MethodLineInput[], stateOf: MethodStateLookup, options: { readonly routineWeek: number; readonly stepUp: StepUp }): MethodPlan | null {
  const methodLines = lines.filter((l) => l.method.kind !== 'double-progression');
  const first = methodLines[0];
  if (first === undefined) return null;
  const sets: MethodSet[] = [];
  const steps: MethodStep[] = [];
  const stateFor = (m: LineMethod, exerciseId = ''): MethodState | null => {
    const slot = methodSlotOf(m, exerciseId);
    return slot === null ? null : stateOf(slot.exerciseId, slot.slot);
  };
  for (const line of methodLines) {
    const m = line.method;
    switch (m.kind) {
      case 'linear': {
        const state = stateFor(m, '');
        const loadKg = state?.loadKg ?? null;
        for (let i = 0; i < line.sets; i += 1) sets.push({ reps: line.repMin, loadKg, amrap: m.amrapLastSet && i === line.sets - 1 });
        steps.push({ kind: 'linear', sets: line.sets, reps: line.repMin, amrap: m.amrapLastSet, action: state?.lastAction ?? null, incrementKg: m.incrementKg, loadKg });
        break;
      }
      case 'wendler-main': {
        const tm = stateFor(m)?.tmKg ?? null;
        const weekSets = m.weeks[(options.routineWeek - 1) % m.weeks.length] ?? m.weeks[0] ?? [];
        const loaded = tm === null ? weekSets.map((s) => ({ reps: s.reps, loadKg: null, amrap: s.amrap })) : wendlerWeek(m.weeks, options.routineWeek, tm);
        sets.push(...loaded);
        steps.push({ kind: 'wendler-main', week: ((options.routineWeek - 1) % m.weeks.length) + 1, sets: weekSets, tmKg: tm });
        break;
      }
      case 'wendler-supplemental': {
        const tm = stateFor(m)?.tmKg ?? null;
        const loadKg = tm === null ? null : roundKg(tm * m.percentOfTm);
        for (let i = 0; i < line.sets; i += 1) sets.push({ reps: line.repMin, loadKg, amrap: false });
        steps.push({ kind: 'wendler-supplemental', sets: line.sets, reps: line.repMin, percent: m.percentOfTm, tmKg: tm });
        break;
      }
      case 'gzclp': {
        const state = stateFor(m, '');
        if (m.tier === 'T1' && state?.retest === true) {
          // D-1288 : test du 5RM, montée par paliers jusqu'à 5 répétitions ; la charge est à trouver (aucun chiffre deviné).
          sets.push({ reps: 5, loadKg: null, amrap: false });
          steps.push({ kind: 'gzclp', tier: m.tier, sets: 1, reps: 5, amrap: false, retest: true, action: state.lastAction });
          break;
        }
        const index = Math.min(state?.stage ?? 0, m.stages.length - 1);
        const stage = m.stages[index] ?? { sets: line.sets, reps: line.repMin };
        let loadKg = state?.loadKg ?? null;
        if (loadKg !== null && m.tier === 'T3' && state?.bump === true) loadKg = m.incrementKg === null ? options.stepUp(loadKg) ?? loadKg : roundKg(loadKg + m.incrementKg);
        for (let i = 0; i < stage.sets; i += 1) sets.push({ reps: stage.reps, loadKg, amrap: m.amrapLastSet && i === stage.sets - 1 });
        steps.push({ kind: 'gzclp', tier: m.tier, sets: stage.sets, reps: stage.reps, amrap: m.amrapLastSet, retest: false, action: state?.lastAction ?? null });
        break;
      }
      case 'percent-sets': {
        const tm = stateFor(m)?.tmKg ?? null;
        sets.push(...(tm === null ? m.sets.map((s) => ({ reps: s.reps, loadKg: null, amrap: s.amrap })) : percentSetsKg(m.sets, tm)));
        steps.push({ kind: 'percent-sets', sets: m.sets, tmKg: tm, progressionSet: m.progressionSet });
        break;
      }
    }
  }
  return { method: methodOfLine(first.method), sets, steps };
}

/** La même chose avec l'identifiant de l'exercice (les lignes linéaires et GZCLP portent l'état du mouvement lui-même). */
export function methodPlanFor(exerciseId: string, lines: readonly MethodLineInput[], stateOf: MethodStateLookup, options: { readonly routineWeek: number; readonly stepUp: StepUp }): MethodPlan | null {
  return methodPlan(lines, (id, slot) => stateOf(id === '' ? exerciseId : id, slot), options);
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Prescription : méthode, puis contraintes en baisse seulement, puis arrondi
// -----------------------------------------------------------------------------------------------------------------------------------

const EPS = 1e-9;

function constraintReasons(c: ActiveConstraints, reasons: Set<ReasonCode>): void {
  if (c.inactivityCut > 0) reasons.add('inactivity-discount');
  if (c.deload) reasons.add('deload');
  if (c.lowRecovery) reasons.add('recovery-low');
}
const reducedHeadline = (c: ActiveConstraints): PrescriptionHeadline => (c.deload ? 'deload' : c.inactivityCut > 0 ? 'inactivity' : 'recovery-low');

/** Arrondi au matériel vers le bas (étape 7) ; sans grille, au demi-kilo inférieur. */
function snapLoad(kg: number, loads: readonly number[] | null, config: ProgressionConfig): number {
  if (loads === null || loads.length === 0) return roundKg(Math.floor(kg / config.unknownGridRoundingKg + EPS) * config.unknownGridRoundingKg);
  return snapDown(kg, loads);
}

/**
 * Prescription d'un exercice à méthode (ADR 0021, Q-95 A) : séries de la méthode ; journée rouge, séance allégée, inactivité et décharge
 * réduisent ensuite (facteurs et séries du § 11, jamais une hausse) ; la fatigue et la stagnation de la double progression ne s'appliquent pas
 * (remplacées par la règle de méthode) ; arrondi au matériel vers le bas. Une charge inconnue : « à saisir » (aucun chiffre deviné).
 */
export function prescribeMethod(input: PrescribeInput, plan: MethodPlan): Prescription {
  const config = withExerciseOverrides(input.config, input.exercise.configOverrides);
  const reasons = new Set<ReasonCode>();
  const finish = (p: Omit<Prescription, 'reasons' | 'engineVersion' | 'activeConfig'>): Prescription => ({
    ...p,
    reasons: REASON_ORDER.filter((code) => reasons.has(code)),
    engineVersion: ENGINE_VERSION,
    activeConfig: config,
  });
  const base = { reference: null, ladderSetIndex: null, estimated1rmKg: null, confidence: 1, recalibration: null, deltaKg: null, options: [], method: plan } as const;
  if (plan.sets.some((s) => s.loadKg === null)) {
    reasons.add('no-history');
    return finish({
      ...base,
      status: 'to-enter',
      headline: 'to-enter',
      sets: plan.sets.map((s) => ({ reps: s.reps, loadKg: null, ...(s.amrap ? { amrap: true } : {}) })),
      loadKg: null,
      deload: false,
      rirTarget: input.target.rir,
      inactivityCut: 0,
    });
  }
  const c = methodConstraintsOf(input, config);
  let raw = plan.sets.map((s) => ({ reps: s.reps, loadKg: s.loadKg as number, amrap: s.amrap }));
  const reduced = reduces(c);
  if (reduced) {
    constraintReasons(c, reasons);
    if (c.lowRecovery && input.recovery?.redDay === true) reasons.add('recovery-red-day');
    // Facteur et nombre de séries du § 11 (référence unitaire) : appliqués à chaque série, jamais au-dessus de la méthode.
    const cut = reducedTarget(c, { loadKg: 1, reps: raw.map((s) => s.reps) }, input.exercise.kind, config, false);
    if (cut.recoverySetRemoved) reasons.add('recovery-set-removed');
    const factor = Math.min(1, cut.targetKg);
    raw = raw.slice(0, cut.reps.length).map((s) => ({ ...s, loadKg: s.loadKg * factor }));
  }
  const loads = loadGrid(input.exercise.equipment, input.equipment)?.loads ?? null;
  const sets = raw.map((s) => ({ reps: s.reps, loadKg: snapLoad(s.loadKg, loads, config), ...(s.amrap ? { amrap: true } : {}) }));
  const top = Math.max(...sets.map((s) => s.loadKg));
  return finish({
    ...base,
    status: 'prescribed',
    headline: reduced ? reducedHeadline(c) : 'method',
    sets,
    loadKg: top,
    deload: c.deload,
    rirTarget: c.deload ? Math.max(input.target.rir ?? 0, config.deloadRirAtLeast) : input.target.rir,
    inactivityCut: c.inactivityCut,
  });
}

/** Plus petit cran au-dessus sur la grille de l'exercice ; sans grille, + `unknownIncrementKg`. */
export function gridStepUp(loads: readonly number[] | null, config: ProgressionConfig): StepUp {
  return (kg) => (loads === null || loads.length === 0 ? roundKg(kg + config.unknownIncrementKg) : nextLoadAbove(kg, loads));
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Clôture
// -----------------------------------------------------------------------------------------------------------------------------------

export interface ClosedWorkSet {
  readonly reps: number | null;
  readonly loadKg: number | null;
  readonly done: boolean;
}

/** Charge de travail retenue : la plus fréquente des séries faites (à égalité, la plus lourde) ; null sans charge. */
function workedLoad(sets: readonly ClosedWorkSet[]): number | null {
  const counts = new Map<number, number>();
  for (const s of sets) if (s.done && s.loadKg !== null && s.loadKg > 0) counts.set(s.loadKg, (counts.get(s.loadKg) ?? 0) + 1);
  let best: [number, number] | null = null;
  for (const [load, count] of counts) if (best === null || count > best[1] || (count === best[1] && load > best[0])) best = [load, count];
  return best?.[0] ?? null;
}
/**
 * Séries « + » du 5/3/1 restées sous leur minimum (D-1345). Les séries de l'exercice ne disent pas leur ligne : une série principale
 * supprimée ferait glisser une série complémentaire (BBB) à la place de la « + ». Les séries « + » sont donc appariées aux séries plus
 * lourdes que la plus lourde série principale sans « + » de la semaine (TM × pourcentage), de la plus lourde à la moins lourde (à charge
 * égale, la plus tardive) ; sans série appariée ou non faite : 0 répétition, manquée.
 */
function missedPlusSets(weekSets: readonly PercentSet[], own: readonly ClosedWorkSet[], tmKg: number): number {
  const plus = weekSets.filter((s) => s.amrap).sort((a, b) => b.percent - a.percent);
  if (plus.length === 0) return 0;
  const floorKg = tmKg * Math.max(0, ...weekSets.filter((s) => !s.amrap).map((s) => s.percent));
  const candidates = own
    .map((s, position) => ({ s, position }))
    .filter(({ s }) => s.loadKg !== null && s.loadKg > floorKg)
    .sort((a, b) => (b.s.loadKg as number) - (a.s.loadKg as number) || b.position - a.position);
  return plus.filter((p, i) => {
    const set = candidates[i]?.s;
    return !(set !== undefined && set.done && (set.reps ?? 0) >= p.reps);
  }).length;
}
const doneReps = (sets: readonly ClosedWorkSet[]): number[] => sets.map((s) => (s.done && s.reps !== null ? s.reps : 0));

/**
 * États suivants après la clôture d'une séance, pour un exercice et ses lignes à méthode dans le jour (même ordre que `methodPlan`). Les séries
 * de travail de l'exercice sont réparties dans l'ordre entre ses lignes (séries prévues de chacune ; les séries ajoutées vont à la dernière).
 * Séance partielle (moins de `minCompletedFraction` des séries faites), séance déjà appliquée ou état inconnu sans charge faite : rien.
 * `routineWeek` : semaine du 5/3/1 de la routine AVANT cette séance (`wendlerRoutineWeek`).
 */
export function closeExerciseMethods(
  exerciseId: string,
  lines: readonly MethodLineInput[],
  work: readonly ClosedWorkSet[],
  stateOf: MethodStateLookup,
  options: { readonly workoutId: string; readonly routineWeek: number; readonly config: ProgressionConfig; readonly reduced?: boolean },
): MethodState[] {
  const methodLines = lines.filter((l) => l.method.kind !== 'double-progression');
  if (methodLines.length === 0 || work.length === 0) return [];
  const doneCount = work.filter((s) => s.done).length;
  if (doneCount < options.config.minCompletedFraction * work.length) return [];
  const resolve = (m: LineMethod): { readonly exerciseId: string; readonly slot: MethodSlot } | null => methodSlotOf(m, exerciseId);
  const out = new Map<string, MethodState>();
  const current = (key: { readonly exerciseId: string; readonly slot: MethodSlot }): MethodState => out.get(`${key.slot}|${key.exerciseId}`) ?? stateOf(key.exerciseId, key.slot) ?? emptyMethodState(key.exerciseId, key.slot);
  const put = (s: MethodState): void => void out.set(`${s.slot}|${s.exerciseId}`, { ...s, lastWorkoutId: options.workoutId });
  let cursor = 0;
  for (const [index, line] of methodLines.entries()) {
    const key = resolve(line.method);
    const planned = plannedSetCount(line, key === null ? null : current(key));
    const own = index === methodLines.length - 1 ? work.slice(cursor) : work.slice(cursor, cursor + planned);
    cursor += own.length;
    if (key === null) continue;
    const state = current(key);
    if (state.lastWorkoutId === options.workoutId) continue;
    const m = line.method;
    const load = workedLoad(own);
    switch (m.kind) {
      case 'linear': {
        if (load === null) break;
        const success = isLinearSuccess({ sets: line.sets, reps: line.repMin }, doneReps(own));
        // Séance réduite (décharge, inactivité, récupération basse) : ni réussite ni échec (D-1304).
        if (options.reduced === true) break;
        const next = nextLinear({ loadKg: load, failures: state.failures }, success, { incrementKg: m.incrementKg, failuresBeforeDeload: m.failuresBeforeDeload, deloadFactor: m.deloadFactor });
        put({ ...state, loadKg: next.loadKg, failures: next.failures, lastAction: next.action });
        break;
      }
      case 'wendler-main': {
        // D-1289 : la semaine avance aux séances faites ; un mouvement en avance attend les autres. Fin de cycle : TM + incrément.
        // D-1345 (Q-167 B) : une série « + » du cycle sous son minimum de répétitions (non faite = 0) → TM inchangée en fin de cycle.
        // `failures` compte ces séries manquées dans le cycle en cours (champ inutilisé du 5/3/1), remis à zéro à l'entrée de chaque cycle
        // (un appareil en 0.34.4 ne le remettait pas). Séance réduite : ni réussite ni échec (D-1304), aucune série manquée.
        if (state.tmKg === null || state.weeksDone + 1 > options.routineWeek) break;
        const weekSets = m.weeks[state.weeksDone % m.weeks.length] ?? [];
        const missed = options.reduced === true ? 0 : missedPlusSets(weekSets, own, state.tmKg);
        const failures = (state.weeksDone % m.weeks.length === 0 ? 0 : state.failures) + missed;
        const weeksDone = state.weeksDone + 1;
        const cycle = weeksDone % m.weeks.length === 0;
        if (!cycle) {
          put({ ...state, weeksDone, failures, lastAction: 'week' });
          break;
        }
        const raise = failures === 0;
        put({ ...state, weeksDone, failures: 0, tmKg: raise ? nextCycleTrainingMax(state.tmKg, m.cycleIncrementKg) : state.tmKg, lastAction: raise ? 'cycle' : 'hold' });
        break;
      }
      case 'wendler-supplemental':
        break;
      case 'gzclp': {
        if (load === null && !(m.tier === 'T1' && state.retest)) break;
        if (options.reduced === true) break;
        if (m.tier === 'T3') {
          const last = own.filter((s) => s.done).at(-1);
          const reached = m.increaseAtReps !== null && last !== undefined && (last.reps ?? 0) >= m.increaseAtReps;
          const loadKg = reached && m.incrementKg !== null ? roundKg((load as number) + m.incrementKg) : (load as number);
          put({ ...state, loadKg, bump: reached && m.incrementKg === null, lastAction: reached ? 'increase' : 'hold' });
          break;
        }
        if (m.tier === 'T1' && state.retest) {
          // D-1288 : 5RM = la plus lourde série faite à 5 répétitions ou plus ; reprise à 85 % au palier 1.
          const fiveRm = own.filter((s) => s.done && (s.reps ?? 0) >= 5 && (s.loadKg ?? 0) > 0).reduce<number | null>((max, s) => Math.max(max ?? 0, s.loadKg as number), null);
          if (fiveRm === null || m.onLastStageFailure?.kind !== 'retest-5rm') break;
          const restart = gzclpRestartFromFiveRm(fiveRm, m.onLastStageFailure);
          put({ ...state, stage: restart.stage, loadKg: restart.loadKg, anchorKg: null, retest: false, lastAction: 'restart' });
          break;
        }
        const stageIndex = Math.min(state.stage, m.stages.length - 1);
        const stage = m.stages[stageIndex] ?? { sets: line.sets, reps: line.repMin };
        const success = isLinearSuccess({ sets: stage.sets, reps: stage.reps }, doneReps(own));
        if (m.onLastStageFailure === null) break;
        const next = nextGzclp(m.stages, { stage: stageIndex, loadKg: load as number, lastFirstStageLoadKg: state.anchorKg }, success, m.incrementKg ?? 0, m.onLastStageFailure);
        put({ ...state, stage: next.stage, loadKg: next.loadKg, anchorKg: next.lastFirstStageLoadKg, retest: next.action === 'retest-5rm', lastAction: next.action });
        break;
      }
      case 'percent-sets': {
        if (m.progressionSet === null || m.amrapTable === null || state.tmKg === null || options.reduced === true) break;
        const amrap = own[m.progressionSet - 1];
        if (amrap === undefined || !amrap.done || amrap.reps === null) break;
        const increment = amrapIncrementKg(amrap.reps, m.amrapTable);
        put({ ...state, tmKg: nextCycleTrainingMax(state.tmKg, increment), lastAction: increment > 0 ? 'increase' : 'hold' });
        break;
      }
    }
  }
  return [...out.values()];
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Charges de départ (Q-91 B, D-1286)
// -----------------------------------------------------------------------------------------------------------------------------------

/** Champ de la liste « Charges de départ » : un par état à charge (TM, charge T1 / T2, charge linéaire). */
export interface StartField {
  readonly exerciseId: string;
  readonly slot: MethodSlot;
  /** `tm` : training max ; `load` : charge de travail. */
  readonly kind: 'tm' | 'load';
  /** Valeur proposée (kg, brute) ; null : aucun historique, à saisir. */
  readonly suggestedKg: number | null;
}

/** 5RM estimé depuis un 1RM (Epley inversé, même formule que le moteur). */
export const fiveRmFromOneRm = (oneRmKg: number): number => oneRmKg / (epley(1, 5));

/**
 * Champs de départ d'un programme, dans l'ordre des lignes : TM = part publiée du 1RM estimé (0,9) ; GZCLP T1 = 85 % et T2 = 65 % du 5RM estimé ;
 * linéaire = 5RM estimé × 0,9 (D-1226). Le T3 n'a pas de champ (sa charge se saisit à la première séance). Un état n'a qu'un champ.
 */
export function startFields(lines: readonly { readonly exerciseId: string; readonly method: LineMethod }[], oneRmOf: (exerciseId: string) => number | null, shares: { readonly trainingMax: number | null }): StartField[] {
  const out: StartField[] = [];
  const seen = new Set<string>();
  for (const { exerciseId, method } of lines) {
    const key = methodSlotOf(method, exerciseId);
    if (key === null || key.slot === 'T3' || seen.has(`${key.slot}|${key.exerciseId}`)) continue;
    seen.add(`${key.slot}|${key.exerciseId}`);
    const oneRm = oneRmOf(key.exerciseId);
    const valid = oneRm !== null && Number.isFinite(oneRm) && oneRm > 0 ? oneRm : null;
    let suggested: number | null = null;
    if (valid !== null) {
      if (key.slot === 'tm') suggested = shares.trainingMax === null ? null : trainingMaxKg(valid, shares.trainingMax);
      else if (key.slot === 'T1') suggested = roundKg(fiveRmFromOneRm(valid) * START_SHARES.T1);
      else if (key.slot === 'T2') suggested = roundKg(fiveRmFromOneRm(valid) * START_SHARES.T2);
      else suggested = roundKg(fiveRmFromOneRm(valid) * START_SHARES.linear);
    }
    out.push({ exerciseId: key.exerciseId, slot: key.slot, kind: key.slot === 'tm' ? 'tm' : 'load', suggestedKg: suggested });
  }
  return out;
}

/** Parts des charges de départ (Q-91, D-1226). */
export const START_SHARES = { T1: 0.85, T2: 0.65, linear: 0.9 } as const;

/** État initial d'un champ de départ saisi (kg > 0) ; null : champ vide, la charge se saisira à la première séance. */
export function startState(field: { readonly exerciseId: string; readonly slot: MethodSlot }, kg: number | null): MethodState | null {
  if (kg === null || !Number.isFinite(kg) || kg <= 0) return null;
  const empty = emptyMethodState(field.exerciseId, field.slot);
  return field.slot === 'tm' ? { ...empty, tmKg: roundKg(kg), lastAction: 'start' } : { ...empty, loadKg: roundKg(kg), lastAction: 'start' };
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Ligne modifiée par Ali (Q-134 A, D-1290)
// -----------------------------------------------------------------------------------------------------------------------------------

/** La ligne garde sa méthode si l'exercice reste à charge (charge × répétitions, non assisté) ; sinon double progression. */
export function keepsMethod(exercise: { readonly metric: string; readonly assisted?: boolean } | undefined): boolean {
  return exercise !== undefined && exercise.metric === 'load-reps' && exercise.assisted !== true;
}

/**
 * PROG-0341, relecture (point 3) : séance allégée, calculée à la clôture depuis les contraintes actives (décharge du cycle, inactivité,
 * récupération basse d'une journée rouge acceptée), jamais depuis l'existence d'une décision enregistrée. Fatigue et stagnation ne comptent pas
 * (`prescribeMethod` ne les applique pas non plus).
 */
export function isReducedSession(ctx: Omit<ConstraintContext, 'estimates'>): boolean {
  return reduces(activeConstraints({ ...ctx, estimates: [] }));
}

/** Contraintes du § 11.2 appliquées à une ligne à méthode (même entrée que la séance) : fatigue et stagnation exclues. */
function methodConstraintsOf(input: PrescribeInput, config: ProgressionConfig): ActiveConstraints {
  const worked = input.history.reduce<string | null>((max, s) => (s.sets.some((x) => x.done) && (max === null || compareInstants(s.endedAt, max) > 0) ? s.endedAt : max), null);
  const muscle = input.muscleLastWorkedAt ?? null;
  return activeConstraints({
    estimates: [],
    lastWorkedAt: muscle !== null && (worked === null || compareInstants(muscle, worked) > 0) ? muscle : worked,
    now: input.now,
    ...(input.utcOffsetMinutes !== undefined ? { utcOffsetMinutes: input.utcOffsetMinutes } : {}),
    deload: input.deload === true,
    recovery: input.recovery,
    config,
    ...(input.deload === true && input.deloadSets !== undefined ? { deloadSets: input.deloadSets } : {}),
    ...(input.deload === true && input.deloadLoad !== undefined ? { deloadLoad: input.deloadLoad } : {}),
  });
}

/** Séance allégée pour une ligne à méthode, depuis l'entrée du moteur reconstruite à la clôture (même lecture que la séance). */
export const isReducedMethodInput = (input: PrescribeInput): boolean => reduces(methodConstraintsOf(input, withExerciseOverrides(input.config, input.exercise.configOverrides)));

/**
 * PROG-0341, Q-146 A (D-1320, § 11.3) : départ prudent d'un mouvement sans historique = standard du niveau (seuils du Strength Score, Q-42,
 * D-744) ramené au poids de corps (inverse de la force relative : × (poids / 80)^(2/3)), puis × (1 − `START_DISCOUNT`). Inconnus : le plus
 * prudent (seuils femme, 80 kg, débutant). Sans standard, ou standard en charge totale (tractions, dips : poids de corps + lest) : null.
 */
export const START_DISCOUNT = 0.1;
const TOTAL_LOAD_STANDARD_KEYS: readonly string[] = ['pull-up', 'chin-up', 'dip'];
const EXPERIENCE_LEVEL_INDEX = { beginner: 0, intermediate: 2, advanced: 3 } as const;

export function prudentStartOneRmKg(
  exercise: { readonly strengthStandardKey: string | null },
  who: { readonly sex: 'male' | 'female' | null; readonly bodyweightKg: number | null; readonly experience: keyof typeof EXPERIENCE_LEVEL_INDEX | null },
): number | null {
  const key = exercise.strengthStandardKey;
  if (key === null || TOTAL_LOAD_STANDARD_KEYS.includes(key)) return null;
  const row = STRENGTH_LIFT_THRESHOLDS[key];
  const standard = row?.[who.sex ?? 'female'][EXPERIENCE_LEVEL_INDEX[who.experience ?? 'beginner']];
  if (standard === undefined || !(standard > 0)) return null;
  const bodyweight = who.bodyweightKg !== null && Number.isFinite(who.bodyweightKg) && who.bodyweightKg > 0 ? who.bodyweightKg : STRENGTH_NORMALIZED_BODYWEIGHT_KG;
  return standard * (bodyweight / STRENGTH_NORMALIZED_BODYWEIGHT_KG) ** STRENGTH_BODYWEIGHT_EXPONENT * (1 - START_DISCOUNT);
}
