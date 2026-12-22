import { describe, expect, it } from 'vitest';
import type { IsoDateTime, LocalDate } from '../types';
import { condense, withoutWorkout, type Achievement, type AchievementsInput } from './achievements';
import type { ExerciseSession } from './types';

/** SUCCES-0340 (D-1255) : base « sans la séance » de l'annonce du résumé, et annonce condensée (le plus haut palier par famille). Synthétique. */
const d = (s: string): LocalDate => s as LocalDate;
const at = (day: string): IsoDateTime => `${day}T18:00:00.000Z` as IsoDateTime;
const session = (id: string, day: string): ExerciseSession => ({ workoutId: id, endedAt: at(day), difficulty: null, sets: [] });

describe('withoutWorkout', () => {
  const input: AchievementsInput = {
    today: d('2026-11-30'),
    streak: { days: ['2026-11-02', '2026-11-09', '2026-11-09'].map(d), target: null, pauses: [] },
    cycles: [],
    oneRm: [{ id: 'bench', nameFr: 'B', step: 10, history: [session('w1', '2026-11-02'), session('w2', '2026-11-09')] }],
    strength: { sex: 'male', weighIns: [], lifts: [], exercises: [{ id: 'bench', nameFr: 'B', key: 'bench', history: [session('w2', '2026-11-09'), session('w3', '2026-11-09')] }] },
  };

  it('retire une seule occurrence du jour et les séances de la séance, partout ; entrée intacte', () => {
    const out = withoutWorkout(input, 'w2', d('2026-11-09'));
    expect(out.streak.days).toEqual(['2026-11-02', '2026-11-09']);
    expect(out.oneRm[0]?.history.map((s) => s.workoutId)).toEqual(['w1']);
    expect(out.strength?.exercises[0]?.history.map((s) => s.workoutId)).toEqual(['w3']);
    expect(input.streak.days).toHaveLength(3);
    expect(withoutWorkout({ ...input, strength: null }, 'w9', d('2026-12-01')).streak.days).toHaveLength(3);
  });
});

describe('condense', () => {
  it('le plus haut palier de chaque famille, ordre conservé', () => {
    const list: Achievement[] = [
      { kind: 'oneRm', key: 'oneRm:a:30', exerciseId: 'a', nameFr: 'A', kg: 30, on: at('2026-11-09') },
      { kind: 'streak', key: 'streak:4', weeks: 4, on: d('2026-11-09') },
      { kind: 'oneRm', key: 'oneRm:a:20', exerciseId: 'a', nameFr: 'A', kg: 20, on: at('2026-11-09') },
      { kind: 'oneRm', key: 'oneRm:b:20', exerciseId: 'b', nameFr: 'B', kg: 20, on: at('2026-11-09') },
      { kind: 'strength', key: 'strength:chest:novice', scope: 'chest', level: 'novice', on: at('2026-11-09') },
      { kind: 'strength', key: 'strength:chest:intermediate', scope: 'chest', level: 'intermediate', on: at('2026-11-09') },
      { kind: 'cycles', key: 'cycles:1', count: 1, on: d('2026-11-09') },
    ];
    expect(condense(list).map((a) => a.key)).toEqual(['oneRm:a:30', 'streak:4', 'oneRm:b:20', 'strength:chest:intermediate', 'cycles:1']);
  });
});
