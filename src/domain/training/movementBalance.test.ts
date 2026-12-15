import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { balanceRatio, balanceWindow, movementBalance, movementCategoryOf, sharePercent, type MovementCategory } from './movementBalance';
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

describe('CARTE-0340 : classement par le pattern du contenu (D-1241)', () => {
  it('poussée et tirage : push-* et pull-*, comptés en haut', () => {
    expect(movementCategoryOf({ pattern: 'push-horizontal', group: 'chest' })).toEqual({ pushPull: 'push', upperLower: 'upper' });
    expect(movementCategoryOf({ pattern: 'push-vertical', group: 'triceps' })).toEqual({ pushPull: 'push', upperLower: 'upper' });
    expect(movementCategoryOf({ pattern: 'pull-horizontal', group: 'back' })).toEqual({ pushPull: 'pull', upperLower: 'upper' });
    expect(movementCategoryOf({ pattern: 'pull-vertical', group: 'shoulders' })).toEqual({ pushPull: 'pull', upperLower: 'upper' });
  });
  it('bas : squat, fente, charnière (dos compris), hors poussée/tirage', () => {
    expect(movementCategoryOf({ pattern: 'squat', group: 'quadriceps' })).toEqual({ pushPull: null, upperLower: 'lower' });
    expect(movementCategoryOf({ pattern: 'lunge', group: 'quadriceps' })).toEqual({ pushPull: null, upperLower: 'lower' });
    expect(movementCategoryOf({ pattern: 'hinge', group: 'back' })).toEqual({ pushPull: null, upperLower: 'lower' });
  });
  it('isolations : par groupe en haut / bas, jamais en poussée / tirage ; sans groupe : hors des deux', () => {
    expect(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms'].map((group) => movementCategoryOf({ pattern: 'isolation', group }))).toEqual(Array(6).fill({ pushPull: null, upperLower: 'upper' }));
    expect(['quadriceps', 'hamstrings', 'glutes', 'calves'].map((group) => movementCategoryOf({ pattern: 'isolation', group }))).toEqual(Array(4).fill({ pushPull: null, upperLower: 'lower' }));
    expect(movementCategoryOf({ pattern: 'isolation', group: 'abs' })).toEqual({ pushPull: null, upperLower: null });
    expect(movementCategoryOf({ pattern: 'isolation' })).toEqual({ pushPull: null, upperLower: null });
  });
  it('gainage et portés : hors des deux rapports', () => {
    expect(movementCategoryOf({ pattern: 'core', group: 'abs' })).toEqual({ pushPull: null, upperLower: null });
    expect(movementCategoryOf({ pattern: 'carry', group: 'forearms' })).toEqual({ pushPull: null, upperLower: null });
  });
});

describe('CARTE-0340 : fenêtre et lecture (D-1242)', () => {
  it('4 dernières semaines complètes : du début de la semaine S-4 au début de la semaine en cours (exclu)', () => {
    expect(balanceWindow(d('2026-12-16'), 'monday')).toEqual({ from: d('2026-11-16'), to: d('2026-12-14') });
    expect(balanceWindow(d('2026-12-14'), 'monday')).toEqual({ from: d('2026-11-16'), to: d('2026-12-14') });
    expect(balanceWindow(d('2026-12-16'), 'sunday')).toEqual({ from: d('2026-11-15'), to: d('2026-12-13') });
  });
  it('moins de 10 séries classées : pas de rapport ; 10 et plus : comptes et parts', () => {
    expect(balanceRatio(5, 4)).toBeNull();
    expect(balanceRatio(6, 4)).toEqual({ a: 6, b: 4, shares: [60, 40] });
    expect(balanceRatio(10, 0)).toEqual({ a: 10, b: 0, shares: [100, 0] });
  });
});
