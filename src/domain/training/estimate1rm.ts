import { DEFAULT_PROGRESSION_CONFIG, type ProgressionConfig } from './config';
import type { Difficulty, ExerciseSession, HistorySet } from './types';

/**
 * Estimation du 1RM (PRD § 11.2 point 1, § 11.3 ; D-72 point 2). Module pur.
 *
 * - Epley `w × (1 + reps/30)`, indicatif.
 * - 1RM d'une séance = sa meilleure série Epley ; une séance n'est jamais comptée série par série.
 * - 1RM courant = moyenne pondérée des trois dernières séances valides (1 / 0,6 / 0,3), chaque séance gardant le poids 0,25 de sa
 *   meilleure série si elle dépasse 15 reps ou reste sous 60 % du 1RM courant d'avant elle.
 * - Exclus des statistiques (gardés dans l'historique brut) : échauffements, drops, partielles, chronométrées, séries non faites, séries
 *   aberrantes non confirmées (> 150 % du 1RM courant), séances à moins de 50 % de séries faites, séances de deload (I2-02).
 * - FIX-ABERR (C-005, C-028) : une série aberrante est confirmée par le champ `confirmed`, ou par une séance ULTÉRIEURE COMPLÈTE (≥ 50 %
 *   des séries faites) hors décharge qui l'atteint à 90 % ; une séance partielle ou de décharge ne confirme jamais.
 */

export const epley = (loadKg: number, reps: number): number => loadKg * (1 + reps / 30);

/**
 * Exercice au poids du corps lesté ou assisté (REV-01, `bodyweightFraction`) : charge TOTALE = `baseKg` (poids de corps × fraction) + lest
 * (`sign` 1) ou − assistance (`sign` −1). La charge saisie et affichée reste le lest (ou l'assistance) ; seuls le 1RM estimé et les écarts
 * de charge se calculent sur le total. Null : exercice ordinaire, ou poids de corps inconnu (comportement d'avant).
 */
export interface BodyLoad {
  readonly baseKg: number;
  readonly sign: 1 | -1;
}

/**
 * `BodyLoad` d'un exercice pour ce poids de corps ; null : exercice ordinaire, ou poids de corps inconnu (REV-01 : la charge saisie seule).
 */
export function bodyLoadOf(exercise: { readonly bodyweightFraction?: number | null; readonly assisted?: boolean }, bodyweightKg: number | null): BodyLoad | null {
  const fraction = exercise.bodyweightFraction ?? null;
  if (fraction === null || !(fraction > 0) || bodyweightKg === null || !(bodyweightKg > 0)) return null;
  return { baseKg: bodyweightKg * fraction, sign: exercise.assisted === true ? -1 : 1 };
}

/** Charge totale d'une série ; la charge saisie elle-même sans `body`. */
export const totalLoad = (loadKg: number, body: BodyLoad | null | undefined): number => (body == null ? loadKg : body.baseKg + body.sign * loadKg);

/**
 * Série de travail validée, reps entières ≥ 1 et charge finie > 0. Avec un poids de corps connu, un lest nul ou absent compte (traction au
 * poids du corps) tant que la charge totale est positive.
 */
export function isEligibleSet(set: HistorySet, body: BodyLoad | null = null): boolean {
  if (!(set.done && set.setKind === 'work' && set.reps !== null && Number.isInteger(set.reps) && set.reps >= 1)) return false;
  // MYO-0340 (D-1218) : une mini-série de myo-reps ou de rest-pause n'entre jamais dans le 1RM (`isMiniSet`, setTechnique.ts) ; l'activation, oui.
  if ((set.techniqueParentId ?? null) !== null) return false;
  if (body !== null) {
    const entered = set.loadKg ?? 0;
    return Number.isFinite(entered) && entered >= 0 && totalLoad(entered, body) > 0;
  }
  return set.loadKg !== null && Number.isFinite(set.loadKg) && set.loadKg > 0;
}

/** Poids d'une série : `lowQualityWeight` au-delà de `maxRepsForEstimate` reps ou sous `lowLoadRatio` du 1RM courant, sinon 1. */
export function setWeight(set: { readonly loadKg: number; readonly reps: number }, current1rmKg: number | null, config: ProgressionConfig, body: BodyLoad | null = null): number {
  const tooManyReps = set.reps > config.maxRepsForEstimate;
  const tooLight = current1rmKg !== null && totalLoad(set.loadKg, body) < config.lowLoadRatio * current1rmKg;
  return tooManyReps || tooLight ? config.lowQualityWeight : 1;
}

/** Moyenne pondérée par récence (séances de la plus récente à la plus ancienne) ; null sans séance. */
export function current1rmFromSessions(sessions: readonly { readonly e1rmKg: number; readonly quality: number }[], config: ProgressionConfig): number | null {
  let sum = 0;
  let weights = 0;
  config.recencyWeights.forEach((recency, i) => {
    const s = sessions[i];
    if (s === undefined) return;
    sum += recency * s.quality * s.e1rmKg;
    weights += recency * s.quality;
  });
  return weights > 0 ? sum / weights : null;
}

/** Séance valide, résumée par sa meilleure série. */
export interface SessionEstimate {
  readonly workoutId: string;
  readonly endedAt: ExerciseSession['endedAt'];
  readonly difficulty: Difficulty | null;
  readonly e1rmKg: number;
  readonly quality: number;
  readonly validSets: number;
  /** Séries retenues (éligibles, non aberrantes), par position. */
  readonly sets: readonly (HistorySet & { readonly loadKg: number; readonly reps: number })[];
  /** I4-08 : choix de fatigue retenu pour cette séance (`ExerciseSession.fatigueChoice`) ; absent : non. */
  readonly fatigueChoice?: boolean;
  /** MAX-0340 (D-1250) : séance effort maximal (`ExerciseSession.maxEffort`) : dans le 1RM, jamais référence ni comparaison ; absent : non. */
  readonly maxEffort?: boolean;
  /** Q-165 C (D-1343) : estimation = AMRAP recalé (`boundedAmrap`), avec le sens de la borne ; absent : non. */
  readonly recalibrated?: { readonly bounded: AmrapRecalibration['bounded'] };
}

/** Recalage d'un AMRAP (D-1248, Q-165 C, D-1343). */
export interface AmrapRecalibration {
  readonly e1rmKg: number;
  /** Borné par le plafond de ± `maxGainPerSession` (dit à l'écran) : 'up' au-delà du plafond, 'down' en deçà du plancher, sans tolérance. */
  readonly bounded: 'up' | 'down' | null;
}

/**
 * Seule borne du recalage (D-1248, Q-165 C, D-1343) : Epley de l'AMRAP (`totalKg` : charge totale, poids de corps compris) borné à
 * ± `maxGainPerSession` du 1RM d'avant, arrondi au centième. Null : aucun recalage (raté, non validé, sans charge, 1RM d'avant inconnu).
 */
export function boundedAmrap(
  amrap: { readonly totalKg: number | null; readonly reps: number | null; readonly done: boolean },
  current1rmKg: number | null,
  config: ProgressionConfig,
): AmrapRecalibration | null {
  const { totalKg, reps } = amrap;
  if (!amrap.done || totalKg === null || !Number.isFinite(totalKg) || totalKg <= 0 || reps === null || !Number.isInteger(reps) || reps < 1) return null;
  if (current1rmKg === null || !Number.isFinite(current1rmKg) || current1rmKg <= 0) return null;
  const raw = epley(totalKg, reps);
  const hi = current1rmKg * (1 + config.maxGainPerSession);
  const lo = current1rmKg * (1 - config.maxGainPerSession);
  const round = (kg: number): number => Math.round(kg * 100) / 100;
  if (raw > hi) return { e1rmKg: round(hi), bounded: 'up' };
  if (raw < lo) return { e1rmKg: round(lo), bounded: 'down' };
  return { e1rmKg: round(raw), bounded: null };
}

export interface HistoryAnalysis {
  /** Séances valides, de la plus récente à la plus ancienne. */
  readonly estimates: readonly SessionEstimate[];
  /** Séance la plus récente ayant au moins une série de travail : ignorée (moins de 50 % faites) ou séries aberrantes écartées. */
  readonly latest: { readonly workoutId: string; readonly partial: boolean; readonly outliers: number } | null;
  /**
   * FIX-ABERR (C-005) : séries aberrantes non confirmées de toutes les séances (partielles et décharges comprises), par séance et position,
   * ordre chronologique. Gardées dans l'historique brut, jamais un record ni une référence.
   */
  readonly unconfirmed: readonly OutlierRef[];
}

/** Série repérée par sa séance et sa position. */
export interface OutlierRef {
  readonly workoutId: string;
  readonly position: number;
}

export interface AnalyzeOptions {
  /**
   * Repérage des aberrantes (défaut : oui). Non pour un exercice assisté au poids de corps inconnu : la charge saisie est une assistance,
   * dont une valeur « haute » rend l'exercice plus facile (FIX-ABERR, choix prudent).
   */
  readonly outliers?: boolean;
}

/** Facteur sous lequel une séance ultérieure « répète » une série aberrante (e1RM ≥ 90 % du sien) et la confirme. */
const REPEAT_CONFIRMS_FROM = 0.9;

/** Ordre chronologique stable : fin de séance, puis identifiant. */
/**
 * C-025 : ordre de deux instants ISO comparés comme instants (`2026-11-07T19:00:00+01:00` avant `2026-11-07T18:30:00Z`) ; un instant
 * illisible vient toujours après les lisibles (ordre total, relecture A) ; deux illisibles gardent l'ordre des chaînes. Négatif : `a` avant `b`.
 */
export function compareInstants(a: string, b: string): number {
  const pa = Date.parse(a);
  const pb = Date.parse(b);
  const oka = Number.isFinite(pa);
  const okb = Number.isFinite(pb);
  if (oka && okb) return pa - pb;
  if (oka !== okb) return oka ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

const chronological = (a: ExerciseSession, b: ExerciseSession): number => compareInstants(a.endedAt, b.endedAt) || (a.workoutId < b.workoutId ? -1 : a.workoutId > b.workoutId ? 1 : 0);

const fatigueMark = (session: ExerciseSession): { readonly fatigueChoice?: true } => (session.fatigueChoice === true ? { fatigueChoice: true } : {});

type EligibleSet = HistorySet & { loadKg: number; reps: number };

type SessionSets = { readonly sets: readonly HistorySet[] };
/** Séries de travail prévues (faites ou non), mini-séries exclues. */
const workOf = (session: SessionSets): readonly HistorySet[] => session.sets.filter((s) => s.setKind === 'work' && (s.techniqueParentId ?? null) === null);
/** Séance partielle (§ 11.2) : moins de `minCompletedFraction` des séries prévues sont éligibles. Seule définition de « la moitié ». */
const isPartialSession = (session: SessionSets, config: ProgressionConfig, body: BodyLoad | null): boolean =>
  workOf(session).filter((s) => isEligibleSet(s, body)).length < config.minCompletedFraction * workOf(session).length;
/**
 * D-1445 (précise D-1434) : séance qui remplace le recalage d'une séance effort maximal : ni sautée, ni partielle (même règle que la progression).
 * Une décharge à moitié faite le remplace aussi.
 */
export const replacesRecalibration = (session: SessionSets & { readonly maxEffort?: boolean; readonly maxEffortUnknown?: boolean }, config: ProgressionConfig, body: BodyLoad | null = null): boolean =>
  session.maxEffort !== true && session.maxEffortUnknown !== true && workOf(session).length > 0 && !isPartialSession(session, config, body);

export function analyzeHistory(history: readonly ExerciseSession[], config: ProgressionConfig, body: BodyLoad | null = null, options: AnalyzeOptions = {}): HistoryAnalysis {
  const e1rm = (s: { readonly loadKg: number; readonly reps: number }): number => epley(totalLoad(s.loadKg, body), s.reps);
  const eligibleSet = (s: HistorySet): boolean => isEligibleSet(s, body);
  const detect = options.outliers !== false;
  const valid: SessionEstimate[] = [];
  const unconfirmed: OutlierRef[] = [];
  let latest: HistoryAnalysis['latest'] = null;
  // Test au contenu inconnu (`maxEffortUnknown`, D-1250) : rien ne change, comme si l'exercice n'avait pas été fait ce jour-là.
  const ordered = history.filter((s) => s.maxEffortUnknown !== true).sort(chronological);
  // Lest nul ou absent d'une série éligible (poids de corps connu) : lu comme 0.
  const eligibleOf = (session: ExerciseSession): EligibleSet[] => workOf(session).filter(eligibleSet).map((s) => ({ ...s, loadKg: s.loadKg ?? 0 })) as EligibleSet[];
  const isPartial = (session: ExerciseSession): boolean => isPartialSession(session, config, body);
  // D-1248 : premier travail (AMRAP) d'une séance effort maximal raté ou non validé : rien ne change, les séries ajoutées après lui comprises (ni
  // estimation, ni confirmation d'une aberrante) ; elles restent dans l'historique brut.
  const amrapOf = (session: ExerciseSession): HistorySet | undefined => [...workOf(session)].sort((a, b) => a.position - b.position)[0];
  const failedTest = (session: ExerciseSession): boolean => {
    const amrap = session.maxEffort === true ? amrapOf(session) : undefined;
    return amrap !== undefined && !eligibleSet(amrap);
  };
  // Séance complète hors décharge : seule capable de confirmer une aberrante antérieure (C-028). Meilleur e1RM éligible, 0 sinon.
  const confirmingBest = ordered.map((session) => {
    if (session.deload === true || workOf(session).length === 0 || isPartial(session) || failedTest(session)) return 0;
    const values = eligibleOf(session).map(e1rm);
    return values.length > 0 ? Math.max(...values) : 0;
  });
  const repeatedLater = (index: number, value: number): boolean => confirmingBest.slice(index + 1).some((b) => b >= REPEAT_CONFIRMS_FROM * value);
  // Q-165 C (D-1343) : un seul 1RM partout, en une passe chronologique. Tant que la dernière estimation est un AMRAP recalé et qu'aucune séance
  // ordinaire ne l'a suivie (règle de `maxEffortAnchorValid`), le 1RM courant est ce recalage ; sinon la moyenne pondérée des estimations.
  let ordinarySinceTop = true;
  const currentNow = (): number | null => (valid[0]?.recalibrated !== undefined && !ordinarySinceTop ? valid[0].e1rmKg : current1rmFromSessions(valid, config));
  // AMRAP recalé : première série de travail validée (≥ 1 répétition, charge totale > 0), Epley borné à ± `maxGainPerSession` du 1RM d'avant ;
  // null sans 1RM d'avant (rien à borner). Borne de la configuration par défaut, jamais la « Hausse maximale par séance » réglée pour l'exercice
  // (surcharge de `prescribe`) : un seul 1RM sur tous les écrans (D-1248, D-1343).
  const recalibratedAmrap = (amrap: HistorySet | undefined, current: number | null): AmrapRecalibration | null =>
    amrap === undefined ? null : boundedAmrap({ totalKg: totalLoad(amrap.loadKg ?? 0, body), reps: amrap.reps, done: amrap.done }, current, DEFAULT_PROGRESSION_CONFIG);
  for (const [index, session] of ordered.entries()) {
    const current = currentNow();
    if (replacesRecalibration(session, config, body)) ordinarySinceTop = true;
    const work = workOf(session);
    if (work.length === 0) continue;
    const eligible = eligibleOf(session);
    // Q-165 C (D-1343) : l'AMRAP d'une séance effort maximal n'est jamais une aberrante, il est borné à ± `maxGainPerSession` (maxEffort.ts).
    const outlier = (s: EligibleSet): boolean => detect && session.maxEffort !== true && s.confirmed !== true && current !== null && e1rm(s) > config.outlierRatio * current && !repeatedLater(index, e1rm(s));
    for (const s of eligible) if (outlier(s)) unconfirmed.push({ workoutId: session.workoutId, position: s.position });
    // Deload (I2-02, § 11.3) : visible dans l'historique brut, exclu des statistiques.
    if (session.deload === true) continue;
    if (isPartial(session)) {
      latest = { workoutId: session.workoutId, partial: true, outliers: 0 };
      continue;
    }
    const kept = eligible.filter((s) => !outlier(s));
    latest = { workoutId: session.workoutId, partial: false, outliers: eligible.length - kept.length };
    if (kept.length === 0 || failedTest(session)) continue;
    const sets = [...kept].sort((a, b) => a.position - b.position);
    if (session.maxEffort === true) {
      const amrap = amrapOf(session);
      const recalibrated = recalibratedAmrap(amrap, current);
      if (recalibrated !== null && amrap !== undefined) {
        valid.unshift({
          workoutId: session.workoutId,
          endedAt: session.endedAt,
          difficulty: session.difficulty,
          e1rmKg: recalibrated.e1rmKg,
          quality: setWeight({ loadKg: amrap.loadKg ?? 0, reps: amrap.reps ?? 0 }, current, config, body),
          validSets: sets.length,
          sets,
          ...fatigueMark(session),
          maxEffort: true,
          recalibrated: { bounded: recalibrated.bounded },
        });
        ordinarySinceTop = false;
        continue;
      }
    }
    // Meilleure série : e1RM maximal, la première par position à égalité.
    const best = sets.reduce((top, s) => (e1rm(s) > e1rm(top) ? s : top));
    valid.unshift({
      workoutId: session.workoutId,
      endedAt: session.endedAt,
      difficulty: session.difficulty,
      e1rmKg: e1rm(best),
      quality: setWeight(best, current, config, body),
      validSets: sets.length,
      sets,
      ...fatigueMark(session),
      ...(session.maxEffort === true ? { maxEffort: true } : {}),
    });
  }
  return { estimates: valid, latest, unconfirmed };
}

/** Prédicat « série aberrante non confirmée » tiré d'une analyse. */
export function isUnconfirmedOutlier(analysis: HistoryAnalysis): (workoutId: string, position: number) => boolean {
  const keys = new Set(analysis.unconfirmed.map((r) => `${r.workoutId}\u0000${String(r.position)}`));
  return (workoutId, position) => keys.has(`${workoutId}\u0000${String(position)}`);
}
