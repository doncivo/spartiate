import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { weekSummary, weekSummaryRange, type WeekSummaryInput, type WeekSummarySetInput, type WeekSummaryWorkoutInput } from './weekSummary';

/** RESUME-0340 (BL-226, D-1054) : modèle du résumé de la semaine copié pour Claude. Valeurs inventées uniquement. */

const D = (s: string): LocalDate => s as LocalDate;

const set = (position: number, exerciseId: string, over: Partial<WeekSummarySetInput> = {}): WeekSummarySetInput => ({
  exerciseId,
  exerciseName: exerciseId === 'bench' ? 'Développé couché' : exerciseId === 'squat' ? 'Squat' : exerciseId,
  position,
  setKind: 'work',
  reps: 8,
  loadKg: 80,
  durationSec: null,
  distanceM: null,
  rir: 2,
  done: true,
  deletedAt: null,
  ...over,
});

const workout = (id: string, day: string, sets: readonly WeekSummarySetInput[], over: Partial<WeekSummaryWorkoutInput> = {}): WeekSummaryWorkoutInput => ({
  id,
  name: `Séance ${id}`,
  day: D(day),
  startedAt: `${day}T08:00:00.000Z`,
  closed: true,
  deload: false,
  sets,
  ...over,
});

const input = (over: Partial<WeekSummaryInput> = {}): WeekSummaryInput => ({
  start: D('2026-12-09'),
  end: D('2026-12-15'),
  workouts: [],
  records: [],
  loadFieldOf: () => 'load',
  ...over,
});

describe('weekSummaryRange', () => {
  it('7 derniers jours, aujourd’hui compris (recommandation Q-RESUME-2 A)', () => {
    expect(weekSummaryRange(D('2026-12-15'), 'monday', 'last-7-days')).toEqual({ start: D('2026-12-09'), end: D('2026-12-15') });
  });
  it('semaine en cours selon le début de semaine (Q-RESUME-2 B)', () => {
    // 15/12/2026 est un mardi.
    expect(weekSummaryRange(D('2026-12-15'), 'monday', 'current-week')).toEqual({ start: D('2026-12-14'), end: D('2026-12-15') });
    expect(weekSummaryRange(D('2026-12-15'), 'sunday', 'current-week')).toEqual({ start: D('2026-12-13'), end: D('2026-12-15') });
  });
  it('dernière semaine complète (Q-RESUME-2 C)', () => {
    expect(weekSummaryRange(D('2026-12-15'), 'monday', 'last-complete-week')).toEqual({ start: D('2026-12-07'), end: D('2026-12-13') });
  });
  it('choix par défaut : 7 derniers jours', () => {
    expect(weekSummaryRange(D('2026-12-15'), 'monday')).toEqual({ start: D('2026-12-09'), end: D('2026-12-15') });
  });
});

describe('weekSummary', () => {
  it('séances de la période dans l’ordre des jours, exercices et séries dans l’ordre de la séance', () => {
    const summary = weekSummary(
      input({
        workouts: [
          workout('b', '2026-12-11', [set(0, 'squat', { loadKg: 100, reps: 6, rir: 1 })]),
          workout('a', '2026-12-09', [set(0, 'bench'), set(1, 'bench', { reps: 7, rir: 1 }), set(2, 'squat', { loadKg: 60, reps: 10, rir: null })]),
        ],
      }),
    );
    expect(summary.sessions.map((s) => s.day)).toEqual(['2026-12-09', '2026-12-11']);
    expect(summary.sessions[0]?.name).toBe('Séance a');
    expect(summary.sessions[0]?.exercises).toEqual([
      {
        name: 'Développé couché',
        loadField: 'load',
        sets: [
          { kind: 'work', loadKg: 80, reps: 8, rir: 2, durationSec: null, distanceM: null },
          { kind: 'work', loadKg: 80, reps: 7, rir: 1, durationSec: null, distanceM: null },
        ],
      },
      { name: 'Squat', loadField: 'load', sets: [{ kind: 'work', loadKg: 60, reps: 10, rir: null, durationSec: null, distanceM: null }] },
    ]);
    expect(summary.setCount).toBe(4);
  });

  it('hors période, séance ouverte, séries non validées ou supprimées, échauffements : absents (Q-RESUME-4 A, Q-RESUME-5 A)', () => {
    const summary = weekSummary(
      input({
        workouts: [
          workout('avant', '2026-12-08', [set(0, 'bench')]),
          workout('apres', '2026-12-16', [set(0, 'bench')]),
          workout('ouverte', '2026-12-15', [set(0, 'bench')], { closed: false }),
          workout('ok', '2026-12-10', [
            set(0, 'bench', { setKind: 'warmup', loadKg: 40 }),
            set(1, 'bench', { done: false }),
            set(2, 'bench', { deletedAt: '2026-12-10T09:00:00.000Z' as never }),
            set(3, 'bench', { setKind: 'drop', loadKg: 60, reps: 10, rir: null }),
          ]),
        ],
      }),
    );
    expect(summary.sessions.map((s) => s.name)).toEqual(['Séance ok']);
    expect(summary.sessions[0]?.exercises[0]?.sets).toEqual([{ kind: 'drop', loadKg: 60, reps: 10, rir: null, durationSec: null, distanceM: null }]);
    expect(summary.setCount).toBe(1);
  });

  it('bornes de la période incluses', () => {
    const summary = weekSummary(input({ workouts: [workout('debut', '2026-12-09', [set(0, 'bench')]), workout('fin', '2026-12-15', [set(0, 'bench')])] }));
    expect(summary.sessions.map((s) => s.name)).toEqual(['Séance debut', 'Séance fin']);
  });

  it('séance de décharge marquée (Q-RESUME-6 A) ; séance sans série retenue gardée sans exercice', () => {
    const summary = weekSummary(input({ workouts: [workout('d', '2026-12-12', [set(0, 'bench', { done: false })], { deload: true })] }));
    expect(summary.sessions).toEqual([{ day: '2026-12-12', name: 'Séance d', deload: true, exercises: [], records: [] }]);
  });

  it('sens de la charge par exercice (lest, assistance) ; deux séances le même jour dans l’ordre de début', () => {
    const summary = weekSummary(
      input({
        loadFieldOf: (id) => (id === 'pull-up-weighted' ? 'ballast' : id === 'pull-up-assisted' ? 'assistance' : 'load'),
        workouts: [
          workout('soir', '2026-12-10', [set(0, 'pull-up-assisted', { loadKg: 20 })], { startedAt: '2026-12-10T18:00:00.000Z' }),
          workout('matin', '2026-12-10', [set(0, 'pull-up-weighted', { loadKg: 10, reps: 6 })], { startedAt: '2026-12-10T07:00:00.000Z' }),
        ],
      }),
    );
    expect(summary.sessions.map((s) => [s.name, s.exercises[0]?.loadField])).toEqual([
      ['Séance matin', 'ballast'],
      ['Séance soir', 'assistance'],
    ]);
  });

  it('records rattachés à leur séance, dans l’ordre reçu', () => {
    const summary = weekSummary(
      input({
        workouts: [workout('a', '2026-12-09', [set(0, 'bench')]), workout('b', '2026-12-11', [set(0, 'squat')])],
        records: [
          { workoutId: 'b', exerciseName: 'Squat', kind: 'set-volume', value: 600, previous: 570 },
          { workoutId: 'a', exerciseName: 'Développé couché', kind: 'load', value: 82.5, previous: 80 },
          { workoutId: 'hors', exerciseName: 'Soulevé de terre', kind: 'load', value: 140, previous: 135 },
        ],
      }),
    );
    expect(summary.sessions.map((s) => s.records)).toEqual([
      [{ exerciseName: 'Développé couché', kind: 'load', value: 82.5, previous: 80 }],
      [{ exerciseName: 'Squat', kind: 'set-volume', value: 600, previous: 570 }],
    ]);
  });

  it('période vide : aucune séance, zéro série', () => {
    expect(weekSummary(input())).toEqual({ start: '2026-12-09', end: '2026-12-15', sessions: [], setCount: 0 });
  });

  it('n’altère pas ses entrées', () => {
    const sets = [set(1, 'bench'), set(0, 'squat')];
    const given = input({ workouts: [workout('a', '2026-12-09', sets)] });
    const copy = JSON.stringify(given.workouts);
    weekSummary(given);
    expect(JSON.stringify(given.workouts)).toBe(copy);
  });
});
