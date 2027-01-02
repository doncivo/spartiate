import { describe, expect, it } from 'vitest';
import { day, ROUTINE_ID, START } from '../../../tests/fixtures/training/mesocycle';
import { NOW, input, session, set, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_GENERATION_CONFIG as GEN, DEFAULT_PROGRESSION_CONFIG as PROG } from './config';
import { analyzeHistory } from './estimate1rm';
import { exerciseCurve } from './exerciseCurve';
import { sheetStats } from './exerciseSheet';
import { recalibrationOf } from './maxEffort';
import { createMesocycleSpec, weekOneRir, type MesocycleSpec } from './mesocycle';
import { prescribe } from './prescribe';
import { strengthScore, type ReferenceLift } from './strengthScore';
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
  it('RIR de la semaine 1 du cycle, quelle que soit la semaine ; cycle fini, clos, absent ou illisible : la même réserve (D-1446)', () => {
    expect([4, 5, 6, 'unlimited' as const].map((w) => weekOneRir(spec(w), GEN))).toEqual([3, 3, 3, 3]);
    expect(weekOneRir({ ...spec(5), status: 'completed', outcome: 'repeat', endedOn: day(36) }, GEN)).toBe(3);
    expect(weekOneRir({ ...spec(5), startDate: 'illisible' as never }, GEN)).toBe(3);
    expect(weekOneRir(null, GEN)).toBe(3);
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

/** D-1434 (Q-244 B), D-1445 (Q-258 B) : exercice sauté ou à peine fait après le test ; le recalage vaut jusqu'à une séance à moitié faite au moins. */
describe('exercice sauté après le test (D-1434, D-1445)', () => {
  const LIFT: readonly ReferenceLift[] = [{ key: 'bench', groups: ['chest'], totalLoad: false }];
  const strengthKg = (history: readonly ExerciseSession[]) =>
    strengthScore({ sex: 'male', weighIns: [{ date: '2026-10-01' as never, kg: 80 }], lifts: LIFT, thresholds: { bench: { male: [40, 60, 80, 100, 120], female: [20, 30, 40, 50, 60] } }, exercises: [{ id: 'bench', nameFr: 'Développé couché', key: 'bench', history }] }).lifts[0]?.e1rmKg;
  const todo = [0, 1, 2].map((position) => set(75, null, { done: false, position }));
  const skipped = (): ExerciseSession => ({ ...session(3, 75, []), sets: todo });
  const warmupOnly = (): ExerciseSession => ({ ...session(3, 75, []), sets: [set(40, 8, { setKind: 'warmup', position: 0 }), ...todo.map((s) => ({ ...s, position: s.position + 1 }))] });
  it.each([['aucune série faite', skipped], ['échauffement seul', warmupOnly]] as const)('%s : 110 partout et 75 kg × 10', (_, skip) => {
    const history = [...tested(), skip()];
    const sheet = sheetStats(history, LOAD, NOW).oneRm;
    expect(sheet.kind === 'value' ? sheet.kg : null).toBe(110);
    expect(strengthKg(history)).toBe(110);
    const curve = exerciseCurve(history, LOAD, (iso) => iso.slice(0, 10) as never);
    expect(curve.kind === 'value' ? curve.sessions.map((s) => s.e1rmKg).filter((kg) => kg !== null).at(-1) : null).toBe(110);
    expect(prescribe(input({ history, target: target(8, 10), weekOneRir: 3 }))).toMatchObject({ headline: 'max-effort', estimated1rmKg: 110, loadKg: 75, sets: [{ reps: 10 }, { reps: 10 }, { reps: 10 }] });
  });
  // Exemple d'Ali (Q-258) : 1RM 100, test 85 kg × 2 borné à 90,67 ; séance suivante à 60 kg × 10.
  const low = (): ExerciseSession[] => [...base(), session(5, 85, [2], { maxEffort: true })];
  const partly = (done: number, planned: number): ExerciseSession => ({ ...session(3, 60, []), sets: Array.from({ length: planned }, (_, position) => (position < done ? set(60, 10, { position }) : set(60, null, { done: false, position }))) });
  const after = (done: number, planned: number) => {
    const history = [...low(), partly(done, planned)];
    const p = prescribe(input({ history, target: target(8, 10), weekOneRir: 3 }));
    const sheet = sheetStats(history, LOAD, NOW).oneRm;
    return { headline: p.headline, loadKg: p.loadKg, reps: p.sets.map((s) => s.reps), sheetKg: sheet.kind === 'value' ? Math.round(sheet.kg * 10) / 10 : null };
  };
  it('moins de la moitié des séries faites (1 sur 3, 1 sur 4) : la charge du test reste, 62,5 kg × 10 et 90,7 kg sur la fiche', () => {
    expect(after(1, 3)).toEqual({ headline: 'max-effort', loadKg: 62.5, reps: [10, 10, 10], sheetKg: 90.7 });
    expect(after(1, 4)).toEqual({ headline: 'max-effort', loadKg: 62.5, reps: [10, 10, 10], sheetKg: 90.7 });
  });
  it('la moitié au moins (2 sur 3, 2 sur 4) : la séance remplace le recalage, 60 kg devient la référence', () => {
    expect(after(2, 3)).toEqual({ headline: 'rep-ladder', loadKg: 60, reps: [10, 10, 9], sheetKg: 86.5 });
    expect(after(2, 4)).toEqual({ headline: 'rep-ladder', loadKg: 60, reps: [10, 10, 9], sheetKg: 86.5 });
  });
  it('second test après une séance à peine faite : borné à partir de 90,7 (au plus 99,7), pas de la moyenne', () => {
    const p = prescribe(input({ history: [...low(), partly(1, 3), session(2, 95, [10], { maxEffort: true })], target: target(8, 10) }));
    expect(p.estimated1rmKg).toBeCloseTo(99.733, 2);
  });
  it('second test après un exercice sauté : borné à partir de 110 (121), pas de la moyenne', () => {
    expect(prescribe(input({ history: [...tested(), skipped(), session(2, 95, [10], { maxEffort: true })], target: target(8, 10) })).estimated1rmKg).toBe(121);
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
