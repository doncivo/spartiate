import { describe, expect, it } from 'vitest';
import { SALLE_COMPLETE, input, session, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as PROG } from './config';
import { epley } from './estimate1rm';
import { exerciseCurve } from './exerciseCurve';
import { sheetStats } from './exerciseSheet';
import { anchorOf, maxEffortPlanFor, weekOneLoad } from './maxEffort';
import { prescribe } from './prescribe';
import type { ExerciseSession, PrescribeInput, ProgressionEquipment } from './types';

/**
 * MAX-0340, Q-175 A (D-1355, Ali le 22/12) : mouvement au poids du corps lesté, un seul 1RM, sur la charge TOTALE ; lest proposé = charge totale
 * moins le corps. Exemple de la question : corps 80 kg, lest 20 kg × 10, cible 8 répétitions → 25 kg (et non 21). Règles réutilisées : corps
 * inconnu = lest seul, dit (`bodyweight-unknown`, REV-01) ; sous le premier lest disponible = corps seul, lest 0 (C-030). Données SYNTHÉTIQUES.
 */
const PULL_UP = { id: 'pull-up-weighted', metric: 'load-reps', kind: 'compound', equipment: ['pull-up-bar', 'loading-belt', 'dumbbell'], bodyweightFraction: 1 } as const;
const GYM: ProgressionEquipment = { ...SALLE_COMPLETE, inventory: { ...SALLE_COMPLETE.inventory, dumbbells: { minKg: 1, maxKg: 60, stepKg: 1 } } };
const LOADS = Array.from({ length: 60 }, (_, i) => i + 1);
const BODY = { baseKg: 80, sign: 1 } as const;
const TOTAL = Math.round(epley(100, 10) * 100) / 100;

const ordinary = (ballast: number, reps: number): ExerciseSession[] => [20, 15, 10].map((d) => session(d, ballast, [reps, reps, reps]));
const top = (ballast: number, reps: number): ExerciseSession => session(5, ballast, [reps], { maxEffort: true });
const weekOne = (history: readonly ExerciseSession[], over: Partial<PrescribeInput> = {}) =>
  prescribe(input({ exercise: PULL_UP, equipment: GYM, history, target: target(6, 8), bodyweightKg: 80, ...over }));

describe('lesté : semaine 1 sur la charge totale (Q-175 A, D-1355)', () => {
  const max = top(20, 10);
  const history = [...ordinary(20, 10), max];

  it('corps 80 kg, lest 20 kg × 10, cible 8 : 25 kg de lest (et non 21), 1RM total dans la phrase et la prescription', () => {
    const p = weekOne(history);
    expect(p.headline).toBe('max-effort');
    expect(p.sets).toEqual(Array.from({ length: 3 }, () => ({ reps: 8, loadKg: 25 })));
    expect(p.reference?.e1rmKg).toBeCloseTo(TOTAL, 6);
    expect(p.estimated1rmKg).toBeCloseTo(TOTAL, 6);
  });

  it('corps inconnu : lest seul (21 kg) et dit, jamais un 1RM total lu comme un lest', () => {
    const p = weekOne(history, { bodyweightKg: null });
    expect(p.loadKg).toBe(21);
    expect(p.reasons).toContain('bodyweight-unknown');
  });

  it('lest calculé négatif, ou sous le premier lest disponible : corps seul (lest 0), jamais négatif', () => {
    const light = top(0, 5);
    const p = weekOne([...ordinary(0, 5), light]);
    expect(p.headline).toBe('max-effort');
    expect(p.sets.map((s) => s.loadKg)).toEqual([0, 0, 0]);
    // 102 / (1 + 8 / 30) = 80,53 : 0,53 kg de lest, sous le premier disponible (1 kg).
    expect(weekOneLoad(102, 8, null, LOADS, BODY)).toBe(0);
  });

  it('exercice ordinaire : charge totale = charge saisie', () => {
    expect(weekOneLoad(110, 8, 2, Array.from({ length: 73 }, (_, i) => 20 + i * 2.5))).toBe(82.5);
  });
});

describe('lesté : repère et AMRAP suivant sur la charge totale (Q-175 A, D-1355)', () => {
  const max = top(20, 10);
  const history = [...ordinary(20, 10), max];

  it('repère de clôture et 1RM de la prescription : la même valeur', () => {
    expect(anchorOf(history, max.workoutId, PROG, BODY)?.e1rmKg).toBeCloseTo(TOTAL, 6);
    expect(prescribe(input({ exercise: PULL_UP, equipment: GYM, history, bodyweightKg: 80 })).estimated1rmKg).toBeCloseTo(TOTAL, 6);
  });

  it('AMRAP suivant : 85 % de 133,33 = 113,33, moins 80 = 33 kg ; rampe sur le total (C-030) : corps seul × 8, puis 10 kg × 2', () => {
    const plan = maxEffortPlanFor(history, LOADS, PROG, PULL_UP, 80);
    expect(plan?.amrap.loadKg).toBe(33);
    expect(plan?.warmup).toEqual([
      { loadKg: 0, reps: 8 },
      { loadKg: 10, reps: 2 },
    ]);
  });

  it('AMRAP suivant, corps inconnu : lest seul (22 kg), aucune rampe (C-030)', () => {
    const plan = maxEffortPlanFor(history, LOADS, PROG, PULL_UP, null);
    expect(plan?.amrap.loadKg).toBe(22);
    expect(plan?.warmup).toEqual([]);
  });

  it('AMRAP suivant sous le poids du corps (1RM 93,33) : corps seul, lest 0', () => {
    expect(maxEffortPlanFor(ordinary(0, 5), LOADS, PROG, PULL_UP, 80)).toMatchObject({ warmup: [], amrap: { loadKg: 0 } });
  });
});

/** Q-222 B (D-1408) : fiche et courbe d'un lesté en charge totale, lest équivalent ; sans pesée, aucun 1RM et la raison. */
describe('lesté : 1RM de la fiche et de la courbe (Q-222 B, D-1408)', () => {
  const NOW_ISO = input().now;
  const max = top(20, 10);
  const history = [...ordinary(20, 10), max];
  const dayOf = (iso: string) => iso.slice(0, 10) as never;

  it('corps 80 kg, lest 20 kg × 10 : 133,33 kg au total, soit 53,33 kg de lest ; même 1RM que la prescription', () => {
    const { oneRm, trend } = sheetStats(history, PULL_UP, NOW_ISO, 80);
    expect(oneRm).toMatchObject({ kind: 'value', sessions: 4 });
    if (oneRm.kind !== 'value') throw new Error('1RM');
    expect(oneRm.kg).toBeCloseTo(TOTAL, 1);
    expect(oneRm.ballastKg).toBeCloseTo(TOTAL - 80, 1);
    expect(weekOne(history).estimated1rmKg).toBeCloseTo(oneRm.kg, 6);
    expect(trend?.values).toHaveLength(4);
    expect(trend?.values[0]).toBeCloseTo(epley(100, 10), 6);
  });

  it('1RM recalé sous le poids du corps : lest équivalent 0, jamais négatif', () => {
    const { oneRm } = sheetStats([...ordinary(0, 1)], PULL_UP, NOW_ISO, 80);
    expect(oneRm.kind === 'value' ? oneRm.ballastKg : null).toBeGreaterThanOrEqual(0);
    const low = sheetStats([...ordinary(0, 1), top(0, 1), session(4, 0, [1], { maxEffort: true })], PULL_UP, NOW_ISO, 80).oneRm;
    expect(low.kind === 'value' ? low.ballastKg : null).toBeGreaterThanOrEqual(0);
  });

  it('sans pesée : aucun 1RM ni courbe, raison « bodyweight »', () => {
    expect(sheetStats(history, PULL_UP, NOW_ISO, null).oneRm).toEqual({ kind: 'none', reason: 'bodyweight' });
    expect(exerciseCurve(history, PULL_UP, dayOf, null)).toEqual({ kind: 'none', reason: 'bodyweight' });
  });

  it('courbe : 1RM en charge totale seulement (meilleure série et volume du lest seul non tracés), séance sans lest comprise', () => {
    const free = session(30, 0, [10, 10, 10]);
    const curve = exerciseCurve([free, ...history], PULL_UP, dayOf, 80);
    if (curve.kind !== 'value') throw new Error('courbe');
    expect(curve.metrics).toEqual(['e1rm']);
    expect(curve.baseKg).toBe(80);
    expect(curve.sessions[0]).toMatchObject({ workoutId: free.workoutId, excluded: null, bestSet: null, volumeKg: null });
    expect(curve.sessions[0]?.e1rmKg).toBeCloseTo(epley(80, 10), 6);
    expect(curve.sessions[1]?.records).toEqual(['e1rm']);
    expect(curve.sessions.at(-1)?.e1rmKg).toBeCloseTo(TOTAL, 1);
  });

  it('exercice ordinaire : inchangé, trois courbes, aucun lest équivalent', () => {
    const LOAD = { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] } as const;
    const plain = exerciseCurve([session(5, 75, [10])], LOAD, dayOf, 80);
    expect(plain.kind === 'value' ? [plain.metrics, plain.baseKg] : null).toEqual([['e1rm', 'bestSet', 'volume'], null]);
    expect(sheetStats([session(5, 75, [10])], LOAD, NOW_ISO, 80).oneRm).not.toHaveProperty('ballastKg');
  });
});
