import { describe, expect, it } from 'vitest';
import { daysAgo, NOW, session, SALLE_COMPLETE, BENCH, target } from '../../../tests/fixtures/training/progression';
import type { LocalDate } from '../types';
import { DEFAULT_GENERATION_CONFIG, DEFAULT_PROGRESSION_CONFIG } from './config';
import { boundedMaxEffortEstimates, maxEffortOffer, maxEffortReplaces, maxEffortSeatFree } from './maxEffort';
import { createMesocycleSpec } from './mesocycle';
import { prescribe } from './prescribe';
import { prescriptionInputOf } from './prescriptionInput';
import { nextProgramDay, programDayFor, restAdvisedBefore } from './programDay';
import type { Exercise, ExerciseSession } from './types';

/** MAX-0340 : réponses d'Ali du 02/01 (D-1438, D-1439, D-1442) et relecture de 16c62e0cc (liste illisible, D-1250). Vecteurs inventés. */
const d = (s: string): LocalDate => s as LocalDate;

describe('D-1438 : un seul test par jour', () => {
  const spec = createMesocycleSpec({ routineId: 'r', startDate: d('2026-10-05'), weeks: 5 }, DEFAULT_GENERATION_CONFIG);
  const base = { spec: spec as NonNullable<typeof spec>, today: d('2026-11-10'), config: DEFAULT_GENERATION_CONFIG, lowRecovery: false, eligibleDayIds: ['a', 'b'], doneDayIds: ['a'] };
  it('test fait aujourd’hui : le suivant attend, même récupération basse ; le lendemain : proposé', () => {
    expect(maxEffortOffer({ ...base, testedToday: true })).toEqual({ kind: 'testedToday', blockIndex: 0, dayId: 'b' });
    expect(maxEffortOffer({ ...base, testedToday: true, lowRecovery: true })).toMatchObject({ kind: 'testedToday' });
    expect(maxEffortOffer({ ...base, today: d('2026-11-11'), testedToday: false })).toEqual({ kind: 'offer', blockIndex: 0, dayId: 'b' });
  });
  it('plus aucun jour à tester : rien', () => {
    expect(maxEffortOffer({ ...base, doneDayIds: ['a', 'b'], testedToday: true })).toEqual({ kind: 'none' });
  });
});

describe('D-1439 : le test ne compte pas dans la rotation', () => {
  const days = [
    { id: 'haut', dayOrder: 0, weekday: null, exercises: [1] },
    { id: 'bas', dayOrder: 1, weekday: null, exercises: [1] },
  ];
  const test = { routineId: 'r', routineDayId: 'haut', day: d('2026-11-10'), maxEffort: true };
  const closed = [test, { routineId: 'r', routineDayId: 'bas', day: d('2026-11-07') }];
  it('sans jours fixes : la séance ordinaire du jour testé reste la prochaine ; seul un test fait : premier jour', () => {
    expect(nextProgramDay(days, closed, 'r')).toBe('haut');
    expect(programDayFor(days, closed, 'r', d('2026-11-12'))).toEqual({ kind: 'day', dayId: 'haut' });
    expect(nextProgramDay(days, [test], 'r')).toBe('haut');
  });
  it('jours fixes : inchangé, le test du jour vaut la séance du jour', () => {
    const fixed = days.map((x, i) => ({ ...x, weekday: i === 0 ? 2 : 4 }));
    expect(programDayFor(fixed, closed, 'r', d('2026-11-10'))).toMatchObject({ kind: 'done', dayId: 'haut' });
    expect(restAdvisedBefore('haut', fixed, closed, 'r', d('2026-11-10'))).toBe(false);
  });
  it('repos conseillé le jour du test et le lendemain, pour ce jour de routine seulement', () => {
    expect(restAdvisedBefore('haut', days, closed, 'r', d('2026-11-10'))).toBe(true);
    expect(restAdvisedBefore('haut', days, closed, 'r', d('2026-11-11'))).toBe(true);
    expect(restAdvisedBefore('haut', days, closed, 'r', d('2026-11-12'))).toBe(false);
    expect(restAdvisedBefore('bas', days, closed, 'r', d('2026-11-10'))).toBe(false);
    expect(restAdvisedBefore('haut', days, closed, 'autre', d('2026-11-10'))).toBe(false);
  });
});

describe('D-1442 : remplaçant d’un mouvement prévu', () => {
  const line = { exerciseId: 'incline', pattern: 'push-horizontal', kind: 'compound', metric: 'load-reps', assisted: false, avoided: false } as const;
  it('règle de D-1246 : composé chargé, non assisté, non évité, mouvement de base pas déjà testé', () => {
    expect(maxEffortReplaces(line, [])).toBe(true);
    expect(maxEffortReplaces(line, ['squat'])).toBe(true);
    expect(maxEffortReplaces(line, ['push-horizontal'])).toBe(false);
    expect(maxEffortReplaces({ ...line, kind: 'isolation' }, [])).toBe(false);
    expect(maxEffortReplaces({ ...line, metric: 'time' }, [])).toBe(false);
    expect(maxEffortReplaces({ ...line, assisted: true }, [])).toBe(false);
    expect(maxEffortReplaces({ ...line, avoided: true }, [])).toBe(false);
  });
  it('seulement avant la série au maximum d’un mouvement de la liste', () => {
    const s = (over: object) => ({ exerciseId: 'bench', setKind: 'work', position: 1, done: false, techniqueParentId: null, deletedAt: null, ...over });
    const w = (sets: object[], over: object = {}) => ({ maxEffort: true, maxEffortExercises: ['bench'], sets, ...over }) as never;
    expect(maxEffortSeatFree(w([s({ setKind: 'warmup', position: 0, done: true }), s({})]), 'bench')).toBe(true);
    expect(maxEffortSeatFree(w([s({ done: true }), s({ position: 2 })]), 'bench')).toBe(false);
    expect(maxEffortSeatFree(w([s({})], { maxEffortExercises: ['squat'] }), 'bench')).toBe(false);
    expect(maxEffortSeatFree(w([s({})], { maxEffortExercises: undefined }), 'bench')).toBe(false);
    expect(maxEffortSeatFree(w([s({})], { maxEffort: undefined }), 'bench')).toBe(false);
  });
  it('remplaçant non testable, puis retour au mouvement prévu : sa place est encore libre', () => {
    const s = (exerciseId: string, over: object = {}) => ({ exerciseId, setKind: 'work', position: 1, done: false, techniqueParentId: null, deletedAt: null, ...over });
    const w = (sets: object[], over: object = {}) => ({ maxEffort: true, maxEffortExercises: ['squat'], sets, ...over }) as never;
    expect(maxEffortSeatFree(w([s('press')]), 'press', 'squat')).toBe(true);
    expect(maxEffortSeatFree(w([s('press')]), 'press', 'row')).toBe(false);
    // Le squat est encore dans la séance, sa série au maximum faite : pas de second test.
    expect(maxEffortSeatFree(w([s('press'), s('squat', { done: true })]), 'press', 'squat')).toBe(false);
    expect(maxEffortSeatFree(w([s('press')], { maxEffort: undefined }), 'press', 'squat')).toBe(false);
  });
});

describe('liste des exercices prévus illisible (D-1250)', () => {
  const ordinary = [session(5, 60, [10, 10, 10]), session(9, 60, [10, 10, 10])];
  const unknown: ExerciseSession = { ...session(2, 65, [6]), maxEffortUnknown: true };
  const proposed = (history: readonly ExerciseSession[]) =>
    prescribe(
      prescriptionInputOf({
        exerciseId: BENCH.id,
        exercise: { ...BENCH, kind: 'compound', bodyweightFraction: null } as unknown as Exercise,
        context: { history, reference: null, profile: null, lastPositionRank: null, bodyweightKg: null },
        equipment: SALLE_COMPLETE,
        target: target(8, 10, 3),
        now: NOW,
        recovery: null,
        deload: false,
        positionRank: 1,
      }),
    );
  it('ni recalage ni référence : 1RM et proposition comme sans elle', () => {
    const read = boundedMaxEffortEstimates([unknown, ...ordinary], DEFAULT_PROGRESSION_CONFIG);
    expect(read.current1rmKg).toBe(80);
    expect(read.estimates.map((e) => e.e1rmKg)).toEqual([80, 80]);
    expect(proposed([unknown, ...ordinary]).sets).toEqual([8, 8, 8].map((reps) => ({ reps, loadKg: 62.5 })));
  });
  it('un recalage d’avant vaut encore', () => {
    const tested: ExerciseSession = { ...session(4, 65, [6]), maxEffort: true };
    expect(boundedMaxEffortEstimates([tested, ...ordinary], DEFAULT_PROGRESSION_CONFIG).current1rmKg).toBe(78);
    expect(boundedMaxEffortEstimates([unknown, tested, ...ordinary], DEFAULT_PROGRESSION_CONFIG).current1rmKg).toBe(78);
    expect(daysAgo(2) > tested.endedAt).toBe(true);
  });
});
