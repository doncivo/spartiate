import { describe, expect, it } from 'vitest';
import { NOW, input, session, target } from '../../../tests/fixtures/training/progression';
import type { LocalDate } from '../types';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { analyzeHistory, epley } from './estimate1rm';
import { exerciseCurve } from './exerciseCurve';
import { anchorOf, boundedMaxEffortEstimates, maxEffortPlanFor } from './maxEffort';
import { entryOutlier } from './outlierEntry';
import { sheetStats } from './exerciseSheet';
import { prescribe } from './prescribe';
import { strengthScore, type ReferenceLift } from './strengthScore';
import type { ExerciseSession } from './types';

/**
 * MAX-0340, Q-165 C (D-1343, Ali le 18/12) : un seul 1RM partout. L'AMRAP de la séance effort maximal est borné à ± `maxGainPerSession` du
 * 1RM d'avant, comme le recalage, dans la fiche, la courbe de Progrès, le Strength Score et le 1RM courant de la prescription. Exemple de
 * Q-165 : 1RM 100 (75 kg × 10), AMRAP 85 kg × 10 (Epley 113,3) : 110 partout (et non 107 ni 113,3). Données SYNTHÉTIQUES.
 */
const base = (): ExerciseSession[] => [session(20, 75, [10, 10, 10]), session(15, 75, [10, 10, 10]), session(10, 75, [10, 10, 10])];
const amrap = (): ExerciseSession => session(5, 85, [10], { maxEffort: true });
const LOAD = { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] } as const;
const dayOf = (iso: string): LocalDate => iso.slice(0, 10) as LocalDate;
const BENCH_LIFT: readonly ReferenceLift[] = [{ key: 'bench', groups: ['chest'], totalLoad: false }];

const sheetKg = (history: readonly ExerciseSession[]): number | null => {
  const oneRm = sheetStats(history, LOAD, NOW).oneRm;
  return oneRm.kind === 'value' ? oneRm.kg : null;
};
const curveKg = (history: readonly ExerciseSession[], workoutId: string): number | null => {
  const curve = exerciseCurve(history, LOAD, dayOf);
  return curve.kind === 'value' ? (curve.sessions.find((s) => s.workoutId === workoutId)?.e1rmKg ?? null) : null;
};
const strengthKg = (history: readonly ExerciseSession[]): number | null =>
  strengthScore({ sex: 'male', weighIns: [{ date: '2026-10-01' as LocalDate, kg: 80 }], lifts: BENCH_LIFT, thresholds: { bench: { male: [40, 60, 80, 100, 120], female: [20, 30, 40, 50, 60] } }, exercises: [{ id: 'bench', nameFr: 'Développé couché', key: 'bench', history }] }).lifts[0]?.e1rmKg ?? null;
const prescribedKg = (history: readonly ExerciseSession[]): number | null => prescribe(input({ history, target: target(8, 10) })).estimated1rmKg;

describe('un seul 1RM après une séance effort maximal (Q-165 C, D-1343)', () => {
  it('courbe de Progrès : le point de la séance effort maximal est le 1RM recalé (110), jamais l’AMRAP brut (113,3)', () => {
    const max = amrap();
    expect(curveKg([...base(), max], max.workoutId)).toBeCloseTo(110, 6);
  });

  it('Strength Score : l’e1RM du mouvement est le 1RM recalé (110)', () => {
    expect(strengthKg([...base(), amrap()])).toBeCloseTo(110, 6);
  });

  it('prescription : le 1RM courant est le 1RM recalé (110), même sans repère fourni', () => {
    expect(prescribedKg([...base(), amrap()])).toBeCloseTo(110, 6);
  });

  it('concordance : fiche, courbe, Strength Score et prescription lisent le même 1RM (110)', () => {
    const max = amrap();
    const history = [...base(), max];
    const values = [sheetKg(history), curveKg(history, max.workoutId), strengthKg(history), prescribedKg(history)];
    for (const v of values) expect(v).toBeCloseTo(110, 6);
  });

  it('concordance après une séance ordinaire : fiche, Strength Score et prescription lisent la même moyenne bornée', () => {
    const history = [...base(), amrap(), session(2, 75, [10, 10, 10])];
    const expected = (100 + 0.6 * 110 + 0.3 * 100) / 1.9;
    for (const v of [sheetKg(history), strengthKg(history), prescribedKg(history)]) expect(v).toBeCloseTo(expected, 6);
  });
});

/** Relecture à froid de #358 (D-1343) : poids de corps sans lest, deux efforts maximaux, AMRAP au-delà du seuil d'aberrante. */
describe('borne de l’AMRAP : cas de la relecture (D-1343)', () => {
  const config = DEFAULT_PROGRESSION_CONFIG;
  it('poids de corps 80 kg, 3 × 8 sans lest, AMRAP de 15 à charge vide : borné comme avec une charge à 0 (111,47, jamais 120)', () => {
    const body = { baseKg: 80, sign: 1 } as const;
    const prior = (): ExerciseSession[] => [session(20, 0, [8, 8, 8]), session(15, 0, [8, 8, 8]), session(10, 0, [8, 8, 8])].map((s) => ({ ...s, sets: s.sets.map((x) => ({ ...x, loadKg: null })) }));
    const empty = session(5, 0, [15], { maxEffort: true });
    const nullLoad = { ...empty, sets: empty.sets.map((x) => ({ ...x, loadKg: null })) };
    const zero = boundedMaxEffortEstimates([...prior(), empty], config, body).current1rmKg;
    expect(zero).toBeCloseTo(Math.round(epley(80, 8) * 1.1 * 100) / 100, 6);
    expect(boundedMaxEffortEstimates([...prior(), nullLoad], config, body).current1rmKg).toBeCloseTo(zero ?? 0, 6);
  });

  it('deux efforts maximaux : le second est borné à partir du premier recalé (110 → 121), jamais de la moyenne brute (107,02)', () => {
    const history = [...base(), amrap(), session(3, 95, [10], { maxEffort: true })];
    expect(boundedMaxEffortEstimates(history, config).current1rmKg).toBeCloseTo(121, 6);
    expect(sheetKg(history)).toBeCloseTo(121, 6);
  });

  it('AMRAP au-delà de 1,5 × le 1RM (120 kg × 10, Epley 160) : jamais écarté comme aberrant, borné à 110 comme le repère enregistré', () => {
    const history = [...base(), session(5, 120, [10], { maxEffort: true })];
    expect(boundedMaxEffortEstimates(history, config).current1rmKg).toBeCloseTo(110, 6);
    for (const v of [sheetKg(history), strengthKg(history), prescribedKg(history)]) expect(v).toBeCloseTo(110, 6);
  });
});

/** Seconde relecture à froid de #358 (D-1343) : coût linéaire, et toutes les lectures du 1RM passent par l'AMRAP borné. */
describe('borne de l’AMRAP : coût et lectures restantes (D-1343)', () => {
  const config = DEFAULT_PROGRESSION_CONFIG;
  /** Historique de `k` efforts maximaux après 3 séances ordinaires ; compte les lectures de `sets` (travail par séance). */
  const counted = (k: number): { history: ExerciseSession[]; reads: () => number } => {
    let n = 0;
    const raw = [...base(), ...Array.from({ length: k }, (_, i) => session(4 - i * 0.1, 80, [10], { maxEffort: true }))];
    const history = raw.map((s) => {
      const copy = { ...s };
      Object.defineProperty(copy, 'sets', { get: () => ((n += 1), s.sets), enumerable: true });
      return copy;
    });
    return { history, reads: () => n };
  };

  it('coût linéaire : 16 efforts maximaux lisent chaque séance un nombre borné de fois (jamais une relecture de tout l’historique par effort)', () => {
    const small = counted(8);
    boundedMaxEffortEstimates(small.history, config);
    const large = counted(16);
    boundedMaxEffortEstimates(large.history, config);
    expect(large.reads()).toBeLessThanOrEqual(40 * large.history.length);
    expect(large.reads() / small.reads()).toBeLessThan(3);
  });

  it('analyse du moteur : l’estimation de la séance effort maximal est bornée (120 × 10 → 110, jamais 160)', () => {
    const max = session(5, 120, [10], { maxEffort: true });
    const estimate = analyzeHistory([...base(), max], config).estimates.find((e) => e.workoutId === max.workoutId);
    expect(estimate?.e1rmKg).toBeCloseTo(110, 6);
  });

  it('seuil d’aberrante de la séance ordinaire suivante : 1,5 × le 1RM borné (130 × 10, Epley 173,3 > 165 : écartée), prescription comprise', () => {
    const next = session(2, 130, [10]);
    const history = [...base(), session(5, 120, [10], { maxEffort: true }), next];
    expect(analyzeHistory(history, config).unconfirmed.map((r) => r.workoutId)).toContain(next.workoutId);
    expect(prescribe(input({ history, target: target(8, 10) })).reasons).toContain('outlier-excluded');
  });

  it('saisie aberrante (entryOutlier) : jugée sur le 1RM borné (130 × 10 signalé ; jamais sur la moyenne avec l’Epley brut 160)', () => {
    const history = [...base(), session(5, 120, [10], { maxEffort: true })];
    expect(entryOutlier({ loadKg: 130, reps: 10 }, 'work', history, { config })).not.toBeNull();
  });

  it('charge de l’AMRAP suivant (maxEffortPlanFor) : 85 % du 1RM borné (110 → 92,5 kg), jamais de la moyenne brute', () => {
    const loads = Array.from({ length: 73 }, (_, i) => 20 + i * 2.5);
    const history = [...base(), session(5, 120, [10], { maxEffort: true })];
    expect(maxEffortPlanFor(history, loads, config)?.amrap.loadKg).toBe(92.5);
  });
});

describe('sens de la borne du recalage, sans tolérance (D-1343)', () => {
  it('AMRAP qui dépasse le plafond de 0,005 kg (Epley 110,005 pour un 1RM de 100) : borné vers le haut, et dit', () => {
    const max = session(5, 82.50375, [10], { maxEffort: true });
    expect(anchorOf([...base(), max], max.workoutId, DEFAULT_PROGRESSION_CONFIG)).toEqual({ e1rmKg: 110, bounded: 'up' });
  });
});

/** Relecture à froid de 5fce350b0 : la « Hausse maximale par séance » réglée pour un exercice ne change jamais la borne du recalage (D-1248). */
describe('borne du recalage : configuration par défaut, jamais le réglage de l’exercice (D-1248, D-1343)', () => {
  const tuned = (history: readonly ExerciseSession[], maxGainPerSession: number) => {
    const base5 = input({ history, target: { ...target(8, 10), rir: 2 } });
    return prescribe({ ...base5, exercise: { ...base5.exercise, configOverrides: { maxGainPerSession } } });
  };
  it('hausse réglée à 5 % : 1RM 110 et 77,5 kg en semaine 1, comme la fiche (et non 105 et 75 kg)', () => {
    const history = [...base(), amrap()];
    const p = tuned(history, 0.05);
    expect(p.estimated1rmKg).toBeCloseTo(110, 6);
    expect(p.loadKg).toBe(77.5);
    expect(sheetKg(history)).toBeCloseTo(110, 6);
  });
  it('AMRAP bas (70 × 1) : plancher à 90 avec la hausse réglée à 1 %, comme la fiche', () => {
    const history = [...base(), session(5, 70, [1], { maxEffort: true })];
    expect(tuned(history, 0.01).estimated1rmKg).toBeCloseTo(90, 6);
    expect(sheetKg(history)).toBeCloseTo(90, 6);
  });
});
