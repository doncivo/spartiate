import { describe, expect, it } from 'vitest';
import { baselineStats } from './baseline';
import { RECOVERY_CONFIG } from './config';
import { recoveryContributors, summarizeRecoveryDay } from './daySummary';
import { muscleRecovery } from './muscleRecovery';
import { recoveryScore, type RecoveryScoreResult } from './recoveryScore';
import type { NightRecord, RecoverySet, RecoveryWorkout } from './types';

/**
 * RECUP-1812 : règles de récupération alignées sur les sources (décisions d'Ali du 18/12/2026, D-1334 à D-1337). Fixtures synthétiques.
 */
const TZ = 'Europe/Paris';
const TODAY = '2026-11-08';
const NOW = '2026-11-08T08:00:00.000Z';

function dayOf(i: number): string {
  return new Date(Date.UTC(2026, 9, 10 + i)).toISOString().slice(0, 10);
}

function night(i: number, over: Partial<NightRecord> = {}): NightRecord {
  return { day: dayOf(i), hrvMs: i % 2 === 0 ? 48 : 52, restingHr: i % 2 === 0 ? 54 : 56, asleepMinutes: 450, bedtimeMinutes: 1380, wakeMinutes: 390, ...over };
}

/** 29 nuits de base (10 oct. … 7 nov.) puis la nuit du jour (8 nov.). */
function thirty(today: Partial<NightRecord> = {}): NightRecord[] {
  return Array.from({ length: 30 }, (_, i) => night(i, i === 29 ? { hrvMs: 50, restingHr: 55, ...today } : {}));
}

describe('D-1337 (Q-159 B, Watson 2015) : « sommeil court » au niveau B sous 7 h, sans effet sur le score', () => {
  const base = { today: TODAY, now: NOW, timeZone: TZ, workouts: [] as RecoveryWorkout[] };

  it('le seuil vaut 7 h', () => {
    expect(RECOVERY_CONFIG.levelB.shortSleepHours).toBe(7);
  });

  it('niveau B : une nuit de 6 h 30 est signalée courte ; 7 h exactement ne l’est pas', () => {
    const at = (asleepMinutes: number) => summarizeRecoveryDay({ ...base, nights: [night(29, { hrvMs: null, restingHr: 55, asleepMinutes })] }).summary;
    expect(at(390).level).toBe('B');
    expect(at(390).explanationKeys).toContain('sleep_short');
    expect(at(420).explanationKeys).not.toContain('sleep_short');
  });

  it('le message ne change pas le score : la Recovery d’une nuit de 6 h 30 ne dépend que du facteur sommeil (inchangé)', () => {
    const { summary } = summarizeRecoveryDay({ ...base, nights: thirty({ asleepMinutes: 390 }) });
    expect(summary.explanationKeys).toContain('sleep_short');
    // Valeurs à la moyenne → 50 × facteur sommeil (390 / 450), comme avant D-1337.
    expect(summary.recovery).toBe(Math.round(50 * (390 / 450)));
  });
});

describe('D-1336 (Q-158 B, Morán-Navarro 2017) : 48 h par muscle hors échec, allongement porté par « Dur »', () => {
  const now = '2026-11-08T10:00:00.000Z';
  const set = (over: Partial<RecoverySet> = {}): RecoverySet => ({ kg: 100, reps: 10, difficulty: 'ok', isWarmup: false, completed: true, muscles: [{ id: 'quads', weight: 1 }], ...over });
  const sets = (n: number, over: Partial<RecoverySet> = {}): RecoverySet[] => Array.from({ length: n }, () => set(over));
  const hoursOf = (s: RecoverySet[]): number | undefined => muscleRecovery({ workouts: [{ endedAt: '2026-11-07T10:00:00.000Z', sets: s }], now })[0]?.hours;

  it('constantes documentées : 48 h hors échec, + 50 % au plus quand toutes les séries sont « Dur »', () => {
    expect(RECOVERY_CONFIG.muscle.baseHours).toBe(48);
    expect(RECOVERY_CONFIG.muscle.hardExtension).toBe(0.5);
  });

  it('6 séries de jambes en « Juste » : 48 h (et non 96 h), 75 % à 36 h', () => {
    expect(hoursOf(sets(6))).toBe(48);
    const row = muscleRecovery({ workouts: [{ endedAt: '2026-11-06T22:00:00.000Z', sets: sets(6) }], now })[0];
    expect(row?.percent).toBe(75);
  });

  it('même durée pour tous les groupes hors échec (torse, bras, jambes)', () => {
    for (const id of ['chest', 'biceps', 'quads', 'lats']) expect(hoursOf(sets(6, { muscles: [{ id, weight: 1 }] }))).toBe(48);
  });

  it('« Dur » allonge : toutes les séries → 72 h, la moitié → 60 h ; « Facile » n’allonge pas', () => {
    expect(hoursOf(sets(6, { difficulty: 'hard' }))).toBe(72);
    expect(hoursOf([...sets(3, { difficulty: 'hard' }), ...sets(3)])).toBe(60);
    expect(hoursOf(sets(6, { difficulty: 'easy' }))).toBe(48);
  });

  it('le volume ne fait que raccourcir hors échec (24 à 48 h) : 1 série → 24 h, 30 séries → 48 h', () => {
    expect(hoursOf(sets(1))).toBe(24);
    expect(hoursOf(sets(30))).toBe(48);
  });
});

describe('D-1334 (Q-156 B, Plews 2012, Vesterinen 2016) : HRV en moyenne sur 7 jours du logarithme, comparée à la baseline', () => {
  /** Baseline HRV alternée 45 / 55 (μ 50, σ ≈ 5), FC 54 / 56 ; nuit du jour : HRV 39 isolée, FC 55 (à la moyenne). */
  const q156 = (patch: (n: NightRecord, i: number) => NightRecord = (n) => n): NightRecord[] =>
    Array.from({ length: 30 }, (_, i) => patch(night(i, i === 29 ? { hrvMs: 39, restingHr: 55 } : { hrvMs: i % 2 === 0 ? 45 : 55 }), i));
  const lnStats = (values: number[]) => baselineStats(values.map(Math.log));
  const expected = (window: number[], baseline: number[]): number => {
    const b = lnStats(baseline);
    const mean7 = window.map(Math.log).reduce((s, v) => s + v, 0) / window.length;
    const z = (mean7 - (b.mean as number)) / (b.sd as number);
    const raw = Math.min(2, Math.max(-2, 0.7 * z + 0.3 * 0));
    return Math.round(50 + 25 * raw);
  };
  // Nuits 15 à 28 (14 avant le jour) : baseline ; nuits 23 à 29 : fenêtre de 7 jours.
  const BASE = Array.from({ length: 14 }, (_, k) => ((15 + k) % 2 === 0 ? 45 : 55));

  it('une nuit isolée à 39 ms ne fait plus une journée rouge (exemple de Q-156) : 44, zone moyenne', () => {
    const r = recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 });
    expect(r.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], BASE));
    expect(r.score).toBe(44);
    expect(r.score as number).toBeGreaterThanOrEqual(RECOVERY_CONFIG.zones.mid.from);
  });

  it('une baisse durable sur 7 nuits fait baisser le score plus qu’une nuit isolée (la baseline, qui contient 6 de ces nuits, amortit l’écart)', () => {
    const low = recoveryScore({ today: TODAY, nights: q156((n, i) => (i >= 23 ? { ...n, hrvMs: 39 } : n)), sleepRatio: 1 });
    const isolated = recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 });
    expect(low.score).toBe(34);
    expect(low.score as number).toBeLessThan(isolated.score as number);
  });

  it('moins de 7 nuits mesurées dans la fenêtre : moyenne des nuits disponibles (nuits sans HRV ou trop courtes ignorées)', () => {
    const nights = q156((n, i) => (i >= 23 && i <= 25 ? { ...n, hrvMs: null } : i === 26 ? { ...n, asleepMinutes: 100 } : n));
    const r = recoveryScore({ today: TODAY, nights, sleepRatio: 1 });
    // Fenêtre : nuits 27, 28 et 29 ; baseline : 14 nuits valides avant le jour (11 à 22 puis 27, 28).
    const base = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28].map((i) => (i % 2 === 0 ? 45 : 55));
    expect(r.score).toBe(expected([55, 45, 39], base));
  });

  it('nuits hors fenêtre (8 jours avant ou plus) : jamais dans la moyenne sur 7 jours', () => {
    const a = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 22 ? { ...n, hrvMs: 90 } : n)), sleepRatio: 1 });
    // La nuit 22 n'entre que dans la baseline (exclue comme aberrante) : la moyenne sur 7 jours reste celle des nuits 23 à 29.
    expect(a.excludedOutliers).toBe(1);
    expect(a.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], BASE.filter((_, k) => k !== 7)));
  });

  it('aberrante haute dans la fenêtre : écartée de la baseline, mais comptée dans la moyenne sur 7 jours (aucune règle d’exclusion décidée, Q- en attente)', () => {
    const withArtefact = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 27 ? { ...n, hrvMs: 200 } : n)), sleepRatio: 1 });
    expect(withArtefact.excludedOutliers).toBe(1);
    expect(withArtefact.score).toBe(expected([55, 45, 55, 45, 200, 45, 39], BASE.filter((_, k) => k !== 12)));
  });

  it('une nuit basse dans la fenêtre n’est jamais écartée (la fatigue n’est pas masquée)', () => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 27 ? { ...n, hrvMs: 15 } : n)), sleepRatio: 1 });
    const ln = baselineStats(BASE.map((v, k) => (k === 12 ? 15 : v)).map(Math.log));
    const mean7 = [55, 45, 55, 45, 15, 45, 39].map(Math.log).reduce((s, v) => s + v, 0) / 7;
    expect(r.zHrv).toBeCloseTo((mean7 - (ln.mean as number)) / (ln.sd as number), 10);
  });

  // Revue de #378 : une HRV nulle ou négative n'a pas de logarithme ; elle n'est jamais devinée.
  const hrvOf = (i: number): number => (i % 2 === 0 ? 45 : 55);
  it.each([0, -5])('HRV %i la nuit du jour : pas de score, « measure_missing_hrv »', (hrv) => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 29 ? { ...n, hrvMs: hrv } : n)), sleepRatio: 1 });
    expect(r).toMatchObject({ score: null, reason: 'measure_missing_hrv', zHrv: null, zHrvNight: null });
  });

  it.each([0, -5])('HRV %i une nuit de la fenêtre (nuit 25) : ignorée de la moyenne sur 7 jours et de la baseline du logarithme', (hrv) => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 25 ? { ...n, hrvMs: hrv } : n)), sleepRatio: 1 });
    const base = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28].map(hrvOf);
    expect(r.baselineNights).toBe(14);
    expect(r.score).toBe(expected([55, 45, 45, 55, 45, 39], base));
  });

  it.each([0, -5])('HRV %i une nuit de la baseline seule (nuit 20) : ignorée de la baseline du logarithme, la nuit 14 la remplace', (hrv) => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 20 ? { ...n, hrvMs: hrv } : n)), sleepRatio: 1 });
    const base = [14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 28].map(hrvOf);
    expect(r.baselineNights).toBe(14);
    expect(r.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], base));
  });

  it('le contributeur HRV et les valeurs inhabituelles restent jugés nuit par nuit (§ 16.7, inchangé)', () => {
    const r = recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 });
    const linear = baselineStats(BASE);
    expect(r.zHrvNight).toBeCloseTo((39 - (linear.mean as number)) / (linear.sd as number), 10);
    const { summary } = summarizeRecoveryDay({ today: TODAY, now: NOW, timeZone: TZ, workouts: [], nights: q156() });
    const hrv = summary.contributors.find((c) => c.key === 'hrv');
    expect(hrv?.unusual).toBe(true);
    expect(hrv?.value).toBe(Math.round((r.zHrvNight as number) * 100) / 100);
  });

});

describe('revue de #378 : contributeur HRV sans z de la nuit (σ linéaire nul ou indéfini)', () => {
  const score = (patch: Partial<RecoveryScoreResult> = {}): RecoveryScoreResult => ({
    score: 60, reason: null, raw: 0.4, zHrv: 0.5, zHrvNight: 1.2, zRhr: 0.3, sleepFactor: 1, baselineNights: 14, excludedOutliers: 0, ...patch,
  });

  it('z de la nuit présent : le contributeur HRV le porte (jamais le z à 7 jours)', () => {
    expect(recoveryContributors(score()).find((c) => c.key === 'hrv')).toMatchObject({ value: 1.2, unusual: false });
  });

  it('z de la nuit nul : pas de contributeur HRV (jamais une bascule muette sur le z à 7 jours) ; FC de repos et sommeil restent', () => {
    const contributors = recoveryContributors(score({ zHrvNight: null, zHrv: -3 }));
    expect(contributors.map((c) => c.key)).toEqual(['resting_hr', 'sleep']);
  });

  it('sans score : aucun contributeur', () => {
    expect(recoveryContributors(score({ score: null, reason: 'baseline_incomplete' }))).toEqual([]);
  });
});
