import { describe, expect, it } from 'vitest';
import gzclp from '../../../content/programs/gzclp-4j.json';
import ppl from '../../../content/programs/ppl-reddit-6j.json';
import wendler from '../../../content/programs/wendler-531-bbb-4j.json';
import { NOW, daysAgo, input, session, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import {
  closeExerciseMethods,
  emptyMethodState,
  gridStepUp,
  keepsMethod,
  lineMethodFromContent,
  methodPlanFor,
  methodSlotOf,
  methodStateId,
  plannedSetCount,
  isReducedSession,
  prudentStartOneRmKg,
  prescribeMethod,
  readLineMethod,
  serializeLineMethod,
  startFields,
  startState,
  wendlerRoutineWeek,
  type LineMethod,
  type MethodLineInput,
  type MethodState,
  type MethodStateLookup,
} from './methodEngine';
import { prescribe } from './prescribe';

/** PROG-0341 (ADR 0021, D-1223, D-1226, D-1230, D-1286 à D-1290) : vecteurs calculés à la main. */

const config = DEFAULT_PROGRESSION_CONFIG;
const WEEKS = wendler.progression.weeks;
const MAIN: LineMethod = { kind: 'wendler-main', cycleIncrementKg: 2.5, weeks: WEEKS };
const BBB: LineMethod = { kind: 'wendler-supplemental', tmOf: 'bench-press-barbell', percentOfTm: 0.5 };
const LINEAR: LineMethod = { kind: 'linear', incrementKg: 2.5, amrapLastSet: false, failuresBeforeDeload: 3, deloadFactor: 0.9 };
const T1: LineMethod = { kind: 'gzclp', tier: 'T1', incrementKg: 5, stages: [{ sets: 5, reps: 3 }, { sets: 6, reps: 2 }, { sets: 10, reps: 1 }], amrapLastSet: true, onLastStageFailure: { kind: 'retest-5rm', restartShare: 0.85 }, increaseAtReps: null };
const T2: LineMethod = { kind: 'gzclp', tier: 'T2', incrementKg: 2.5, stages: [{ sets: 3, reps: 10 }, { sets: 3, reps: 8 }, { sets: 3, reps: 6 }], amrapLastSet: false, onLastStageFailure: { kind: 'restart-heavier', overLastFirstStageKg: 10 }, increaseAtReps: null };
const T3: LineMethod = { kind: 'gzclp', tier: 'T3', incrementKg: null, stages: [{ sets: 3, reps: 15 }], amrapLastSet: true, onLastStageFailure: null, increaseAtReps: 25 };
const NSUNS: LineMethod = {
  kind: 'percent-sets',
  tmOf: 'squat-barbell',
  sets: [
    { percent: 0.75, reps: 5, amrap: false },
    { percent: 0.85, reps: 3, amrap: false },
    { percent: 0.95, reps: 1, amrap: true },
  ],
  progressionSet: 3,
  amrapTable: [
    { minReps: 2, incrementKg: 2.5 },
    { minReps: 4, incrementKg: 5 },
    { minReps: 6, incrementKg: 7.5 },
  ],
};

const line = (method: LineMethod, sets = 3, repMin = 5, repMax = repMin): MethodLineInput => ({ method, sets, repMin, repMax });
const lookup = (...states: MethodState[]): MethodStateLookup => (id, slot) => states.find((s) => s.exerciseId === id && s.slot === slot) ?? null;
const state = (exerciseId: string, slot: MethodState['slot'], over: Partial<MethodState> = {}): MethodState => ({ ...emptyMethodState(exerciseId, slot), ...over });
const stepUp = gridStepUp([20, 22.5, 25, 27.5, 30], config);
const opts = { routineWeek: 1, stepUp };
const done = (loadKg: number | null, reps: readonly (number | null)[]) => reps.map((r) => ({ loadKg, reps: r, done: r !== null }));
const close = (exerciseId: string, lines: readonly MethodLineInput[], work: ReturnType<typeof done>, states: MethodStateLookup, over: Partial<{ workoutId: string; routineWeek: number; reduced: boolean }> = {}) =>
  closeExerciseMethods(exerciseId, lines, work, states, { workoutId: 'w-1', routineWeek: 1, config, ...over });

describe('JSON d’une ligne à méthode (colonne method_prescription)', () => {
  it('aller-retour : la ligne relue est identique', () => {
    for (const m of [MAIN, BBB, LINEAR, T1, T2, T3, NSUNS, { kind: 'double-progression', incrementKg: 5 } as const]) expect(readLineMethod(serializeLineMethod(m))).toEqual({ method: m, unreadable: false });
  });
  it('aucune valeur : aucune méthode, sans erreur', () => {
    expect(readLineMethod(null)).toEqual({ method: null, unreadable: false });
  });
  it.each([['{cassé'], ['{"v":2,"kind":"linear"}'], ['{"v":1,"kind":"inconnue"}'], ['{"v":1,"kind":"linear","incrementKg":-1,"amrapLastSet":false,"failuresBeforeDeload":3,"deloadFactor":0.9}'], ['{"v":1,"kind":"percent-sets","tmOf":"a","sets":[{"percent":0.9,"reps":1,"amrap":false}],"progressionSet":1,"amrapTable":[]}']])('illisible : %s', (raw) => {
    expect(readLineMethod(raw)).toEqual({ method: null, unreadable: true });
  });
  it('contenu : constantes de la méthode copiées dans la ligne (5/3/1, GZCLP, PPL)', () => {
    const main = lineMethodFromContent(wendler.progression, wendler.days[0]?.exercises[0]?.prescription);
    expect(main).toEqual({ kind: 'wendler-main', cycleIncrementKg: 2.5, weeks: WEEKS });
    const t1 = lineMethodFromContent(gzclp.progression, gzclp.days[0]?.exercises[0]?.prescription);
    expect(t1).toMatchObject({ kind: 'gzclp', tier: 'T1', incrementKg: 5, onLastStageFailure: { kind: 'retest-5rm', restartShare: 0.85 } });
    expect(lineMethodFromContent(gzclp.progression, gzclp.days[0]?.exercises[2]?.prescription)).toMatchObject({ tier: 'T3', incrementKg: null, increaseAtReps: 25 });
    expect(lineMethodFromContent(ppl.progression, ppl.days[0]?.exercises[0]?.prescription)).toEqual({ kind: 'linear', incrementKg: 5, amrapLastSet: true, failuresBeforeDeload: 3, deloadFactor: 0.9 });
    // D-1291 : accessoire au cran du matériel = ligne ordinaire ; barre +2,5 kg = hausse minimale.
    expect(lineMethodFromContent(ppl.progression, ppl.days[0]?.exercises[1]?.prescription)).toBeNull();
    expect(lineMethodFromContent(ppl.progression, ppl.days[1]?.exercises[1]?.prescription)).toEqual({ kind: 'double-progression', incrementKg: 2.5 });
  });
  it('emplacement d’état : TM du mouvement nommé, palier par niveau, identifiant naturel', () => {
    expect(methodSlotOf(BBB, 'bench-press-barbell')).toEqual({ exerciseId: 'bench-press-barbell', slot: 'tm' });
    expect(methodSlotOf(NSUNS, 'front-squat-barbell')).toEqual({ exerciseId: 'squat-barbell', slot: 'tm' });
    expect(methodSlotOf(T2, 'squat-barbell')).toEqual({ exerciseId: 'squat-barbell', slot: 'T2' });
    expect(methodSlotOf({ kind: 'double-progression', incrementKg: 2.5 }, 'x')).toBeNull();
    expect(methodStateId('r1', 'squat-barbell', 'T1')).toBe('r1|T1|squat-barbell');
  });
});

describe('plan de la méthode', () => {
  it('5/3/1 semaine 2, TM 100 : 70 × 3, 80 × 3, 90 × 3+, puis 5 × 10 à 50 % (BBB)', () => {
    const plan = methodPlanFor('bench-press-barbell', [line(MAIN), line(BBB, 5, 10)], lookup(state('bench-press-barbell', 'tm', { tmKg: 100 })), { ...opts, routineWeek: 2 });
    expect(plan?.method).toBe('wendler-531');
    expect(plan?.sets.map((s) => [s.loadKg, s.reps, s.amrap])).toEqual([[70, 3, false], [80, 3, false], [90, 3, true], ...Array.from({ length: 5 }, () => [50, 10, false])]);
    expect(plan?.steps[0]).toMatchObject({ kind: 'wendler-main', week: 2, tmKg: 100 });
  });
  it('semaine 5 = semaine 1 du cycle suivant', () => {
    const plan = methodPlanFor('bench-press-barbell', [line(MAIN)], lookup(state('bench-press-barbell', 'tm', { tmKg: 100 })), { ...opts, routineWeek: 5 });
    expect(plan?.sets.map((s) => s.loadKg)).toEqual([65, 75, 85]);
  });
  it('semaine de la routine : la moins avancée des mouvements (D-1289)', () => {
    expect(wendlerRoutineWeek([state('a', 'tm', { weeksDone: 2 }), state('b', 'tm', { weeksDone: 1 })])).toBe(2);
    expect(wendlerRoutineWeek([])).toBe(1);
  });
  it('TM inconnue : séries à saisir, aucun chiffre deviné', () => {
    const plan = methodPlanFor('bench-press-barbell', [line(MAIN)], lookup(), opts);
    expect(plan?.sets.map((s) => s.loadKg)).toEqual([null, null, null]);
  });
  it('GZCLP : palier courant (6 × 2), test du 5RM (1 × 5 à saisir), T3 +1 cran attendu', () => {
    const plan = methodPlanFor('squat-barbell', [line(T1, 5, 3)], lookup(state('squat-barbell', 'T1', { loadKg: 100, stage: 1 })), opts);
    expect(plan?.sets.map((s) => [s.loadKg, s.reps, s.amrap])).toEqual([...Array.from({ length: 5 }, () => [100, 2, false]), [100, 2, true]]);
    expect(plannedSetCount(line(T1, 5, 3), state('squat-barbell', 'T1', { stage: 2 }))).toBe(10);
    // Mutant « test du 5RM : séries normales » : une série planifiée au démarrage de la séance du test.
    expect(plannedSetCount(line(T1, 5, 3), state('squat-barbell', 'T1', { stage: 2, retest: true }))).toBe(1);
    const retest = methodPlanFor('squat-barbell', [line(T1, 5, 3)], lookup(state('squat-barbell', 'T1', { loadKg: 100, stage: 2, retest: true })), opts);
    expect(retest?.sets).toEqual([{ reps: 5, loadKg: null, amrap: false }]);
    expect(retest?.steps[0]).toMatchObject({ retest: true });
    const t3 = methodPlanFor('lat-pulldown', [line(T3, 3, 15)], lookup(state('lat-pulldown', 'T3', { loadKg: 25, bump: true })), opts);
    expect(t3?.sets.map((s) => s.loadKg)).toEqual([27.5, 27.5, 27.5]);
  });
  it('nSuns : séries en % de la TM du mouvement nommé', () => {
    const plan = methodPlanFor('squat-barbell', [line(NSUNS)], lookup(state('squat-barbell', 'tm', { tmKg: 100 })), opts);
    expect(plan?.sets.map((s) => s.loadKg)).toEqual([75, 85, 95]);
  });
  it('linéaire : même charge partout ; double progression seule : aucun plan', () => {
    const plan = methodPlanFor('squat-barbell', [line(LINEAR, 5)], lookup(state('squat-barbell', 'linear', { loadKg: 60, lastAction: 'increase' })), opts);
    expect(plan?.sets.map((s) => s.loadKg)).toEqual([60, 60, 60, 60, 60]);
    expect(plan?.steps[0]).toMatchObject({ kind: 'linear', action: 'increase', incrementKg: 2.5 });
    expect(methodPlanFor('x', [line({ kind: 'double-progression', incrementKg: 2.5 })], lookup(), opts)).toBeNull();
  });
});

describe('prescription : méthode, contraintes en baisse seulement, arrondi (Q-95 A)', () => {
  const plan = (tm: number, week = 1) => methodPlanFor('bench-press-barbell', [line(MAIN)], lookup(state('bench-press-barbell', 'tm', { tmKg: tm })), { ...opts, routineWeek: week });
  it('TM 92,5, semaine 1 : 60,13 → 60 ; 69,38 → 67,5 ; 78,63 → 77,5 (barre au cran de 2,5 kg, vers le bas)', () => {
    const p = prescribeMethod(input({ target: target(1, 5) }), plan(92.5) as NonNullable<ReturnType<typeof plan>>);
    expect(p.status).toBe('prescribed');
    expect(p.headline).toBe('method');
    expect(p.sets).toEqual([{ reps: 5, loadKg: 60 }, { reps: 5, loadKg: 67.5 }, { reps: 5, loadKg: 77.5, amrap: true }]);
    expect(p.loadKg).toBe(77.5);
    expect(p.reasons).toEqual([]);
    expect(p.method?.method).toBe('wendler-531');
  });
  it('décharge : séries et charges réduites, jamais au-dessus de la méthode', () => {
    const p = prescribeMethod(input({ target: target(1, 5), deload: true, history: [session(2, 70, [5, 5, 5])] }), plan(100) as NonNullable<ReturnType<typeof plan>>);
    expect(p.headline).toBe('deload');
    expect(p.sets.length).toBeLessThan(3);
    expect(p.sets.every((s, i) => (s.loadKg ?? 0) <= ([65, 75, 85][i] ?? 0))).toBe(true);
    expect(p.reasons).toContain('deload');
  });
  it('inactivité (dernière séance il y a 30 jours) : décote sur chaque série', () => {
    const fresh = prescribeMethod(input({ target: target(1, 5), history: [session(2, 70, [5, 5, 5])] }), plan(100) as NonNullable<ReturnType<typeof plan>>);
    const idle = prescribeMethod(input({ target: target(1, 5), history: [session(30, 70, [5, 5, 5])] }), plan(100) as NonNullable<ReturnType<typeof plan>>);
    expect(fresh.sets.map((s) => s.loadKg)).toEqual([65, 75, 85]);
    expect(idle.headline).toBe('inactivity');
    expect(idle.sets.every((s, i) => (s.loadKg ?? 0) < ([65, 75, 85][i] ?? 0))).toBe(true);
  });
  it('journée rouge : facteur de récupération basse, la raison le dit', () => {
    const p = prescribeMethod(input({ target: target(1, 5), recovery: { recovery: 20, sleepHours: null, restingHrDelta: null, redDay: true } }), plan(100) as NonNullable<ReturnType<typeof plan>>);
    expect(p.reasons).toContain('recovery-red-day');
    expect(p.sets.every((s, i) => (s.loadKg ?? 0) <= ([65, 75, 85][i] ?? 0))).toBe(true);
  });
  it('TM inconnue : « à saisir », étape gardée pour le texte', () => {
    const p = prescribeMethod(input({ target: target(1, 5) }), methodPlanFor('bench-press-barbell', [line(MAIN)], lookup(), opts) as never);
    expect(p.status).toBe('to-enter');
    expect(p.sets.map((s) => s.loadKg)).toEqual([null, null, null]);
    expect(p.method?.steps[0]).toMatchObject({ kind: 'wendler-main', week: 1 });
  });
});

describe('double progression : hausse minimale publiée (D-1291)', () => {
  it('développé couché 3 × 10 à 60 kg, plage 8-10 : un cran → 62,5 ; +5 kg publiés → 65', () => {
    const history = [session(3, 60, [10, 10, 10])];
    expect(prescribe(input({ history })).loadKg).toBe(62.5);
    expect(prescribe(input({ history, minIncrementKg: 5 })).loadKg).toBe(65);
    expect(prescribe(input({ history, minIncrementKg: 2.5 })).loadKg).toBe(62.5);
  });
});

describe('clôture : état suivant depuis les séries faites', () => {
  it('linéaire réussi : +2,5 kg depuis la charge FAITE (Ali à 62,5 au lieu de 60)', () => {
    const out = close('squat-barbell', [line(LINEAR, 5)], done(62.5, [5, 5, 5, 5, 5]), lookup(state('squat-barbell', 'linear', { loadKg: 60 })));
    expect(out).toEqual([state('squat-barbell', 'linear', { loadKg: 65, failures: 0, lastAction: 'increase', lastWorkoutId: 'w-1' })]);
  });
  it('linéaire : 3e échec consécutif → −10 %', () => {
    const out = close('squat-barbell', [line(LINEAR, 5)], done(100, [5, 5, 5, 4, 3]), lookup(state('squat-barbell', 'linear', { loadKg: 100, failures: 2 })));
    expect(out[0]).toMatchObject({ loadKg: 90, failures: 0, lastAction: 'deload' });
    const hold = close('squat-barbell', [line(LINEAR, 5)], done(100, [5, 5, 5, 4, 3]), lookup(state('squat-barbell', 'linear', { loadKg: 100, failures: 1 })));
    expect(hold[0]).toMatchObject({ loadKg: 100, failures: 2, lastAction: 'hold' });
  });
  it('séance partielle (< 50 % faites), séance déjà appliquée, séance réduite : rien', () => {
    expect(close('squat-barbell', [line(LINEAR, 5)], done(100, [5, 5, null, null, null]), lookup(state('squat-barbell', 'linear', { loadKg: 100 })))).toEqual([]);
    expect(close('squat-barbell', [line(LINEAR, 5)], done(100, [5, 5, 5, 5, 5]), lookup(state('squat-barbell', 'linear', { loadKg: 100, lastWorkoutId: 'w-1' })))).toEqual([]);
    expect(close('squat-barbell', [line(LINEAR, 5)], done(100, [5, 5, 5, 5, 5]), lookup(state('squat-barbell', 'linear', { loadKg: 100 })), { reduced: true })).toEqual([]);
  });
  it('état absent : créé depuis la charge faite (charge de départ laissée vide)', () => {
    const out = close('squat-barbell', [line(LINEAR, 5)], done(40, [5, 5, 5, 5, 5]), lookup());
    expect(out[0]).toMatchObject({ exerciseId: 'squat-barbell', slot: 'linear', loadKg: 42.5 });
  });
  it('GZCLP T1 : échec au palier 1 → palier 2 même charge ; échec au dernier → test du 5RM ; test 5 × 100 kg → reprise 85 kg', () => {
    const s = (over: Partial<MethodState>) => lookup(state('squat-barbell', 'T1', { loadKg: 100, ...over }));
    expect(close('squat-barbell', [line(T1, 5, 3)], done(100, [3, 3, 3, 3, 2]), s({ stage: 0 }))[0]).toMatchObject({ stage: 1, loadKg: 100, lastAction: 'next-stage' });
    expect(close('squat-barbell', [line(T1, 5, 3)], done(100, [3, 3, 3, 3, 5]), s({ stage: 0 }))[0]).toMatchObject({ stage: 0, loadKg: 105, lastAction: 'increase' });
    const last = close('squat-barbell', [line(T1, 5, 3)], done(100, [1, 1, 1, 1, 1, 1, 1, 1, 0, 0]), s({ stage: 2 }))[0];
    expect(last).toMatchObject({ stage: 2, retest: true, lastAction: 'retest-5rm' });
    const test = close('squat-barbell', [line(T1, 5, 3)], [{ loadKg: 80, reps: 5, done: true }, { loadKg: 100, reps: 5, done: true }, { loadKg: 105, reps: 3, done: true }], s({ stage: 2, retest: true }));
    expect(test[0]).toMatchObject({ stage: 0, loadKg: 85, retest: false, lastAction: 'restart' });
  });
  it('GZCLP T2 : échec au dernier palier → palier 1 à la dernière charge du palier 1 + 10 kg', () => {
    const out = close('bench-press-barbell', [line(T2, 3, 10)], done(60, [6, 6, 4]), lookup(state('bench-press-barbell', 'T2', { loadKg: 60, stage: 2, anchorKg: 55 })));
    expect(out[0]).toMatchObject({ stage: 0, loadKg: 65, lastAction: 'restart' });
  });
  it('GZCLP T3 : 25 reps à la dernière série → +1 cran à la prochaine séance ; sinon maintien', () => {
    expect(close('lat-pulldown', [line(T3, 3, 15)], done(25, [15, 15, 25]), lookup())[0]).toMatchObject({ loadKg: 25, bump: true, lastAction: 'increase' });
    expect(close('lat-pulldown', [line(T3, 3, 15)], done(25, [15, 15, 24]), lookup())[0]).toMatchObject({ loadKg: 25, bump: false, lastAction: 'hold' });
  });
  it('5/3/1 : la semaine avance aux séances faites ; un mouvement en avance attend ; fin de cycle → TM + 2,5', () => {
    const bbb = [line(MAIN), line(BBB, 5, 10)];
    const work = [...done(70, [5, 5, 8]), ...done(50, [10, 10, 10, 10, 10])];
    expect(close('bench-press-barbell', bbb, work, lookup(state('bench-press-barbell', 'tm', { tmKg: 100, weeksDone: 0 })))[0]).toMatchObject({ weeksDone: 1, tmKg: 100, lastAction: 'week' });
    expect(close('bench-press-barbell', bbb, work, lookup(state('bench-press-barbell', 'tm', { tmKg: 100, weeksDone: 1 })))).toEqual([]);
    expect(close('bench-press-barbell', bbb, work, lookup(state('bench-press-barbell', 'tm', { tmKg: 100, weeksDone: 3 })), { routineWeek: 4 })[0]).toMatchObject({ weeksDone: 4, tmKg: 102.5, lastAction: 'cycle' });
  });
  it('nSuns : 5 reps à la série 1+ → TM + 5 kg ; 1 rep → +0', () => {
    expect(close('squat-barbell', [line(NSUNS)], done(90, [5, 3, 5]), lookup(state('squat-barbell', 'tm', { tmKg: 100 })))[0]).toMatchObject({ tmKg: 105, lastAction: 'increase' });
    expect(close('squat-barbell', [line(NSUNS)], done(90, [5, 3, 1]), lookup(state('squat-barbell', 'tm', { tmKg: 100 })))[0]).toMatchObject({ tmKg: 100, lastAction: 'hold' });
  });
});

describe('charges de départ (D-1226, D-1286)', () => {
  it('1RM estimé 100 : TM 90 ; T1 72,86 et T2 55,71 (5RM 85,71) ; linéaire 77,14 ; T3 sans champ ; un champ par état', () => {
    const lines = [
      { exerciseId: 'bench-press-barbell', method: MAIN },
      { exerciseId: 'bench-press-barbell', method: BBB },
      { exerciseId: 'squat-barbell', method: T1 },
      { exerciseId: 'squat-barbell', method: T2 },
      { exerciseId: 'lat-pulldown', method: T3 },
      { exerciseId: 'deadlift-barbell', method: LINEAR },
      { exerciseId: 'row-barbell', method: { kind: 'double-progression', incrementKg: 2.5 } as const },
    ];
    const fields = startFields(lines, (id) => (id === 'deadlift-barbell' ? null : 100), { trainingMax: 0.9 });
    expect(fields).toEqual([
      { exerciseId: 'bench-press-barbell', slot: 'tm', kind: 'tm', suggestedKg: 90 },
      { exerciseId: 'squat-barbell', slot: 'T1', kind: 'load', suggestedKg: 72.86 },
      { exerciseId: 'squat-barbell', slot: 'T2', kind: 'load', suggestedKg: 55.71 },
      { exerciseId: 'deadlift-barbell', slot: 'linear', kind: 'load', suggestedKg: null },
    ]);
  });
  it('état de départ : TM ou charge ; champ vide ou nul : aucun état', () => {
    expect(startState({ exerciseId: 'a', slot: 'tm' }, 92.5)).toMatchObject({ tmKg: 92.5, loadKg: null, lastAction: 'start' });
    expect(startState({ exerciseId: 'a', slot: 'T1' }, 60)).toMatchObject({ tmKg: null, loadKg: 60 });
    expect(startState({ exerciseId: 'a', slot: 'T1' }, null)).toBeNull();
    expect(startState({ exerciseId: 'a', slot: 'T1' }, 0)).toBeNull();
  });
});

describe('ligne modifiée (Q-134 A, D-1290)', () => {
  it('garde la méthode si l’exercice reste à charge ; sinon double progression', () => {
    expect(keepsMethod({ metric: 'load-reps' })).toBe(true);
    expect(keepsMethod({ metric: 'bodyweight-reps' })).toBe(false);
    expect(keepsMethod({ metric: 'load-reps', assisted: true })).toBe(false);
    expect(keepsMethod(undefined)).toBe(false);
  });
});

it('déterminisme : même entrée → même prescription', () => {
  const plan = methodPlanFor('squat-barbell', [line(NSUNS)], lookup(state('squat-barbell', 'tm', { tmKg: 117.5 })), opts) as never;
  const a = prescribeMethod(input({ now: NOW, history: [session(3, 90, [5])], target: target(1, 5) }), plan);
  const b = prescribeMethod(input({ now: NOW, history: [session(3, 90, [5])], target: target(1, 5) }), plan);
  expect(a).toEqual(b);
  expect(daysAgo(0)).toBe(NOW);
});
describe('PROG-0341, relecture (point 3) : séance allégée calculée à la clôture depuis les contraintes actives', () => {
  const base = { lastWorkedAt: '2026-12-14T08:00:00.000Z', now: '2026-12-16T08:00:00.000Z', utcOffsetMinutes: 0, deload: false, recovery: null, config };
  it('séance ordinaire : non allégée', () => expect(isReducedSession(base)).toBe(false));
  it('décharge active (cycle) : allégée', () => expect(isReducedSession({ ...base, deload: true })).toBe(true));
  it('inactivité (30 jours) : allégée', () => expect(isReducedSession({ ...base, lastWorkedAt: '2026-11-16T08:00:00.000Z' })).toBe(true));
  it('journée rouge acceptée (récupération basse) : allégée', () => expect(isReducedSession({ ...base, recovery: { recovery: 20, sleepHours: null, restingHrDelta: null, redDay: true } })).toBe(true));
  it('aucune séance passée : non allégée (pas d’inactivité comptée)', () => expect(isReducedSession({ ...base, lastWorkedAt: null })).toBe(false));
});
describe('PROG-0341, Q-146 A (D-1320) : départ prudent du § 11.3 sans historique (standards × niveau × 0,9)', () => {
  const squat = { strengthStandardKey: 'back-squat', metric: 'load-reps' as const, equipment: ['barbell'] };
  it('homme débutant de 80 kg : 54 × 0,9 = 48,6 kg', () => expect(prudentStartOneRmKg(squat, { sex: 'male', bodyweightKg: 80, experience: 'beginner' })).toBeCloseTo(48.6, 6));
  it('intermédiaire : seuil Intermédiaire (108) × 0,9 = 97,2 kg', () => expect(prudentStartOneRmKg(squat, { sex: 'male', bodyweightKg: 80, experience: 'intermediate' })).toBeCloseTo(97.2, 6));
  it('poids de corps : (poids / 80)^(2/3) ; 120 kg → 48,6 × 1,5^(2/3)', () => expect(prudentStartOneRmKg(squat, { sex: 'male', bodyweightKg: 120, experience: 'beginner' })).toBeCloseTo(48.6 * Math.cbrt(1.5 * 1.5), 6));
  it('sexe, poids ou niveau inconnus : le plus prudent (seuils femme, 80 kg, débutant) : 40,5 × 0,9 = 36,45 kg', () => expect(prudentStartOneRmKg(squat, { sex: null, bodyweightKg: null, experience: null })).toBeCloseTo(36.45, 6));
  it('exercice sans standard ou à charge totale (tractions) : aucun départ calculé', () => {
    expect(prudentStartOneRmKg({ ...squat, strengthStandardKey: null }, { sex: 'male', bodyweightKg: 80, experience: 'beginner' })).toBeNull();
    expect(prudentStartOneRmKg({ ...squat, strengthStandardKey: 'pull-up' }, { sex: 'male', bodyweightKg: 80, experience: 'beginner' })).toBeNull();
  });
});

describe('PROG-0341, Q-167 B (D-1345) : 5/3/1, pas de hausse de la TM si une série « + » du cycle reste sous son minimum', () => {
  const SQUAT: LineMethod = { kind: 'wendler-main', cycleIncrementKg: 5, weeks: WEEKS };
  const tm = (over: Partial<MethodState>) => lookup(state('squat-barbell', 'tm', { tmKg: 100, ...over }));
  it('exemple d’Ali : TM 100, 0 répétition à 95 % × 1+ en semaine 3 → la TM reste 100 en fin de cycle', () => {
    const week3 = close('squat-barbell', [line(SQUAT)], done(95, [5, 3, 0]), tm({ weeksDone: 2 }), { routineWeek: 3 })[0] as MethodState;
    expect(week3).toMatchObject({ weeksDone: 3, tmKg: 100, lastAction: 'week' });
    const week4 = close('squat-barbell', [line(SQUAT)], done(60, [5, 5, 5]), lookup(week3), { workoutId: 'w-2', routineWeek: 4 })[0];
    expect(week4).toMatchObject({ weeksDone: 4, tmKg: 100, failures: 0, lastAction: 'hold' });
  });
  it('série « + » manquée en semaine 1 (4 sur 5+), les autres atteintes → pas de hausse ; compteur remis à zéro au cycle suivant', () => {
    let s = close('squat-barbell', [line(SQUAT)], done(85, [5, 5, 4]), tm({ weeksDone: 0 }), { routineWeek: 1 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(90, [3, 3, 6]), lookup(s), { workoutId: 'w-2', routineWeek: 2 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(95, [5, 3, 2]), lookup(s), { workoutId: 'w-3', routineWeek: 3 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(60, [5, 5, 5]), lookup(s), { workoutId: 'w-4', routineWeek: 4 })[0] as MethodState;
    expect(s).toMatchObject({ weeksDone: 4, tmKg: 100, failures: 0, lastAction: 'hold' });
  });
  it('séries « + » atteintes ou dépassées tout le cycle → hausse habituelle (100 → 105)', () => {
    let s = close('squat-barbell', [line(SQUAT)], done(85, [5, 5, 5]), tm({ weeksDone: 0 }), { routineWeek: 1 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(90, [3, 3, 3]), lookup(s), { workoutId: 'w-2', routineWeek: 2 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(95, [5, 3, 1]), lookup(s), { workoutId: 'w-3', routineWeek: 3 })[0] as MethodState;
    s = close('squat-barbell', [line(SQUAT)], done(60, [5, 5, 5]), lookup(s), { workoutId: 'w-4', routineWeek: 4 })[0] as MethodState;
    expect(s).toMatchObject({ weeksDone: 4, tmKg: 105, failures: 0, lastAction: 'cycle' });
  });
});

describe('PROG-0341, Q-167 B (D-1345), relecture à froid : séance réduite, entrée de cycle, séries principales seules', () => {
  const SQUAT: LineMethod = { kind: 'wendler-main', cycleIncrementKg: 5, weeks: WEEKS };
  it('séance réduite en semaine 3 (la 1+ retirée) : aucune série « + » manquée (D-1304), la semaine avance, fin de cycle à 105', () => {
    const week3 = close('squat-barbell', [line(SQUAT)], done(95, [5, 3]), lookup(state('squat-barbell', 'tm', { tmKg: 100, weeksDone: 2 })), { routineWeek: 3, reduced: true })[0] as MethodState;
    expect(week3).toMatchObject({ weeksDone: 3, tmKg: 100, failures: 0, lastAction: 'week' });
    const week4 = close('squat-barbell', [line(SQUAT)], done(60, [5, 5, 5]), lookup(week3), { workoutId: 'w-2', routineWeek: 4 })[0];
    expect(week4).toMatchObject({ weeksDone: 4, tmKg: 105, lastAction: 'cycle' });
  });
  it('entrée d’un cycle : compteur remis à zéro même si un appareil en 0.34.4 l’a laissé (failures 1, semaine 1 atteinte → 0)', () => {
    const out = close('squat-barbell', [line(SQUAT)], done(85, [5, 5, 5]), lookup(state('squat-barbell', 'tm', { tmKg: 100, weeksDone: 4, failures: 1 })), { routineWeek: 5 })[0];
    expect(out).toMatchObject({ weeksDone: 5, tmKg: 100, failures: 0, lastAction: 'week' });
  });
  it('série principale supprimée : une série BBB à 10 répétitions ne compte pas comme la « + » (85 × 4 sur 5+ → manquée)', () => {
    const work = [...done(75, [5]), ...done(85, [4]), ...done(50, [10, 10, 10, 10, 10])];
    const out = close('bench-press-barbell', [line(MAIN), line(BBB, 5, 10)], work, lookup(state('bench-press-barbell', 'tm', { tmKg: 100, weeksDone: 0 })))[0];
    expect(out).toMatchObject({ weeksDone: 1, tmKg: 100, failures: 1, lastAction: 'week' });
  });
});
