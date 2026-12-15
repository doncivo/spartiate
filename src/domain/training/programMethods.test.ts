import { describe, expect, it } from 'vitest';
import {
  PROGRAM_METHODS,
  amrapIncrementKg,
  isLinearSuccess,
  nextCycleTrainingMax,
  nextGzclp,
  nextGzclpT3,
  nextLinear,
  percentSetsKg,
  trainingMaxKg,
  wendlerWeek,
  type PercentSet,
} from './programMethods';

// PROG-0340 (BL-221, D-1049, D-1074, ADR 0021) : règles des programmes connus, vecteurs inventés. Les valeurs à trancher par Ali
// (incréments Q-PROG-2, tranches nSuns Q-PROG-3) sont passées en paramètre : les nombres ci-dessous sont des valeurs de test.

const W = (percent: number, reps: number, amrap = false): PercentSet => ({ percent, reps, amrap });
/** Semaines du 5/3/1 telles que publiées (cycle de 4 semaines, dernière série AMRAP, semaine 4 de décharge). */
const WEEKS: readonly (readonly PercentSet[])[] = [
  [W(0.65, 5), W(0.75, 5), W(0.85, 5, true)],
  [W(0.7, 3), W(0.8, 3), W(0.9, 3, true)],
  [W(0.75, 5), W(0.85, 3), W(0.95, 1, true)],
  [W(0.4, 5), W(0.5, 5), W(0.6, 5)],
];

describe('méthodes connues', () => {
  it('liste les cinq méthodes du schéma 2', () => {
    expect(PROGRAM_METHODS).toEqual(['double-progression', 'wendler-531', 'linear', 'gzclp', 'nsuns']);
  });
});

describe('training max', () => {
  it('vaut la part donnée du 1RM, au centième de kg', () => {
    expect(trainingMaxKg(100, 0.9)).toBe(90);
    expect(trainingMaxKg(137.5, 0.9)).toBe(123.75);
    expect(trainingMaxKg(61, 0.9)).toBe(54.9);
  });
  it('refuse un 1RM ou une part invalide (null, jamais un nombre inventé)', () => {
    for (const [rm, share] of [[0, 0.9], [-10, 0.9], [Number.NaN, 0.9], [Number.POSITIVE_INFINITY, 0.9], [100, 0], [100, 1.1], [100, Number.NaN]] as const) {
      expect(trainingMaxKg(rm, share), `${rm} ${share}`).toBeNull();
    }
  });
  it('monte d’un incrément par cycle (5/3/1), jamais en baisse', () => {
    expect(nextCycleTrainingMax(90, 2.5)).toBe(92.5);
    expect(nextCycleTrainingMax(123.75, 5)).toBe(128.75);
    expect(() => nextCycleTrainingMax(90, -2.5)).toThrow(RangeError);
    expect(() => nextCycleTrainingMax(0, 2.5)).toThrow(RangeError);
  });
});

describe('5/3/1 : semaine du cycle', () => {
  it('semaine 1 sur une TM de 100 kg : 65, 75, 85 kg, 5 reps, dernière AMRAP', () => {
    expect(wendlerWeek(WEEKS, 1, 100)).toEqual([
      { loadKg: 65, reps: 5, amrap: false },
      { loadKg: 75, reps: 5, amrap: false },
      { loadKg: 85, reps: 5, amrap: true },
    ]);
  });
  it('semaine 3 sur une TM de 92,5 kg : 5 / 3 / 1+, charges brutes (le snap § 11 arrondit ensuite)', () => {
    expect(wendlerWeek(WEEKS, 3, 92.5)).toEqual([
      { loadKg: 69.38, reps: 5, amrap: false },
      { loadKg: 78.63, reps: 3, amrap: false },
      { loadKg: 87.88, reps: 1, amrap: true },
    ]);
  });
  it('semaine 4 : décharge, aucune AMRAP', () => {
    expect(wendlerWeek(WEEKS, 4, 100).map((s) => [s.loadKg, s.amrap])).toEqual([[40, false], [50, false], [60, false]]);
  });
  it('semaine 5 = semaine 1 du cycle suivant (cycle mensuel), semaine 8 = décharge', () => {
    expect(wendlerWeek(WEEKS, 5, 100)).toEqual(wendlerWeek(WEEKS, 1, 100));
    expect(wendlerWeek(WEEKS, 8, 100)).toEqual(wendlerWeek(WEEKS, 4, 100));
  });
  it('refuse une semaine nulle, négative ou non entière et un tableau vide', () => {
    expect(() => wendlerWeek(WEEKS, 0, 100)).toThrow(RangeError);
    expect(() => wendlerWeek(WEEKS, 1.5, 100)).toThrow(RangeError);
    expect(() => wendlerWeek([], 1, 100)).toThrow(RangeError);
  });
});

describe('séries en pourcentage de la TM (nSuns, Boring But Big)', () => {
  it('5×10 à 50 % d’une TM de 117,5 kg', () => {
    const scheme = Array.from({ length: 5 }, () => W(0.5, 10));
    expect(percentSetsKg(scheme, 117.5)).toEqual(Array.from({ length: 5 }, () => ({ loadKg: 58.75, reps: 10, amrap: false })));
  });
  it('garde l’ordre, les reps et l’AMRAP de chaque série', () => {
    expect(percentSetsKg([W(0.75, 5), W(0.85, 3), W(0.95, 1, true), W(0.65, 5, true)], 140)).toEqual([
      { loadKg: 105, reps: 5, amrap: false },
      { loadKg: 119, reps: 3, amrap: false },
      { loadKg: 133, reps: 1, amrap: true },
      { loadKg: 91, reps: 5, amrap: true },
    ]);
  });
  it('refuse une TM invalide ou un pourcentage hors ]0, 1]', () => {
    expect(() => percentSetsKg([W(0.5, 10)], 0)).toThrow(RangeError);
    expect(() => percentSetsKg([W(1.2, 1)], 100)).toThrow(RangeError);
    expect(() => percentSetsKg([W(0, 1)], 100)).toThrow(RangeError);
  });
});

describe('nSuns : hausse de la TM par tranches de reps AMRAP (tableau fourni, valeurs de test)', () => {
  const table = [
    { minReps: 2, incrementKg: 1 },
    { minReps: 4, incrementKg: 3 },
    { minReps: 6, incrementKg: 7 },
  ];
  it('prend la tranche la plus haute atteinte', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 12].map((r) => amrapIncrementKg(r, table))).toEqual([0, 0, 1, 1, 3, 3, 7, 7]);
  });
  it('ne dépend pas de l’ordre du tableau', () => {
    expect(amrapIncrementKg(5, [...table].reverse())).toBe(3);
  });
  it('tableau vide ou reps invalides : aucune hausse', () => {
    expect(amrapIncrementKg(10, [])).toBe(0);
    expect(amrapIncrementKg(-1, table)).toBe(0);
    expect(amrapIncrementKg(Number.NaN, table)).toBe(0);
  });
});

describe('linéaire (StrongLifts 5×5, PPL de Reddit) : réussite', () => {
  it('réussite = toutes les séries prévues faites au nombre de reps visé', () => {
    expect(isLinearSuccess({ sets: 5, reps: 5 }, [5, 5, 5, 5, 5])).toBe(true);
    expect(isLinearSuccess({ sets: 5, reps: 5 }, [5, 5, 5, 5, 7])).toBe(true);
    expect(isLinearSuccess({ sets: 1, reps: 5 }, [6])).toBe(true);
  });
  it('échec : une série courte, une série manquante, aucune série', () => {
    expect(isLinearSuccess({ sets: 5, reps: 5 }, [5, 5, 5, 5, 4])).toBe(false);
    expect(isLinearSuccess({ sets: 5, reps: 5 }, [5, 5, 5, 5])).toBe(false);
    expect(isLinearSuccess({ sets: 5, reps: 5 }, [])).toBe(false);
  });
});

describe('linéaire : + charge à chaque réussite, −10 % après 3 échecs (D-1049)', () => {
  const rule = { incrementKg: 2, failuresBeforeDeload: 3, deloadFactor: 0.9 };
  it('réussite : + incrément, compteur d’échecs remis à zéro', () => {
    expect(nextLinear({ loadKg: 60, failures: 2 }, true, rule)).toEqual({ loadKg: 62, failures: 0, action: 'increase' });
  });
  it('premier et deuxième échecs : charge maintenue, compteur +1', () => {
    expect(nextLinear({ loadKg: 60, failures: 0 }, false, rule)).toEqual({ loadKg: 60, failures: 1, action: 'hold' });
    expect(nextLinear({ loadKg: 60, failures: 1 }, false, rule)).toEqual({ loadKg: 60, failures: 2, action: 'hold' });
  });
  it('troisième échec consécutif : charge × 0,9, compteur remis à zéro', () => {
    expect(nextLinear({ loadKg: 60, failures: 2 }, false, rule)).toEqual({ loadKg: 54, failures: 0, action: 'deload' });
    expect(nextLinear({ loadKg: 82.5, failures: 2 }, false, rule)).toEqual({ loadKg: 74.25, failures: 0, action: 'deload' });
  });
  it('parcours : 3 réussites, 3 échecs, reprise', () => {
    let s = { loadKg: 40, failures: 0 };
    const actions: string[] = [];
    for (const ok of [true, true, true, false, false, false, true]) {
      const n = nextLinear(s, ok, rule);
      actions.push(n.action);
      s = { loadKg: n.loadKg, failures: n.failures };
    }
    expect(actions).toEqual(['increase', 'increase', 'increase', 'hold', 'hold', 'deload', 'increase']);
    expect(s).toEqual({ loadKg: 43.4, failures: 0 });
  });
  it('déterministe', () => {
    expect(nextLinear({ loadKg: 70, failures: 1 }, false, rule)).toEqual(nextLinear({ loadKg: 70, failures: 1 }, false, rule));
  });
  it('refuse une règle invalide', () => {
    expect(() => nextLinear({ loadKg: 60, failures: 0 }, true, { ...rule, failuresBeforeDeload: 0 })).toThrow(RangeError);
    expect(() => nextLinear({ loadKg: 60, failures: 0 }, true, { ...rule, deloadFactor: 1 })).toThrow(RangeError);
    expect(() => nextLinear({ loadKg: 60, failures: 0 }, true, { ...rule, incrementKg: -1 })).toThrow(RangeError);
  });
});

describe('GZCLP : paliers T1 et T2', () => {
  const T1 = [{ sets: 5, reps: 3 }, { sets: 6, reps: 2 }, { sets: 10, reps: 1 }];
  const T2 = [{ sets: 3, reps: 10 }, { sets: 3, reps: 8 }, { sets: 3, reps: 6 }];
  it('réussite : même palier, + incrément', () => {
    expect(nextGzclp(T1, { stage: 0, loadKg: 80 }, true, 4)).toEqual({ stage: 0, loadKg: 84, action: 'increase' });
    expect(nextGzclp(T2, { stage: 1, loadKg: 50 }, true, 1)).toEqual({ stage: 1, loadKg: 51, action: 'increase' });
  });
  it('échec : palier suivant à la même charge (T1 5×3 → 6×2 → 10×1 ; T2 3×10 → 3×8 → 3×6)', () => {
    expect(nextGzclp(T1, { stage: 0, loadKg: 80 }, false, 4)).toEqual({ stage: 1, loadKg: 80, action: 'next-stage' });
    expect(nextGzclp(T1, { stage: 1, loadKg: 80 }, false, 4)).toEqual({ stage: 2, loadKg: 80, action: 'next-stage' });
    expect(nextGzclp(T2, { stage: 0, loadKg: 50 }, false, 1)).toEqual({ stage: 1, loadKg: 50, action: 'next-stage' });
  });
  it('échec au dernier palier : état inchangé, signalé (règle de reprise : Q-PROG-5, non codée)', () => {
    expect(nextGzclp(T1, { stage: 2, loadKg: 80 }, false, 4)).toEqual({ stage: 2, loadKg: 80, action: 'stages-exhausted' });
  });
  it('refuse un palier hors des paliers donnés', () => {
    expect(() => nextGzclp(T1, { stage: 3, loadKg: 80 }, true, 4)).toThrow(RangeError);
    expect(() => nextGzclp(T1, { stage: -1, loadKg: 80 }, true, 4)).toThrow(RangeError);
    expect(() => nextGzclp([], { stage: 0, loadKg: 80 }, true, 4)).toThrow(RangeError);
  });
});

describe('GZCLP : T3 (3×15+, hausse quand la dernière série atteint le seuil)', () => {
  it('seuil atteint ou dépassé : + incrément', () => {
    expect(nextGzclpT3({ loadKg: 20 }, 25, 25, 3)).toEqual({ loadKg: 23, action: 'increase' });
    expect(nextGzclpT3({ loadKg: 20 }, 31, 25, 3)).toEqual({ loadKg: 23, action: 'increase' });
  });
  it('sous le seuil : charge maintenue', () => {
    expect(nextGzclpT3({ loadKg: 20 }, 24, 25, 3)).toEqual({ loadKg: 20, action: 'hold' });
    expect(nextGzclpT3({ loadKg: 20 }, Number.NaN, 25, 3)).toEqual({ loadKg: 20, action: 'hold' });
  });
});
