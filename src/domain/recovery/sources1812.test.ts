import { describe, expect, it } from 'vitest';
import { RECOVERY_CONFIG } from './config';
import { summarizeRecoveryDay } from './daySummary';
import { muscleRecovery } from './muscleRecovery';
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
