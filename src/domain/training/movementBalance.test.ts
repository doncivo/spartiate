import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { movementBalance, sharePercent, type MovementCategory } from './movementBalance';
import type { ProgressWorkout } from './progressStats';

/**
 * CARTE-0340 (D-1052, BL-224) : « Équilibre des mouvements ». Le classement des exercices (Q-CARTE-4) et la fenêtre (Q-CARTE-5) sont des
 * paramètres ; exercices et séances inventés.
 */
const d = (s: string): LocalDate => s as LocalDate;
const CATEGORIES: Readonly<Record<string, MovementCategory>> = {
  developpe: { pushPull: 'push', upperLower: 'upper' },
  rowing: { pushPull: 'pull', upperLower: 'upper' },
  squat: { pushPull: null, upperLower: 'lower' },
  gainage: { pushPull: null, upperLower: null },
};
const categoryOf = (id: string): MovementCategory | null => CATEGORIES[id] ?? null;
const workout = (day: string, sets: ProgressWorkout['sets']): ProgressWorkout => ({ day: d(day), sets });
const work = (exerciseId: string, done = true) => ({ exerciseId, setKind: 'work' as const, done });

describe('movementBalance', () => {
  const base = { categoryOf, from: d('2026-11-16'), to: d('2026-12-14') };

  it('compte les séries validées par catégorie sur [from, to)', () => {
    const result = movementBalance({
      ...base,
      workouts: [
        workout('2026-11-16', [work('developpe'), work('developpe'), work('rowing'), work('squat')]),
        workout('2026-12-13', [work('rowing'), work('squat'), work('squat'), work('gainage')]),
      ],
    });
    expect(result).toEqual({ push: 2, pull: 2, upper: 4, lower: 3, unclassifiedSets: 1, unknownSets: 0 });
  });

  it('hors fenêtre : from compris, to exclu', () => {
    const result = movementBalance({ ...base, workouts: [workout('2026-11-15', [work('developpe')]), workout('2026-12-14', [work('rowing')])] });
    expect(result).toEqual({ push: 0, pull: 0, upper: 0, lower: 0, unclassifiedSets: 0, unknownSets: 0 });
  });

  it('séries non validées et types non comptés (échauffement, drop, partielle) exclus ; chrono compté', () => {
    const result = movementBalance({
      ...base,
      workouts: [
        workout('2026-11-20', [
          work('developpe', false),
          { exerciseId: 'developpe', setKind: 'warmup', done: true },
          { exerciseId: 'developpe', setKind: 'drop', done: true },
          { exerciseId: 'developpe', setKind: 'partial', done: true },
          { exerciseId: 'rowing', setKind: 'timed', done: true },
        ]),
      ],
    });
    expect(result).toEqual({ push: 0, pull: 1, upper: 1, lower: 0, unclassifiedSets: 0, unknownSets: 0 });
  });

  it('exercice introuvable : compté à part, jamais deviné', () => {
    const result = movementBalance({ ...base, workouts: [workout('2026-11-20', [work('supprime'), work('supprime')])] });
    expect(result).toEqual({ push: 0, pull: 0, upper: 0, lower: 0, unclassifiedSets: 0, unknownSets: 2 });
  });
});

describe('sharePercent', () => {
  it('parts entières dont la somme fait 100', () => {
    expect(sharePercent(42, 38)).toEqual([53, 47]);
    expect(sharePercent(1, 2)).toEqual([33, 67]);
    expect(sharePercent(1, 1)).toEqual([50, 50]);
    expect(sharePercent(5, 0)).toEqual([100, 0]);
  });
  it('aucune série : null (pas de faux 50 / 50)', () => {
    expect(sharePercent(0, 0)).toBeNull();
  });
});
