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
  // D-1361 : nuits 9 à 22 (les 14 avant la fenêtre) : baseline ; nuits 23 à 29 : fenêtre de 7 jours.
  const BASE = Array.from({ length: 14 }, (_, k) => ((9 + k) % 2 === 0 ? 45 : 55));

  it('une nuit isolée à 39 ms ne fait plus une journée rouge (exemple de Q-156) : 44, zone moyenne', () => {
    const r = recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 });
    expect(r.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], BASE));
    expect(r.score).toBe(44);
    expect(r.score as number).toBeGreaterThanOrEqual(RECOVERY_CONFIG.zones.mid.from);
  });

  it('D-1361 (Q-182 B) : base 50 ms (σ 5) puis 7 nuits à 39 ms → score 9, zone basse (la base ne contient aucune nuit de la fenêtre)', () => {
    const low = recoveryScore({ today: TODAY, nights: q156((n, i) => (i >= 23 ? { ...n, hrvMs: 39 } : n)), sleepRatio: 1 });
    expect(low.score).toBe(expected([39, 39, 39, 39, 39, 39, 39], BASE));
    expect(low.score).toBe(9);
    expect(low.score as number).toBeLessThan(RECOVERY_CONFIG.zones.mid.from);
    expect(low.baselineNights).toBe(14);
  });

  it('D-1361 : la FC de repos garde sa base jusqu’à la veille (14 dernières nuits), inchangée', () => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i >= 23 && i < 29 ? { ...n, restingHr: i % 2 === 0 ? 58 : 60 } : n)), sleepRatio: 1 });
    // Nuits 15 à 22 (56 / 54), puis 23 à 28 (60 / 58).
    const rhr = baselineStats([56, 54, 56, 54, 56, 54, 56, 54, 60, 58, 60, 58, 60, 58]);
    expect(r.zRhr).toBeCloseTo(((rhr.mean as number) - 55) / (rhr.sd as number), 10);
  });

  it('D-1361 : la base reste dans les 30 jours calendaires avant le jour (D-479) : une nuit plus vieille n’y entre jamais', () => {
    // 14 nuits avant la fenêtre, dont une vieille de 31 jours : la base n'en garde que 13.
    const nights = q156().slice(10);
    const old: NightRecord = { ...night(0), day: '2026-10-08', hrvMs: 45 };
    expect(recoveryScore({ today: TODAY, nights: [old, ...nights], sleepRatio: 1 })).toEqual(recoveryScore({ today: TODAY, nights, sleepRatio: 1 }));
  });

  it('moins de 7 nuits mesurées dans la fenêtre : moyenne des nuits disponibles (nuits sans HRV ou trop courtes ignorées)', () => {
    const nights = q156((n, i) => (i >= 23 && i <= 25 ? { ...n, hrvMs: null } : i === 26 ? { ...n, asleepMinutes: 100 } : n));
    const r = recoveryScore({ today: TODAY, nights, sleepRatio: 1 });
    // Fenêtre : nuits 27, 28 et 29 ; baseline : les 14 nuits avant la fenêtre.
    expect(r.score).toBe(expected([55, 45, 39], BASE));
  });

  it('nuits hors fenêtre (8 jours avant ou plus) : jamais dans la moyenne sur 7 jours', () => {
    const a = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 22 ? { ...n, hrvMs: 90 } : n)), sleepRatio: 1 });
    // La nuit 22 n'entre que dans la baseline (exclue comme aberrante) : la moyenne sur 7 jours reste celle des nuits 23 à 29.
    expect(a.excludedOutliers).toBe(1);
    expect(a.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], BASE.filter((_, k) => k !== 13)));
  });

  // D-1357 (Q-178 B) : test qui figeait « toutes les nuits comptent » réécrit.
  it('D-1357 : une nuit passée à plus de 2,5 σ au-dessus de la base est écartée de la moyenne sur 7 jours', () => {
    const withArtefact = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 27 ? { ...n, hrvMs: 200 } : n)), sleepRatio: 1 });
    expect(withArtefact.score).toBe(expected([55, 45, 55, 45, 45, 39], BASE));
    expect(withArtefact.score as number).toBeLessThanOrEqual(recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 }).score as number);
  });

  it('D-1357 : la nuit du jour aussi est écartée si elle dépasse 2,5 σ : la moyenne est celle des 6 autres', () => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 29 ? { ...n, hrvMs: 200 } : n)), sleepRatio: 1 });
    expect(r.score).toBe(expected([55, 45, 55, 45, 55, 45], BASE));
    // Le détail reste la nuit seule (Q-179 A).
    expect(r.zHrvNight as number).toBeGreaterThan(2.5);
  });

  it('D-1357 : seuil strict à 2,5 σ (échelle du score, logarithme) : juste au-dessous comptée, juste au-dessus écartée', () => {
    const b = lnStats(BASE);
    const at = (sigmas: number): number => Math.exp((b.mean as number) + sigmas * (b.sd as number));
    const z = (v: number) => recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 27 ? { ...n, hrvMs: v } : n)), sleepRatio: 1 }).zHrv as number;
    const zOf = (window: number[]) => (window.map(Math.log).reduce((s, v) => s + v, 0) / window.length - (b.mean as number)) / (b.sd as number);
    expect(z(at(2.49))).toBeCloseTo(zOf([55, 45, 55, 45, at(2.49), 45, 39]), 10);
    expect(z(at(2.51))).toBeCloseTo(zOf([55, 45, 55, 45, 45, 39]), 10);
  });

  it('une nuit basse dans la fenêtre n’est jamais écartée (la fatigue n’est pas masquée)', () => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 27 ? { ...n, hrvMs: 15 } : n)), sleepRatio: 1 });
    const ln = lnStats(BASE);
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
    expect(r.baselineNights).toBe(14);
    expect(r.score).toBe(expected([55, 45, 45, 55, 45, 39], BASE));
  });

  it.each([0, -5])('HRV %i une nuit de la baseline seule (nuit 20) : ignorée de la baseline du logarithme, la nuit 8 la remplace', (hrv) => {
    const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 20 ? { ...n, hrvMs: hrv } : n)), sleepRatio: 1 });
    const base = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22].map(hrvOf);
    expect(r.baselineNights).toBe(14);
    expect(r.score).toBe(expected([55, 45, 55, 45, 55, 45, 39], base));
  });

  it('le contributeur HRV et les valeurs inhabituelles restent jugés nuit par nuit (§ 16.7, inchangé)', () => {
    const r = recoveryScore({ today: TODAY, nights: q156(), sleepRatio: 1 });
    // Base linéaire de la nuit seule : 14 nuits jusqu'à la veille (inchangée, Q-179 A).
    const linear = baselineStats(Array.from({ length: 14 }, (_, k) => ((15 + k) % 2 === 0 ? 45 : 55)));
    expect(r.zHrvNight).toBeCloseTo((39 - (linear.mean as number)) / (linear.sd as number), 10);
    const { summary } = summarizeRecoveryDay({ today: TODAY, now: NOW, timeZone: TZ, workouts: [], nights: q156() });
    const hrv = summary.contributors.find((c) => c.key === 'hrv');
    expect(hrv?.unusual).toBe(true);
    expect(hrv?.value).toBe(Math.round((r.zHrvNight as number) * 100) / 100);
  });

  /** D-1365 (Q-213 B) : base avant la fenêtre dès 7 nuits (14 au plus) ; en dessous, base jusqu'à la veille. */
  describe('D-1365 : moins de 14 nuits avant la fenêtre', () => {
    it('8 nuits en tout : le score arrive toujours dès 7 nuits, base jusqu’à la veille', () => {
      const r = recoveryScore({ today: TODAY, nights: q156().slice(-8), sleepRatio: 1 });
      expect(r.baselineNights).toBe(7);
      const b = lnStats([45, 55, 45, 55, 45, 55, 45]);
      const mean7 = [55, 45, 55, 45, 55, 45, 39].map(Math.log).reduce((sum, v) => sum + v, 0) / 7;
      expect(r.score).not.toBeNull();
      expect(r.zHrv).toBeCloseTo((mean7 - (b.mean as number)) / (b.sd as number), 10);
    });

    // Test qui figeait « base jusqu'à la veille sous 14 nuits » réécrit (D-1365).
    it('13 nuits autour de 50 ms puis 7 à 39 ms : score vers 10, base sur ces 13 nuits', () => {
      const lowWeek = q156((n, i) => (i >= 23 ? { ...n, hrvMs: 39 } : n));
      const r = recoveryScore({ today: TODAY, nights: lowWeek.slice(-20), sleepRatio: 1 });
      expect(r.score).toBe(expected([39, 39, 39, 39, 39, 39, 39], BASE.slice(1)));
      expect(Math.abs((r.score as number) - 10)).toBeLessThanOrEqual(2);
      expect(r.baselineNights).toBe(14);
    });

    it('seuil : 7 nuits avant la fenêtre → base sur elles seules ; 6 → base jusqu’à la veille', () => {
      const lowWeek = q156((n, i) => (i >= 23 ? { ...n, hrvMs: 39 } : n));
      const z = (count: number) => recoveryScore({ today: TODAY, nights: lowWeek.slice(-count), sleepRatio: 1 });
      const zOf = (base: number[]) => (Math.log(39) - (lnStats(base).mean as number)) / (lnStats(base).sd as number);
      expect(z(14).zHrv).toBeCloseTo(zOf(BASE.slice(-7)), 10);
      expect(z(14).baselineNights).toBe(13);
      expect(z(13).zHrv).toBeCloseTo(zOf([...BASE.slice(-6), 39, 39, 39, 39, 39, 39]), 10);
      expect(z(13).baselineNights).toBe(12);
    });

    it('le compteur de nuits ne recule jamais quand les nuits s’ajoutent', () => {
      const counts = Array.from({ length: 29 }, (_, k) => recoveryScore({ today: TODAY, nights: q156().slice(-(k + 2)), sleepRatio: 1 }).baselineNights);
      expect(counts).toEqual(Array.from({ length: 29 }, (_, k) => Math.min(14, k + 1)));
    });

    it('nuit du jour aberrante et seule nuit valide de la fenêtre : comptée comme avant (D-1366, migration dans une version suivante)', () => {
      const r = recoveryScore({ today: TODAY, nights: q156((n, i) => (i === 29 ? { ...n, hrvMs: 200 } : i >= 23 ? { ...n, hrvMs: null } : n)), sleepRatio: 1 });
      expect(r.reason).toBeNull();
      expect(r.zHrv as number).toBeGreaterThan(2.5);
      expect(r.excludedWindowNights).toBe(0);
    });
  });
});

describe('D-1367 (Q-215 B) : une nuit écartée de la moyenne sur 7 jours est dite', () => {
  const at = (patch: (n: NightRecord, i: number) => NightRecord) =>
    summarizeRecoveryDay({ today: TODAY, now: NOW, timeZone: TZ, workouts: [], nights: thirty().map(patch) }).summary;

  it('nuit très haute dans la fenêtre : clé « hrv_night_excluded » ; elle n’est pas dans la base, donc pas « baseline_outliers_excluded »', () => {
    const s = at((n, i) => (i === 27 ? { ...n, hrvMs: 200 } : n));
    expect(s.explanationKeys).toContain('hrv_night_excluded');
    expect(s.explanationKeys).not.toContain('baseline_outliers_excluded');
  });

  it('aucune nuit écartée, nuit basse, ou nuit très haute avant la fenêtre : pas de clé', () => {
    expect(at((n) => n).explanationKeys).not.toContain('hrv_night_excluded');
    expect(at((n, i) => (i === 27 ? { ...n, hrvMs: 15 } : n)).explanationKeys).not.toContain('hrv_night_excluded');
    expect(at((n, i) => (i === 20 ? { ...n, hrvMs: 200 } : n)).explanationKeys).not.toContain('hrv_night_excluded');
  });

  it('sans score (FC de repos absente) : pas de clé', () => {
    const s = at((n, i) => (i === 27 ? { ...n, hrvMs: 200 } : i === 29 ? { ...n, restingHr: null } : n));
    expect(s.recovery).toBeNull();
    expect(s.explanationKeys).not.toContain('hrv_night_excluded');
  });
});

describe('revue de #378 : contributeur HRV sans z de la nuit (σ linéaire nul ou indéfini)', () => {
  const score = (patch: Partial<RecoveryScoreResult> = {}): RecoveryScoreResult => ({
    score: 60, reason: null, raw: 0.4, zHrv: 0.5, zHrvNight: 1.2, zRhr: 0.3, sleepFactor: 1, baselineNights: 14, excludedOutliers: 0, excludedWindowNights: 0, ...patch,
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
