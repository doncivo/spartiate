import { describe, expect, it } from 'vitest';

import { completeDay } from '../../../tests/fixtures/nutrition/dayKit';
import { addDays } from '../localDate';
import type { LocalDate } from '../types';
import { proposeCheckIn, resolveCheckIn, type CheckInInput } from './checkIn';
import { NUTRITION_CONFIG, NUTRITION_ENGINE_VERSION } from './config';
import type { Target } from './types';

const d0 = '2026-09-07' as LocalDate;
const target = (kcal: number, proteinG: number, fatG: number): Target => ({ kcal, proteinG, fatG, carbG: (kcal - 4 * proteinG - 9 * fatG) / 4 });

function input(over: Partial<CheckInInput> = {}): CheckInInput {
  return {
    style: 'guided',
    weekEnd: addDays(d0, 13),
    days: Array.from({ length: 14 }, (_, i) => completeDay(addDays(d0, i), 2400)),
    weighIns: [1, 5, 8, 12].map((i) => ({ date: addDays(d0, i), kg: 80 })),
    tdee: 2600,
    weightKg: 80,
    goal: { kind: 'maintain' },
    currentTarget: target(2500, 140, 70),
    lowFloorConfirmed: false,
    ...over,
  };
}

describe('D-1339 (Q-161 B) : prise de poids plafonnée à 0,5 % du poids par semaine', () => {
  it('la constante vaut 0,005', () => {
    expect(NUTRITION_CONFIG.maxGainPerWeekFraction).toBe(0.005);
  });
  it('prise demandée de 1 kg/semaine à 80 kg : 0,4 kg/semaine retenu, repère max-gain-rate', () => {
    const r = proposeCheckIn(input({ tdee: 2600, goal: { kind: 'gain', weeklyRateKg: 1 }, currentTarget: target(2800, 140, 70) }));
    expect(r.proposal?.trace.weeklyRateKg).toBeCloseTo(0.4, 10);
    expect(r.proposal?.trace.desiredKcal).toBe(2600 + 440);
    expect(r.proposal?.clampedBy).toContain('max-gain-rate');
  });
  it('prise sous le plafond : aucun repère', () => {
    const r = proposeCheckIn(input({ goal: { kind: 'gain', weeklyRateKg: 0.25 }, currentTarget: target(2800, 140, 70) }));
    expect(r.proposal?.clampedBy).not.toContain('max-gain-rate');
    expect(r.proposal?.trace.weeklyRateKg).toBe(0.25);
  });
  it('la perte garde son plafond de 1 % et son repère', () => {
    const r = proposeCheckIn(input({ tdee: 3600, goal: { kind: 'loss', weeklyRateKg: 1.5 }, currentTarget: target(2800, 140, 70) }));
    expect(r.proposal?.clampedBy).toContain('max-loss-rate');
    expect(r.proposal?.clampedBy).not.toContain('max-gain-rate');
  });
});

describe('D-1340 (Q-162 B) : plafond protéines en perte, 2,6 g/kg ou 3,1 g/kg de masse maigre', () => {
  it('constantes', () => {
    expect(NUTRITION_CONFIG.proteinMaxPerKgLoss).toBe(2.6);
    expect(NUTRITION_CONFIG.proteinMaxPerKgLeanMass).toBe(3.1);
    expect(NUTRITION_CONFIG.proteinMaxPerKg).toBe(2.2);
  });
  it('perte, 80 kg, 200 g de protéines : conservé (plafond 208 g) ; maintien : ramené à 198 g', () => {
    const loss = proposeCheckIn(input({ goal: { kind: 'loss', weeklyRateKg: 0.4 }, currentTarget: target(2500, 200, 70) }));
    expect(loss.proposal?.target.proteinG).toBe(200);
    const keep = proposeCheckIn(input({ currentTarget: target(2500, 200, 70) }));
    expect(keep.proposal?.target.proteinG).toBe(198);
  });
  it('perte, 80 kg, 220 g : descend de 2 g par check-in vers 208 g', () => {
    const r = proposeCheckIn(input({ goal: { kind: 'loss', weeklyRateKg: 0.4 }, currentTarget: target(2500, 220, 70) }));
    expect(r.proposal?.target.proteinG).toBe(218);
  });
  it('masse maigre connue (60 kg) : plafond 186 g à la place de 208 g', () => {
    const r = proposeCheckIn(input({ goal: { kind: 'loss', weeklyRateKg: 0.4 }, leanMassKg: 60, currentTarget: target(2500, 200, 70) }));
    expect(r.proposal?.target.proteinG).toBe(198);
  });
  it('gain : plafond 2,2 g/kg inchangé même avec une masse maigre', () => {
    const r = proposeCheckIn(input({ goal: { kind: 'gain', weeklyRateKg: 0.25 }, leanMassKg: 60, currentTarget: target(2800, 200, 70) }));
    expect(r.proposal?.target.proteinG).toBe(198);
  });
  it('personnalisation : 200 g signalé hors plage en maintien, pas en perte', () => {
    const proposal = proposeCheckIn(input({ goal: { kind: 'loss', weeklyRateKg: 0.4 } })).proposal;
    if (proposal === null) throw new Error('proposition attendue');
    const base = { proposal, currentTarget: target(2500, 140, 70), weightKg: 80, lowFloorConfirmed: false, decision: { action: 'customize', target: target(2500, 200, 70) } } as const;
    expect(resolveCheckIn({ ...base, goalKind: 'loss' }).warnings).not.toContain('protein-out-of-range');
    expect(resolveCheckIn({ ...base, goalKind: 'maintain' }).warnings).toContain('protein-out-of-range');
    expect(resolveCheckIn({ ...base, goalKind: 'loss', leanMassKg: 60 }).warnings).toContain('protein-out-of-range');
  });
});

describe('NUTRI-1812 : version du moteur (traçabilité des règles D-1338 à D-1340)', () => {
  it('la trace de la proposition porte NUTRITION_ENGINE_VERSION (2 pour ces règles, 3 depuis SUITES-0347)', () => {
    expect(NUTRITION_ENGINE_VERSION).toBeGreaterThanOrEqual(2);
    expect(proposeCheckIn(input()).proposal?.trace.engineVersion).toBe(NUTRITION_ENGINE_VERSION);
  });
});

describe('NUTRI-1812 : rythme de l’accueil arrondi au centième, repère de plafond (D-1339)', () => {
  const at = (kg: number, kind: 'loss' | 'gain', weeklyRateKg: number) =>
    proposeCheckIn(input({ weightKg: kg, goal: { kind, weeklyRateKg }, currentTarget: target(2800, 140, 70) })).proposal;

  it('81,3 kg à +0,5 % : l’accueil enregistre 0,41 pour un plafond de 0,4065, aucun repère et aucune kcal changée', () => {
    const p = at(81.3, 'gain', 0.41);
    expect(p?.clampedBy).not.toContain('max-gain-rate');
    expect(p?.trace.weeklyRateKg).toBeCloseTo(0.4065, 10);
    expect(p?.trace.desiredKcal).toBe(3047);
  });
  it('81,3 kg à 0,42 kg : au-delà du plafond arrondi, repère dit', () => {
    expect(at(81.3, 'gain', 0.42)?.clampedBy).toContain('max-gain-rate');
  });
  it('perte, même arrondi : 81,5 kg à −1 % (0,82 pour 0,815), aucun repère ; 0,83 : repère', () => {
    const p = at(81.5, 'loss', 0.82);
    expect(p?.clampedBy).not.toContain('max-loss-rate');
    expect(p?.trace.weeklyRateKg).toBeCloseTo(0.815, 10);
    expect(at(81.5, 'loss', 0.83)?.clampedBy).toContain('max-loss-rate');
  });
});
