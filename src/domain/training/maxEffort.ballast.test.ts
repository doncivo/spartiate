import { describe, expect, it } from 'vitest';
import { SALLE_COMPLETE, input, session, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as PROG } from './config';
import { epley } from './estimate1rm';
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
const weekOne = (history: readonly ExerciseSession[], anchor: { e1rmKg: number; workoutId: string }, over: Partial<PrescribeInput> = {}) =>
  prescribe(input({ exercise: PULL_UP, equipment: GYM, history, target: target(6, 8), bodyweightKg: 80, maxEffortAnchor: anchor, ...over }));

describe('lesté : semaine 1 sur la charge totale (Q-175 A, D-1355)', () => {
  const max = top(20, 10);
  const history = [...ordinary(20, 10), max];

  it('corps 80 kg, lest 20 kg × 10, cible 8 : 25 kg de lest (et non 21), 1RM total dans la phrase et la prescription', () => {
    const p = weekOne(history, { e1rmKg: TOTAL, workoutId: max.workoutId });
    expect(p.headline).toBe('max-effort');
    expect(p.sets).toEqual(Array.from({ length: 3 }, () => ({ reps: 8, loadKg: 25 })));
    expect(p.reference?.e1rmKg).toBeCloseTo(TOTAL, 6);
    expect(p.estimated1rmKg).toBeCloseTo(TOTAL, 6);
  });

  it('repère enregistré sur le lest seul (corps inconnu à la clôture), corps connu depuis : relu sur le total, 25 kg', () => {
    const p = weekOne(history, { e1rmKg: 26.67, workoutId: max.workoutId });
    expect(p.loadKg).toBe(25);
    expect(p.reference?.e1rmKg).toBeCloseTo(TOTAL, 6);
  });

  it('corps inconnu : lest seul (21 kg) et dit, jamais le repère total lu comme un lest', () => {
    const p = weekOne(history, { e1rmKg: TOTAL, workoutId: max.workoutId }, { bodyweightKg: null });
    expect(p.loadKg).toBe(21);
    expect(p.reasons).toContain('bodyweight-unknown');
  });

  it('lest calculé négatif, ou sous le premier lest disponible : corps seul (lest 0), jamais négatif', () => {
    const light = top(0, 5);
    const p = weekOne([...ordinary(0, 5), light], { e1rmKg: 93.33, workoutId: light.workoutId });
    expect(p.headline).toBe('max-effort');
    expect(p.sets.map((s) => s.loadKg)).toEqual([0, 0, 0]);
    // 102 / (1 + 8 / 30) = 80,53 : 0,53 kg de lest, sous le premier disponible (1 kg).
    expect(weekOneLoad(102, 8, null, LOADS, BODY)).toBe(0);
  });

  it('exercice ordinaire : le repère enregistré est lu tel quel', () => {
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
