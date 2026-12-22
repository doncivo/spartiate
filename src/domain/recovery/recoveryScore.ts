import { buildBaseline, dayShifted, meanOf, type Baseline } from './baseline';
import { RECOVERY_CONFIG } from './config';
import type { AbstainReason, NightRecord, TargetZone } from './types';

export interface RecoveryScoreInput {
  readonly today: string;
  readonly nights: readonly NightRecord[];
  /** Durée dormie / besoin de la nuit ; null (ou ≤ 0) si la durée de sommeil est inconnue : pas de score (§ 16.1, niveau C), jamais un facteur neutre inventé. */
  readonly sleepRatio: number | null;
}

export interface RecoveryScoreResult {
  readonly score: number | null;
  readonly reason: AbstainReason | null;
  readonly raw: number | null;
  /** z de la HRV du score : moyenne sur 7 jours du logarithme de la HRV contre la baseline du logarithme (D-1334). */
  readonly zHrv: number | null;
  /**
   * z de la HRV de la SEULE nuit du jour contre la baseline linéaire (règle d'avant D-1334), gardé pour les valeurs inhabituelles (§ 16.7, nuit
   * par nuit) ; null sans score ou sans σ linéaire.
   */
  readonly zHrvNight: number | null;
  readonly zRhr: number | null;
  readonly sleepFactor: number;
  /** Nuits valides de baseline (la plus courte des deux mesures). */
  readonly baselineNights: number;
  readonly excludedOutliers: number;
  /** D-1357, D-1367 : nuits trop hautes écartées de la moyenne sur 7 jours de ce score (0 sans score). */
  readonly excludedWindowNights: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** Logarithme naturel d'une HRV ; une valeur nulle, négative ou illisible n'a pas de logarithme (jamais devinée). */
const logHrv = (v: number): number | null => (Number.isFinite(v) && v > 0 ? Math.log(v) : null);

/**
 * Base du logarithme de la HRV (D-1361, D-1365, Q-213 B) : les nuits valides AVANT la fenêtre de 7 jours (14 au plus, dans les 30 jours de D-479) dès
 * qu'il y en a `minNights` ; en dessous, les nuits jusqu'à la veille, donc un score dès 7 nuits. `validNights` compte toujours les nuits jusqu'à la
 * veille : le compteur « J+x/14 » et la qualité ne reculent pas quand la base change.
 */
function hrvBaseline(nights: readonly NightRecord[], today: string, windowFrom: string): Baseline {
  const toEve = buildBaseline(nights, today, 'hrvMs', logHrv);
  const beforeWindow = buildBaseline(nights, today, 'hrvMs', logHrv, windowFrom);
  return beforeWindow.validNights >= RECOVERY_CONFIG.minNights ? { validNights: toEve.validNights, stats: beforeWindow.stats } : toEve;
}

/**
 * Recovery 0–100 (§ 16.3), ou null avec une raison : mesure ou durée de sommeil absente, < `minNights` nuits, σ = 0.
 * D-1334 (Q-156 B) : la HRV entre par la moyenne sur `hrvRollingDays` jours de son logarithme (nuit du jour comprise, nuits valides seulement,
 * moyenne des nuits disponibles s'il en manque), comparée à la baseline du logarithme ; la FC de repos reste la nuit du jour, contre ses 14 nuits
 * valides jusqu'à la veille. D-1357 : une nuit à plus de `outlierSigma` σ au-dessus de la base est écartée de la moyenne. D-1361 : base de la HRV
 * sur les nuits valides avant la fenêtre de 7 jours (`hrvBaseline`).
 */
export function recoveryScore(input: RecoveryScoreInput): RecoveryScoreResult {
  const cfg = RECOVERY_CONFIG;
  const windowFrom = dayShifted(input.today, -(cfg.hrvRollingDays - 1));
  const hrv = hrvBaseline(input.nights, input.today, windowFrom);
  const hrvLinear = buildBaseline(input.nights, input.today, 'hrvMs');
  const rhr = buildBaseline(input.nights, input.today, 'restingHr');
  const sleepFactor = input.sleepRatio === null ? cfg.sleepFactorMax : clamp(input.sleepRatio, cfg.sleepFactorMin, cfg.sleepFactorMax);
  const common = {
    sleepFactor,
    baselineNights: Math.min(hrv.validNights, rhr.validNights),
    excludedOutliers: hrv.stats.excluded + rhr.stats.excluded,
  };
  const abstain = (reason: AbstainReason): RecoveryScoreResult => ({ score: null, reason, raw: null, zHrv: null, zHrvNight: null, zRhr: null, excludedWindowNights: 0, ...common });

  const tonight = input.nights.find((n) => n.day === input.today);
  const tonightLog = tonight === undefined || tonight.hrvMs === null ? null : logHrv(tonight.hrvMs);
  if (tonight === undefined || tonight.hrvMs === null || tonightLog === null) return abstain('measure_missing_hrv');
  if (tonight.restingHr === null) return abstain('measure_missing_rhr');
  if (input.sleepRatio === null || !(input.sleepRatio > 0)) return abstain('measure_missing_sleep');
  // C-059 : la nuit du jour est soumise au même seuil que celles de la baseline (180 min) ; en dessous, le sommeil est inutilisable pour le score.
  if (tonight.asleepMinutes !== null && tonight.asleepMinutes < cfg.validNightMinAsleepMinutes) return abstain('measure_missing_sleep');
  // FIX-RECUP (C-049, D-346) : le minimum de `minNights` porte sur les nuits VALIDES ; une aberrante écartée ne remet pas la baseline en apprentissage.
  if (hrv.validNights < cfg.minNights || rhr.validNights < cfg.minNights) return abstain('baseline_incomplete');
  const { mean: muH, sd: sdH } = hrv.stats;
  const { mean: muR, sd: sdR } = rhr.stats;
  if (muH === null || muR === null || sdH === null || sdR === null || sdH === 0 || sdR === 0) return abstain('zero_variance');

  // D-1334 : nuit du jour (déjà jugée valide ci-dessus) et nuits valides des 6 jours d'avant.
  const windowLogs = [tonightLog];
  for (const n of input.nights) {
    if (n.day < windowFrom || n.day >= input.today || n.hrvMs === null || n.asleepMinutes === null || n.asleepMinutes < cfg.validNightMinAsleepMinutes) continue;
    const v = logHrv(n.hrvMs);
    if (v !== null) windowLogs.push(v);
  }
  // D-1357 (Q-178 B) : une nuit trop haute (nuit du jour comprise) est écartée, une nuit basse reste comptée (fatigue jamais masquée). Si rien ne
  // reste (nuit du jour trop haute et seule de la fenêtre, ou semaine entière trop haute), aucune décision : tout est compté, comme avant (D-1366 : pas de score, avec une
  // migration, dans une version suivante).
  const notHigh = windowLogs.filter((v) => v - muH <= cfg.outlierSigma * sdH);
  const kept = notHigh.length > 0 ? notHigh : windowLogs;
  const zHrv = (meanOf(kept) - muH) / sdH;
  const { mean: muLin, sd: sdLin } = hrvLinear.stats;
  const zHrvNight = muLin === null || sdLin === null || sdLin === 0 ? null : (tonight.hrvMs - muLin) / sdLin;
  const zRhr = (muR - tonight.restingHr) / sdR;
  const raw = clamp(cfg.hrvWeight * zHrv + cfg.rhrWeight * zRhr, -cfg.zClamp, cfg.zClamp);
  const score = Math.round(clamp((cfg.scoreCenter + cfg.scoreScale * raw) * sleepFactor, 0, 100));
  return { score, reason: null, raw, zHrv, zHrvNight, zRhr, excludedWindowNights: windowLogs.length - kept.length, ...common };
}

/**
 * Seuil des valeurs inhabituelles (§ 16.7 ; FIX-0172, décision d'Ali du 12/11/2026, D-134, révise D-95) : un z ORIENTÉ (positif = favorable)
 * est inhabituel s'il est STRICTEMENT au-delà de `unusualSigma` du côté défavorable, jugé sur la valeur NON arrondie ; −2 exactement ne l'est pas.
 * Partagé par `summarizeRecoveryDay` (qui décide et publie) et `unusualValues` (qui lit la décision).
 */
export function beyondUnusualSigma(z: number): boolean {
  return Number.isFinite(z) && z < -RECOVERY_CONFIG.unusualSigma;
}

/** Zone d'Exertion cible (§ 16.3) ; null si pas de score. */
export function targetZone(score: number | null): TargetZone | null {
  if (score === null) return null;
  const z = RECOVERY_CONFIG.zones;
  const [from, to] = score >= z.high.from ? z.high.target : score >= z.mid.from ? z.mid.target : z.low.target;
  return { from, to };
}

export type RecoveryZoneTier = 'high' | 'mid' | 'low';

/** PROGRES-c : palier de Recovery qui fixe la zone cible d'Exertion (§ 16.3 : ≥ 66 / 34–65 / ≤ 33), pour en dire le sens ; `null` sans score. */
export function recoveryZoneTier(score: number | null): RecoveryZoneTier | null {
  if (score === null || !Number.isFinite(score)) return null;
  const z = RECOVERY_CONFIG.zones;
  return score >= z.high.from ? 'high' : score >= z.mid.from ? 'mid' : 'low';
}
