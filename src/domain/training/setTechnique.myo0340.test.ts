import { describe, expect, it } from 'vitest';
import { input, session, set as hset, target } from '../../../tests/fixtures/training/progression';
import { setRow, workoutRow } from '../../../tests/fixtures/training/workout';
import type { LocalDate } from '../types';
import { personalRecords, summarizeWorkout, tonnageKg } from './closure';
import { analyzeHistory, isEligibleSet } from './estimate1rm';
import { exerciseCurve } from './exerciseCurve';
import { sheetStats } from './exerciseSheet';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { setKindChoiceOf, setKindPatch } from './failureSet';
import { prescribe } from './prescribe';
import { weeklyMuscleVolume, type ProgressWorkout } from './progressStats';
import { planFromPastWorkout, validateSetBounds, type WorkoutSet, type WorkoutWithSets } from './session';
import { MINI_REST_SEC, engineSession, isMiniSet, miniSetsOf, isTechniqueLead, liftedReps, sidedEntry, techniqueRestSeconds, tracksSides } from './setTechnique';
import type { EmbeddedExercise, ExerciseSession } from './types';

/**
 * MYO-0340 (BL-223, D-1051 ; réponses d'Ali D-1216 à D-1222 ; forme D-1170, moteur D-1171, copie D-1172) : myo-reps, rest-pause et
 * gauche/droite. Vecteurs inventés, calculés à la main.
 */

const LEAD = 'a0000000-0000-4000-8000-000000000001';
const set = (index: number, over: Partial<WorkoutSet> = {}): WorkoutSet => setRow(index, { done: true, reps: 8, loadKg: 60, ...over });
const lead = (index: number, over: Partial<WorkoutSet> = {}): WorkoutSet => set(index, { id: LEAD, technique: 'myo', reps: 12, ...over });
const mini = (index: number, over: Partial<WorkoutSet> = {}): WorkoutSet => set(index, { technique: 'myo', techniqueParentId: LEAD, reps: 4, ...over });
const workout = (sets: WorkoutSet[]): WorkoutWithSets => ({ ...workoutRow({ endedAt: '2026-11-02T18:00:00.000Z' as never }), sets });

describe('séries myo-reps et rest-pause : forme (D-1170, D-1216)', () => {
  it('activation (ou initiale) = technique sans parent ; mini-série = parent renseigné ; série d’avant : ni l’une ni l’autre', () => {
    expect([isTechniqueLead(lead(0)), isMiniSet(lead(0))]).toEqual([true, false]);
    expect([isTechniqueLead(mini(1)), isMiniSet(mini(1))]).toEqual([false, true]);
    expect([isTechniqueLead(set(2)), isMiniSet(set(2))]).toEqual([false, false]);
  });

  it('sélecteur : Myo-reps et Rest-pause sont des séries de travail avec une technique ; en sortir efface la technique', () => {
    expect(setKindChoiceOf(lead(0))).toBe('myo');
    expect(setKindChoiceOf(lead(0, { technique: 'rest_pause' }))).toBe('rest_pause');
    expect(setKindPatch('myo', set(0))).toEqual({ setKind: 'work', technique: 'myo' });
    expect(setKindPatch('rest_pause', set(0, { rir: 0 }))).toEqual({ setKind: 'work', rir: null, technique: 'rest_pause' });
    expect(setKindPatch('work', lead(0))).toEqual({ setKind: 'work', technique: null });
    expect(setKindPatch('drop', set(0))).toEqual({ setKind: 'drop' });
  });
});

describe('repos entre mini-séries (D-1217, Q-MYO-2 A)', () => {
  const sets = [lead(0), mini(1, { done: false }), mini(2, { done: false })];
  it('20 s en myo-reps comme en rest-pause (D-1347) après l’activation et entre deux mini-séries ; après la dernière : repos normal (null)', () => {
    expect(MINI_REST_SEC).toEqual({ myo: 20, rest_pause: 20 }); // D-1347 (Q-169 B) amende D-1217
    expect(techniqueRestSeconds(sets, LEAD)).toBe(20);
    expect(techniqueRestSeconds(sets, setRow(1).id)).toBe(20);
    expect(techniqueRestSeconds(sets, setRow(2).id)).toBeNull();
    const rp = sets.map((s) => ({ ...s, technique: 'rest_pause' as const }));
    expect(techniqueRestSeconds(rp, LEAD)).toBe(20);
    expect(techniqueRestSeconds([set(0)], setRow(0).id)).toBeNull();
  });
});

describe('1RM, records, kg soulevés, volume (D-1218, D-1219)', () => {
  it('1RM : l’activation compte comme une série normale, une mini-série jamais', () => {
    expect(isEligibleSet(hset(60, 12, { technique: 'myo' }))).toBe(true);
    expect(isEligibleSet(hset(60, 4, { technique: 'myo', techniqueParentId: LEAD }))).toBe(false);
  });

  it('records : une mini-série n’établit aucun record ; l’activation, oui', () => {
    const past = [set(0, { id: 'p1', workoutId: 'old', loadKg: 60, reps: 10 })];
    expect(personalRecords([lead(0, { loadKg: 60, reps: 8 }), mini(1, { loadKg: 70, reps: 3 })], past)).toEqual([]);
    expect(personalRecords([lead(0, { loadKg: 62.5, reps: 8 })], past).map((r) => [r.kind, r.value])).toEqual([['load', 62.5]]);
  });

  it('kg soulevés : activation et mini-séries comptent toutes (60 × (12 + 4 + 4 + 3) = 1 380)', () => {
    expect(tonnageKg([lead(0), mini(1), mini(2), mini(3, { reps: 3 })])).toBe(1380);
  });

  it('volume (D-1353, amende D-1342) : activation 1 + ⅔ par mini-série (2 mini-séries → 2,3) ; le résumé compte 1 série de travail', () => {
    const progress = (sets: readonly WorkoutSet[]): ProgressWorkout => ({ day: '2026-11-18' as LocalDate, sets });
    const v = weeklyMuscleVolume({ workouts: [progress([lead(0, { exerciseId: 'bench' }), mini(1, { exerciseId: 'bench' }), mini(2, { exerciseId: 'bench' })])], musclesOf: () => [{ id: 'chest', weight: 1 }], today: '2026-11-18' as LocalDate });
    expect(v.muscles.find((m) => m.muscleId === 'chest')?.total).toBe(2.3);
    expect(summarizeWorkout(workout([lead(0), mini(1), mini(2)])).validatedWorkSets).toBe(1);
  });
});

describe('moteur (D-1220, D-1171)', () => {
  const myo = (rir: number | null): ExerciseSession => ({
    ...session(3, 60, []),
    sets: [
      hset(60, 10, { position: 0, technique: 'myo', rir }),
      hset(60, 4, { position: 1, technique: 'myo', techniqueParentId: LEAD }),
      hset(60, 4, { position: 2, technique: 'myo', techniqueParentId: LEAD }),
      hset(60, 3, { position: 3, technique: 'myo', techniqueParentId: LEAD }),
      hset(60, 10, { position: 4, rir: 2 }),
      hset(60, 10, { position: 5, rir: 2 }),
    ],
  });
  const plain: ExerciseSession = { ...session(3, 60, []), sets: [hset(60, 10, { position: 0 }), hset(60, 10, { position: 1, rir: 2 }), hset(60, 10, { position: 2, rir: 2 })] };

  it('moteur : la séance lue garde l’activation sans technique ni RIR, sans ses mini-séries', () => {
    const read = engineSession(myo(0));
    expect(read.sets.map((s) => [s.reps, s.rir, s.technique ?? null, s.techniqueParentId ?? null])).toEqual([
      [10, null, null, null],
      [10, 2, null, null],
      [10, 2, null, null],
    ]);
  });

  it('séance faite d’une activation et de trois mini-séries : complète (1 série de travail sur 1), pas « partielle »', () => {
    const only: ExerciseSession = { ...myo(1), sets: myo(1).sets.slice(0, 4) };
    expect(analyzeHistory([only], DEFAULT_PROGRESSION_CONFIG).latest?.partial).toBe(false);
  });

  it('activation lue comme une série normale, mini-séries ignorées, RIR 0 de l’activation sans effet : même prescription qu’à 10-10-10', () => {
    const withMyo = prescribe(input({ history: [myo(0)], target: target(8, 10) }));
    const without = prescribe(input({ history: [plain], target: target(8, 10) }));
    expect(withMyo.headline).toBe('increase');
    expect(withMyo.loadKg).toBe(62.5);
    expect([withMyo.sets, withMyo.reasons, withMyo.estimated1rmKg]).toEqual([without.sets, without.reasons, without.estimated1rmKg]);
  });

  it('séance copiée : l’activation redevient une série normale, sans ses mini-séries (D-1172)', () => {
    const plan = planFromPastWorkout(workout([lead(0), mini(1), mini(2), set(3, { reps: 9 })]));
    expect(plan.map((p) => [p.setKind, p.targetRepsMin])).toEqual([
      ['work', 12],
      ['work', 9],
    ]);
    expect(plan.some((p) => 'technique' in p)).toBe(false);
  });
});

describe('relecture #354 (1) : volume de la courbe d’exercice (D-1219, D-1222 a)', () => {
  it('volume = kg soulevés du journal : mini-séries comprises, série G/D à charge × (G + D) ; meilleure série et 1RM sur le côté faible', () => {
    const history: ExerciseSession[] = [
      {
        ...session(3, 60, []),
        sets: [
          hset(60, 12, { position: 0, technique: 'myo' }),
          hset(60, 4, { position: 1, technique: 'myo', techniqueParentId: LEAD }),
          hset(60, 4, { position: 2, technique: 'myo', techniqueParentId: LEAD }),
          hset(20, 8, { position: 3, sides: { left: 10, right: 8 } }),
        ],
      },
    ];
    const curve = exerciseCurve(history, { metric: 'load-reps', bodyweightFraction: null, equipment: ['dumbbell'] }, (iso) => iso.slice(0, 10) as LocalDate);
    if (curve.kind !== 'value') throw new Error('courbe attendue');
    // 60 × (12 + 4 + 4) + 20 × (10 + 8) = 1 200 + 360 = 1 560.
    expect(curve.sessions[0]?.volumeKg).toBe(1560);
    expect(curve.sessions[0]?.bestSet).toEqual({ loadKg: 60, reps: 12, kg: 720 });
  });
});

describe('Q-152 A (D-1327) : séances de la fiche d’exercice', () => {
  it('l’activation porte ses mini-séries (nombre et répétitions) et termine son groupe ; les mini-séries ne s’ajoutent pas aux séries', () => {
    const history: ExerciseSession[] = [
      {
        ...session(3, 60, []),
        sets: [
          hset(60, 12, { position: 0, technique: 'myo' }),
          hset(60, 5, { position: 1, technique: 'myo', techniqueParentId: LEAD }),
          hset(60, 3, { position: 2, technique: 'myo', techniqueParentId: LEAD }),
          hset(60, 10, { position: 3 }),
        ],
      },
    ];
    const stats = sheetStats(history, { metric: 'load-reps', bodyweightFraction: null }, '2026-12-18T12:00:00.000Z' as never);
    expect(stats.sessions[0]?.groups).toEqual([
      { loadKg: 60, reps: [12], minis: { count: 2, reps: 8 } },
      { loadKg: 60, reps: [10] },
    ]);
  });
});

describe('Q-139 A (D-1313) : mini-séries d’une activation', () => {
  it('mini-séries vivantes de l’activation ; aucune pour une mini-série, une série normale ou une activation seule', () => {
    const sets = [lead(0), mini(1, { id: 'm1' }), mini(2, { id: 'm2' }), set(3, { id: 'x' })];
    expect(miniSetsOf(sets, LEAD).map((s) => s.id)).toEqual(['m1', 'm2']);
    expect(miniSetsOf(sets, 'm1')).toEqual([]);
    expect(miniSetsOf(sets, 'x')).toEqual([]);
    expect(miniSetsOf([lead(0)], LEAD)).toEqual([]);
  });
});

describe('gauche/droite (D-1221, D-1222)', () => {
  const ex = (over: Partial<EmbeddedExercise>): EmbeddedExercise => ({ origin: 'embedded', id: 'x', nameFr: 'X', aliasesEn: [], muscles: [], equipment: [], pattern: 'lunge', kind: 'compound', metric: 'load-reps', bodyweightFraction: null, defaultRepRange: [8, 12], defaultRestSec: 90, instructions: [], media: null, strengthStandardKey: null, schemaVersion: 1, ...over }) as EmbeddedExercise;

  it('exercices suivis : unilatéraux du contenu, sauf la distance ; ni bilatéral ni exercice personnel', () => {
    expect(tracksSides(ex({ unilateral: true }))).toBe(true);
    expect(tracksSides(ex({ unilateral: true, metric: 'time' }))).toBe(true);
    expect(tracksSides(ex({ unilateral: true, metric: 'bodyweight-reps' }))).toBe(true);
    expect(tracksSides(ex({ unilateral: true, metric: 'distance' }))).toBe(false);
    expect(tracksSides(ex({ unilateral: false }))).toBe(false);
    expect(tracksSides({ ...ex({ unilateral: true }), origin: 'custom' } as never)).toBe(false);
    expect(tracksSides(undefined)).toBe(false);
  });

  it('saisie : le côté le plus faible devient les répétitions (ou les secondes) de la série', () => {
    const entry = { reps: null, loadKg: 20, durationSec: null, rir: null };
    expect(sidedEntry(entry, { left: 10, right: 8 }, false)).toEqual({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } });
    expect(sidedEntry(entry, { left: 30, right: 45 }, true)).toEqual({ reps: null, loadKg: 20, durationSec: 30, rir: null, sides: { left: 30, right: 45 } });
  });

  it('bornes : côtés entiers de 1 au plafond, cohérents avec les répétitions enregistrées', () => {
    expect(validateSetBounds({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } })).toEqual([]);
    expect(validateSetBounds({ reps: 9, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } })).toEqual(['sides']);
    expect(validateSetBounds({ reps: 0 as number, loadKg: 20, durationSec: null, rir: null, sides: { left: 0, right: 8 } })).toContain('sides');
    expect(validateSetBounds({ reps: null, loadKg: 20, durationSec: 30, rir: null, sides: { left: 30, right: 45 } })).toEqual([]);
  });

  it('kg soulevés : charge × (G + D) ; records et 1RM : côté le plus faible', () => {
    const sided = set(0, { loadKg: 20, reps: 8, sides: { left: 10, right: 8 } });
    expect(liftedReps(sided)).toBe(18);
    expect(liftedReps(set(0))).toBe(8);
    expect(tonnageKg([sided])).toBe(360);
    const past = [set(1, { id: 'p1', workoutId: 'old', loadKg: 20, reps: 9 })];
    expect(personalRecords([sided], past)).toEqual([]);
    const better = set(0, { loadKg: 20, reps: 10, sides: { left: 12, right: 10 } });
    expect(personalRecords([better], past).map((r) => [r.kind, r.value])).toEqual([['set-volume', 200]]);
  });
});
