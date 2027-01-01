import { describe, expect, it } from 'vitest';

import { completeDay } from '../../../tests/fixtures/nutrition/dayKit';
import { addDays } from '../localDate';
import type { LocalDate } from '../types';
import { isLeanMassOutdated, isProteinCeilingRaised, leanMassInForceKg, proposeCheckIn, proteinRange, resolveCheckIn, weeklyRateCapKg, type CheckInInput } from './checkIn';
import { NUTRITION_CONFIG, NUTRITION_ENGINE_VERSION } from './config';
import type { Target } from './types';

/** SUITES-0347 : plafond de protéines jamais sous le minimum (D-1404), masse maigre valable 90 jours (D-1405), rythme maximal montré (D-1406, D-1407). Valeurs inventées. */
const d0 = '2026-09-07' as LocalDate;
const target = (kcal: number, proteinG: number, fatG: number): Target => ({ kcal, proteinG, fatG, carbG: (kcal - 4 * proteinG - 9 * fatG) / 4 });
const heavy = (proteinG: number, over: Partial<CheckInInput> = {}): CheckInInput => ({
  style: 'guided',
  weekEnd: addDays(d0, 13),
  days: Array.from({ length: 14 }, (_, i) => completeDay(addDays(d0, i), 2800)),
  weighIns: [1, 5, 8, 12].map((i) => ({ date: addDays(d0, i), kg: 130 })),
  tdee: 3200,
  weightKg: 130,
  goal: { kind: 'loss', weeklyRateKg: 0.4 },
  currentTarget: target(2800, proteinG, 90),
  lowFloorConfirmed: false,
  leanMassKg: 55,
  ...over,
});

describe('D-1404 (Q-218 B) : le plafond de protéines ne descend jamais sous le minimum', () => {
  it('130 kg dont 55 kg maigres, en perte : minimum 208 g, plafond 208 g (170 g avant)', () => {
    expect(proteinRange(130, 'loss', 55)).toEqual({ min: 208, max: 208 });
  });
  it('minimum arrondi au-dessus : 81,3 kg dont 40 kg maigres, 131 à 131 g', () => {
    expect(proteinRange(81.3, 'loss', 40)).toEqual({ min: 131, max: 131 });
  });
  it('plafond de masse maigre au-dessus du minimum : inchangé (80 kg dont 60, 186 g)', () => {
    expect(proteinRange(80, 'loss', 60)).toEqual({ min: 128, max: 186 });
  });
  it('les protéines restent à 208 g d’un check-in à l’autre, et y reviennent par pas de 2 g', () => {
    const next = (g: number): number | undefined => proposeCheckIn(heavy(g)).proposal?.target.proteinG;
    expect(next(208)).toBe(208);
    expect(next(209)).toBe(208);
    expect(next(207)).toBe(208);
    expect(next(214)).toBe(212);
  });
  it('personnaliser à 208 g n’est plus signalé hors plage ; 209 g l’est', () => {
    const proposal = proposeCheckIn(heavy(208)).proposal;
    if (proposal === null) throw new Error('proposition attendue');
    const warnings = (g: number) => resolveCheckIn({ proposal, currentTarget: target(2800, 208, 90), weightKg: 130, lowFloorConfirmed: false, goalKind: 'loss', leanMassKg: 55, decision: { action: 'customize', target: target(2800, g, 90) } }).warnings;
    expect(warnings(208)).not.toContain('protein-out-of-range');
    expect(warnings(209)).toContain('protein-out-of-range');
  });
});

describe('D-1441 (Q-254 B) : premier check-in en perte, protéines proposées limitées au plafond', () => {
  const first = (over: Partial<CheckInInput> = {}): Target => {
    const p = proposeCheckIn(heavy(0, { currentTarget: null, ...over })).proposal;
    if (p === null || !p.initial) throw new Error('première proposition attendue');
    return p.target;
  };
  it('130 kg dont 55 kg maigres : 208 g et non 247 ; calories et lipides inchangés, les glucides montent des 39 g', () => {
    const capped = first();
    const uncapped = first({ leanMassKg: null });
    expect(uncapped.proteinG).toBe(247);
    expect(capped.proteinG).toBe(proteinRange(130, 'loss', 55).max);
    expect(capped.proteinG).toBe(208);
    expect([capped.kcal, capped.fatG]).toEqual([uncapped.kcal, uncapped.fatG]);
    expect(capped.carbG - uncapped.carbG).toBe(39);
  });
  it('plafond au-dessus de la valeur de départ : 1,9 g/kg gardé (80 kg dont 60 kg maigres, 152 g)', () => {
    expect(first({ weightKg: 80, leanMassKg: 60 }).proteinG).toBe(152);
  });
  it.each(['gain', 'maintain'] as const)('%s : inchangé, 247 g', (kind) => {
    expect(first({ goal: kind === 'gain' ? { kind, weeklyRateKg: 0.2 } : { kind } }).proteinG).toBe(247);
  });
  it('objectif déjà enregistré : toujours le pas de 2 g, jamais ramené d’un coup', () => {
    expect(proposeCheckIn(heavy(247)).proposal?.target.proteinG).toBe(245);
  });
});

describe('D-1405 (Q-219 B) : masse maigre valable 90 jours', () => {
  const today = '2026-11-09' as LocalDate;
  const at = (days: number, kg = 60) => leanMassInForceKg({ date: addDays(today, -days), kg }, today);

  it('constante : 90 jours', () => {
    expect(NUTRITION_CONFIG.leanMassMaxAgeDays).toBe(90);
  });
  it('le jour même, la veille et au 90e jour : elle sert ; au 91e : plus', () => {
    expect([0, 1, 89, 90, 91, 365].map((n) => at(n))).toEqual([60, 60, 60, 60, null, null]);
  });
  it('bornes en dates civiles, changement d’heure et année bissextile compris', () => {
    expect(leanMassInForceKg({ date: '2026-08-11' as LocalDate, kg: 60 }, today)).toBe(60);
    expect(leanMassInForceKg({ date: '2026-08-10' as LocalDate, kg: 60 }, today)).toBeNull();
    expect(leanMassInForceKg({ date: '2027-12-03' as LocalDate, kg: 60 }, '2028-03-02' as LocalDate)).toBe(60);
    expect(leanMassInForceKg({ date: '2027-12-02' as LocalDate, kg: 60 }, '2028-03-02' as LocalDate)).toBeNull();
  });
  it('aucune mesure, zéro ou valeur illisible : null', () => {
    expect(leanMassInForceKg(null, today)).toBeNull();
    expect(at(1, 0)).toBeNull();
    expect(at(1, Number.NaN)).toBeNull();
  });
});

describe('D-1431 (Q-250 B) : plafond relevé au minimum', () => {
  it('seulement en perte, quand la masse maigre donnerait moins que le minimum', () => {
    expect(isProteinCeilingRaised(130, 'loss', 55)).toBe(true);
    expect(isProteinCeilingRaised(80, 'loss', 60)).toBe(false);
    expect(isProteinCeilingRaised(130, 'gain', 55)).toBe(false);
    expect(isProteinCeilingRaised(130, 'loss', null)).toBe(false);
  });
  it('plafond égal au minimum sans être relevé (155 kg dont 80 maigres, 248 g des deux côtés) : non', () => {
    expect(proteinRange(155, 'loss', 80)).toEqual({ min: 248, max: 248 });
    expect(isProteinCeilingRaised(155, 'loss', 80)).toBe(false);
  });
});

describe('D-1432 (Q-251 B) : masse maigre trop ancienne', () => {
  const today = '2026-11-09' as LocalDate;
  it('vraie dès le 91e jour ; fausse au 90e, sans mesure ou pour une valeur inexploitable', () => {
    const at = (days: number, kg = 60) => isLeanMassOutdated({ date: addDays(today, -days), kg }, today);
    expect([0, 90, 91].map((n) => at(n))).toEqual([false, false, true]);
    expect(at(91, 0)).toBe(false);
    expect(isLeanMassOutdated(null, today)).toBe(false);
  });
});

describe('D-1406, D-1407 (Q-220 B, Q-221 B) : rythme maximal appliqué au poids', () => {
  it('80 kg : 0,40 kg en prise, 0,80 kg en perte ; au centième comme l’accueil (81,3 kg : 0,41)', () => {
    expect(weeklyRateCapKg('gain', 80)).toBe(0.4);
    expect(weeklyRateCapKg('loss', 80)).toBe(0.8);
    expect(weeklyRateCapKg('gain', 81.3)).toBe(0.41);
  });
  it('au-dessus de 100 kg en perte : 1 kg, maximum du champ', () => {
    expect(weeklyRateCapKg('loss', 120)).toBe(1);
  });
});

describe('SUITES-0347 : version du moteur (D-1404 et D-1405 changent un résultat)', () => {
  it('NUTRITION_ENGINE_VERSION vaut 3, portée par la trace', () => {
    expect(NUTRITION_ENGINE_VERSION).toBe(3);
    expect(proposeCheckIn(heavy(208)).proposal?.trace.engineVersion).toBe(3);
  });
});
