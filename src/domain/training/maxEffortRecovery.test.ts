import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { maxEffortPostponements, restingHrBaseOf, type RecoveryDayView } from './maxEffortRecovery';

/** MAX-0340, Q-228 B (D-1414) : score bas, sommeil sous 6 h ou FC de repos à plus de 8 % de la base reportent la séance. Valeurs inventées. */
const TODAY = '2026-11-12';
const day = (ago: number): string => new Date(Date.parse(TODAY) - ago * 86_400_000).toISOString().slice(0, 10);
const view = (ago: number, over: Partial<RecoveryDayView> = {}): RecoveryDayView => ({ day: day(ago), recovery: 60, sleepMinutes: 450, restingHr: 50, hrvMs: 50, ...over });
const week = (): RecoveryDayView[] => Array.from({ length: 7 }, (_, i) => view(i + 1));
const reasons = (today: Partial<RecoveryDayView> | null, before = week()) => maxEffortPostponements(today === null ? before : [...before, view(0, today)], TODAY, DEFAULT_PROGRESSION_CONFIG);

describe('raisons de report (D-1414)', () => {
  it('journée normale, jour sans résumé, mesures absentes : aucune raison (une donnée absente ne compte jamais)', () => {
    expect(reasons({})).toEqual([]);
    expect(reasons(null)).toEqual([]);
    expect(reasons({ recovery: null, sleepMinutes: null, restingHr: null })).toEqual([]);
  });

  it('score : 33 reporte, 34 non', () => {
    expect(reasons({ recovery: 33 })).toEqual([{ kind: 'recovery', score: 33 }]);
    expect(reasons({ recovery: 34 })).toEqual([]);
  });

  it('sommeil : 5 h 59 reporte, 6 h non', () => {
    expect(reasons({ sleepMinutes: 359 })).toEqual([{ kind: 'sleep', minutes: 359 }]);
    expect(reasons({ sleepMinutes: 360 })).toEqual([]);
  });

  it('FC de repos : base 50, 55 (+10 %) reporte, 54 (+8 %) non', () => {
    expect(reasons({ restingHr: 55 })).toEqual([{ kind: 'restingHr', bpm: 55, baseBpm: 50 }]);
    expect(reasons({ restingHr: 54 })).toEqual([]);
  });

  it('base de FC : celle de la récupération (7 nuits valides au moins, avant ce jour) ; en dessous, la FC ne reporte rien', () => {
    expect(restingHrBaseOf(week(), TODAY)).toBe(50);
    expect(restingHrBaseOf(week().slice(1), TODAY)).toBeNull();
    expect(restingHrBaseOf([...week(), view(0, { restingHr: 90 })], TODAY)).toBe(50);
    expect(reasons({ restingHr: 70 }, week().slice(1))).toEqual([]);
  });

  it('plusieurs raisons : toutes dites, dans l’ordre score, sommeil, FC', () => {
    expect(reasons({ recovery: 20, sleepMinutes: 300, restingHr: 60 }).map((r) => r.kind)).toEqual(['recovery', 'sleep', 'restingHr']);
  });
});
