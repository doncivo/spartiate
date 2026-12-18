import { describe, expect, it } from 'vitest';
import { RECOVERY_CONFIG } from './config';
import { summarizeRecoveryDay } from './daySummary';
import type { NightRecord, RecoveryWorkout } from './types';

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
