import { describe, expect, it } from 'vitest';
import { day, ROUTINE_ID, START } from '../../../tests/fixtures/training/mesocycle';
import { NOW, input, session, set, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_GENERATION_CONFIG as GEN, DEFAULT_PROGRESSION_CONFIG as PROG } from './config';
import { analyzeHistory } from './estimate1rm';
import { exerciseCurve } from './exerciseCurve';
import { sheetStats } from './exerciseSheet';
import { recalibrationOf } from './maxEffort';
import { createMesocycleSpec, mesocycleState, weekOneRir, type MesocycleSpec } from './mesocycle';
import { prescribe } from './prescribe';
import type { ExerciseSession, HistorySet } from './types';

/** MAX-0340, relectures de 4887f08ba : RIR de la semaine 1 recalée, test raté puis séries ajoutées (D-1248). Valeurs inventées, 1RM d'avant 100. */
const LOAD = { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] } as const;
const base = (): ExerciseSession[] => [session(20, 75, [10, 10, 10]), session(15, 75, [10, 10, 10]), session(10, 75, [10, 10, 10])];
const tested = (): ExerciseSession[] => [...base(), session(5, 85, [10], { maxEffort: true })];
const spec = (weeks: number | 'unlimited'): MesocycleSpec => {
  const s = createMesocycleSpec({ routineId: ROUTINE_ID, startDate: START, weeks }, GEN);
  if (s === null) throw new Error('spec');
  return s;
};

describe('RIR de la semaine 1 après un recalage (D-1248)', () => {
  it('semaine 1 de travail : RIR du cycle ; autres semaines, décharge, cycle fini ou illisible : aucun', () => {
    const at = (weeks: number | 'unlimited', n: number) => weekOneRir(mesocycleState(spec(weeks), day(n), GEN), 'compound');
    expect([4, 5, 6].map((w) => at(w, 0))).toEqual([3, 3, 3]);
    expect(at(5, 6)).toBe(3);
    expect(at(5, 7)).toBeNull();
    expect(at(5, 34)).toBeNull();
    expect(at(5, 35)).toBeNull();
    expect(at('unlimited', 0)).toBe(3);
    expect(weekOneRir(mesocycleState(spec(5), 'illisible' as never, GEN), 'compound')).toBeNull();
  });

  it('1RM 110, plage 8-10, RIR 3 : 75 kg × 10 (82,5 sans RIR) ; l’objectif dit est ce RIR', () => {
    const p = prescribe(input({ history: tested(), target: target(8, 10), weekOneRir: 3 }));
    expect(p.headline).toBe('max-effort');
    expect(p.sets).toEqual(Array.from({ length: 3 }, () => ({ reps: 10, loadKg: 75 })));
    expect(p.rirTarget).toBe(3);
  });

  it('RIR lié à une séance proposée : il l’emporte', () => {
    expect(prescribe(input({ history: tested(), target: { ...target(8, 10), rir: 2 }, weekOneRir: 3 }))).toMatchObject({ loadKg: 77.5, rirTarget: 2 });
  });

  it('aucun effet hors recalage : séance ordinaire, décharge, décision, historique vide : même prescription', () => {
    const cases = [
      { history: base() },
      { history: base(), deload: true },
      { history: [...tested(), session(2, 75, [10, 10, 10])] },
      { history: [] },
      { history: base(), lastDecision: { decidedAt: NOW, accepted: false, loadKg: 70, reps: [10, 10, 10] } },
    ];
    for (const over of cases) expect(prescribe(input({ ...over, weekOneRir: 3 }))).toEqual(prescribe(input(over)));
  });
});

describe('test raté ou non validé, puis séries ajoutées : rien ne change (D-1248)', () => {
  const withSets = (sets: readonly HistorySet[]): ExerciseSession => ({ ...session(5, 85, [], { maxEffort: true }), sets });
  const missed = set(85, null, { done: false, position: 0 });
  const zero = set(85, 0, { position: 0 });
  const cases: readonly (readonly [string, ExerciseSession])[] = [
    ['non validé, 70 × 5 ajouté', withSets([missed, set(70, 5, { position: 1 })])],
    ['non validé, 100 × 10 ajouté', withSets([missed, set(100, 10, { position: 1 })])],
    ['non validé, trois séries ajoutées', withSets([missed, ...[1, 2, 3].map((position) => set(70, 5, { position }))])],
    ['0 répétition, 100 × 10 ajouté', withSets([zero, set(100, 10, { position: 1 })])],
  ];
  it.each(cases)('%s : 1RM, courbe, charge suivante et résumé inchangés', (_, max) => {
    const history = [...base(), max];
    const before = sheetStats(base(), LOAD, NOW);
    const after = sheetStats(history, LOAD, NOW);
    expect(after.oneRm).toEqual(before.oneRm);
    expect(after.trend).toEqual(before.trend);
    const next = prescribe(input({ history, target: target(8, 10), weekOneRir: 3 }));
    expect(next).toMatchObject({ estimated1rmKg: 100, loadKg: 77.5, headline: 'increase' });
    expect(recalibrationOf(history, max.workoutId, PROG)).toBeNull();
    const curve = exerciseCurve(history, LOAD, (iso) => iso.slice(0, 10) as never);
    expect(curve.kind === 'value' ? curve.sessions.at(-1)?.e1rmKg : 'absente').toBeNull();
  });

  it('une série ajoutée après un test raté ne confirme jamais une charge aberrante antérieure', () => {
    const odd = session(8, 150, [10]);
    const failed = withSets([missed, set(150, 10, { position: 1 })]);
    expect(analyzeHistory([...base(), odd, failed], PROG).unconfirmed.map((r) => r.workoutId)).toContain(odd.workoutId);
  });

  it('test réussi puis séries ajoutées : le recalage reste celui du test', () => {
    const max = withSets([set(85, 10, { position: 0 }), set(70, 5, { position: 1 })]);
    expect(analyzeHistory([...base(), max], PROG).estimates[0]).toMatchObject({ workoutId: max.workoutId, e1rmKg: 110 });
  });
});
