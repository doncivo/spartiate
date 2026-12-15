import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { WATER_DEFAULTS, parseWaterSettings, validateWaterSettings, waterDayTotal, waterEntryOk, waterWeek, type WaterIntake } from './water';

/**
 * EAU-0330 (BL-208, D-1026) : calculs purs du suivi de l'eau. Valeurs INVENTÉES. Jour local donné par l'appelant (jamais l'horloge ici) ;
 * un jour sans verre n'est jamais un zéro (il est « aucune saisie »), comme les jours non loggés de la nutrition (§ 15.1).
 */
const d = (s: string): LocalDate => s as LocalDate;
const glass = (date: string, ml: number, id = `${date}-${String(ml)}`): WaterIntake => ({ id, date: d(date), time: '10:00', ml });

describe('réglages de l’eau', () => {
  it('défauts : cible 2 500 ml, verre 250 ml', () => {
    expect(WATER_DEFAULTS).toEqual({ targetMl: 2500, glassMl: 250 });
    expect(parseWaterSettings(null)).toEqual(WATER_DEFAULTS);
    expect(parseWaterSettings(undefined)).toEqual(WATER_DEFAULTS);
  });

  it('valeur illisible ou hors bornes : les défauts champ par champ, jamais d’exception', () => {
    expect(parseWaterSettings({ v: 1, targetMl: 3000, glassMl: 330 })).toEqual({ targetMl: 3000, glassMl: 330 });
    expect(parseWaterSettings({ v: 1, targetMl: 3000 })).toEqual({ targetMl: 3000, glassMl: 250 });
    expect(parseWaterSettings({ v: 1, targetMl: -5, glassMl: 'x' })).toEqual(WATER_DEFAULTS);
    expect(parseWaterSettings({ v: 2, targetMl: 3000, glassMl: 330 })).toEqual(WATER_DEFAULTS);
    expect(parseWaterSettings('texte')).toEqual(WATER_DEFAULTS);
    expect(parseWaterSettings({ v: 1, targetMl: 99_999, glassMl: 0 })).toEqual(WATER_DEFAULTS);
  });

  it('validation : cible 500 à 10 000 ml, verre 50 à 1 000 ml, entiers', () => {
    expect(validateWaterSettings({ targetMl: 2500, glassMl: 250 })).toEqual([]);
    expect(validateWaterSettings({ targetMl: 499, glassMl: 250 })).toEqual(['target']);
    expect(validateWaterSettings({ targetMl: 10_001, glassMl: 250 })).toEqual(['target']);
    expect(validateWaterSettings({ targetMl: 2500, glassMl: 49 })).toEqual(['glass']);
    expect(validateWaterSettings({ targetMl: 2500, glassMl: 1001 })).toEqual(['glass']);
    expect(validateWaterSettings({ targetMl: 2500.5, glassMl: 250.5 })).toEqual(['target', 'glass']);
    expect(validateWaterSettings({ targetMl: Number.NaN, glassMl: Number.POSITIVE_INFINITY })).toEqual(['target', 'glass']);
  });

  it('un verre saisi : entier de 1 à 5 000 ml', () => {
    expect(waterEntryOk(250)).toBe(true);
    expect(waterEntryOk(1)).toBe(true);
    expect(waterEntryOk(5000)).toBe(true);
    for (const bad of [0, -1, 5001, 250.5, Number.NaN]) expect(waterEntryOk(bad), String(bad)).toBe(false);
  });
});

describe('total du jour', () => {
  it('somme des verres du jour local donné, les autres jours ignorés ; aucun verre : null (jamais 0)', () => {
    const list = [glass('2026-12-10', 250), glass('2026-12-10', 330, 'b'), glass('2026-12-09', 500), glass('2026-12-11', 250)];
    expect(waterDayTotal(list, d('2026-12-10'))).toBe(580);
    expect(waterDayTotal(list, d('2026-12-09'))).toBe(500);
    expect(waterDayTotal(list, d('2026-12-08'))).toBeNull();
    expect(waterDayTotal([], d('2026-12-08'))).toBeNull();
  });

  it('un jour de minuit passé : le jour est celui de la ligne (date locale), pas l’instant', () => {
    const late: WaterIntake = { id: 'x', date: d('2026-12-10'), time: '23:59', ml: 250 };
    const early: WaterIntake = { id: 'y', date: d('2026-12-11'), time: '00:01', ml: 250 };
    expect(waterDayTotal([late, early], d('2026-12-10'))).toBe(250);
    expect(waterDayTotal([late, early], d('2026-12-11'))).toBe(250);
  });
});

describe('historique sur 7 jours', () => {
  it('7 jours se terminant au jour donné, du plus ancien au plus récent ; jours sans verre : null', () => {
    const list = [glass('2026-12-10', 2000), glass('2026-12-10', 600, 'b'), glass('2026-12-08', 1500), glass('2026-12-03', 900), glass('2026-12-02', 900, 'old')];
    const week = waterWeek(list, d('2026-12-10'), 2500);
    expect(week.days.map((x) => x.date)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map(d));
    expect(week.days.map((x) => x.ml)).toEqual([null, null, null, null, 1500, null, 2600]);
    expect(week.days.map((x) => x.reached)).toEqual([false, false, false, false, false, false, true]);
    expect(week.loggedDays).toBe(2);
    expect(week.averageMl).toBe(2050);
    expect(week.daysReached).toBe(1);
  });

  it('semaine sans aucun verre : moyenne nulle, jamais 0', () => {
    const week = waterWeek([], d('2026-12-10'), 2500);
    expect(week.loggedDays).toBe(0);
    expect(week.averageMl).toBeNull();
    expect(week.daysReached).toBe(0);
    expect(week.days.every((x) => x.ml === null)).toBe(true);
  });

  it('franchit la fin de mois et d’année', () => {
    const week = waterWeek([glass('2026-12-30', 500)], d('2027-01-02'), 2500);
    expect(week.days[0]?.date).toBe('2026-12-27');
    expect(week.days[3]?.ml).toBe(500);
    expect(week.days[6]?.date).toBe('2027-01-02');
  });
});
