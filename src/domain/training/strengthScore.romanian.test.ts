import { describe, expect, it } from 'vitest';
import exercisesJson from '../../../content/exercises/exercises.json';
import standardsJson from '../../../content/strength/standards.json';
import { session } from '../../../tests/fixtures/training/progression';
import type { WeighIn } from '../nutrition/types';
import type { LocalDate } from '../types';
import { STRENGTH_LIFT_THRESHOLDS, STRENGTH_SCORE_VERSION, STRENGTH_THRESHOLD_METHOD, deriveStrengthThresholds } from './config';
import { strengthScore, type ReferenceLift, type StrengthExercise } from './strengthScore';

/**
 * CONSTATS-0330, BL-239 (D-1065, D-1068) : le soulevé de terre roumain à la barre compte pour les ischios. Seuils validés par Ali
 * (Q-67 : A), mouvements de référence et clés lus dans le contenu embarqué ; valeurs de séance inventées.
 */

const LIFTS = standardsJson.lifts as readonly ReferenceLift[];
const EXERCISES = exercisesJson.exercises as readonly { id: string; strengthStandardKey: string | null }[];
const W80: readonly WeighIn[] = [{ date: '2026-10-01' as LocalDate, kg: 80 }];
const ex = (id: string, key: string, loadKg: number, reps: number): StrengthExercise => ({ id, nameFr: `Nom ${id}`, key, history: [session(2, loadKg, [reps])] });
const hamstrings = (exercises: readonly StrengthExercise[]) => {
  const g = strengthScore({ sex: 'male', weighIns: W80, lifts: LIFTS, exercises }).groups.find((x) => x.group === 'hamstrings');
  if (g === undefined) throw new Error('groupe hamstrings absent');
  return g;
};

describe('soulevé de terre roumain à la barre (BL-239, D-1065, D-1068)', () => {
  it('seuils validés exacts : homme 48 · 72 · 96 · 125 · 158,5 ; femme 36 · 54 · 72 · 93,5 · 119', () => {
    expect(STRENGTH_LIFT_THRESHOLDS['romanian-deadlift']).toEqual({ male: [48, 72, 96, 125, 158.5], female: [36, 54, 72, 93.5, 119] });
  });

  it('méthode écrite : ancre 1,20, bas du corps (coefficient femme 0,75), échelle « barre » ; le tableau en est la copie exacte', () => {
    expect(STRENGTH_THRESHOLD_METHOD.lifts['romanian-deadlift']).toEqual({ intermediate: 1.2, body: 'lower' });
    expect(deriveStrengthThresholds(STRENGTH_THRESHOLD_METHOD)['romanian-deadlift']).toEqual(STRENGTH_LIFT_THRESHOLDS['romanian-deadlift']);
  });

  it('mouvement de référence du contenu : ischios seulement, à la barre (pas de charge totale)', () => {
    expect(standardsJson.lifts.filter((l) => l.key === 'romanian-deadlift')).toEqual([{ key: 'romanian-deadlift', groups: ['hamstrings'], totalLoad: false }]);
  });

  it('seule la variante à la barre porte la clé ; haltères, unilatéral, jambes tendues et presse à cuisses restent exclus', () => {
    const key = (id: string) => {
      const x = EXERCISES.find((e) => e.id === id);
      if (x === undefined) throw new Error(`exercice absent : ${id}`);
      return x.strengthStandardKey;
    };
    expect(key('romanian-deadlift-barbell')).toBe('romanian-deadlift');
    for (const id of ['romanian-deadlift-dumbbell', 'single-leg-romanian-deadlift', 'stiff-leg-deadlift', 'leg-press', 'leg-press-one-leg']) expect(key(id), id).toBeNull();
    expect(EXERCISES.filter((e) => e.strengthStandardKey === 'romanian-deadlift').map((e) => e.id)).toEqual(['romanian-deadlift-barbell']);
  });

  it('exemple de la fiche : homme de 80 kg, roumain 90 × 8 (e1RM 114) → Ischios 72, Intermédiaire', () => {
    expect(hamstrings([ex('romanian-deadlift-barbell', 'romanian-deadlift', 90, 8)])).toMatchObject({
      kind: 'value',
      score: 72,
      level: 'intermediate',
      lift: { key: 'romanian-deadlift', e1rmKg: 114, relativeKg: 114 },
    });
  });

  it('Ischios garde le meilleur des deux : roumain 72 l’emporte sur un soulevé de terre faible, un soulevé de terre fort l’emporte sur le roumain', () => {
    const rdl = ex('romanian-deadlift-barbell', 'romanian-deadlift', 90, 8);
    // Soulevé de terre 100 × 5 : e1RM 116,7, entre Novice (99) et Intermédiaire (132) → 40 + 20 × 17,7 / 33 = 50,7 → 50.
    expect(hamstrings([ex('deadlift-barbell', 'deadlift', 100, 5), rdl])).toMatchObject({ kind: 'value', score: 72, lift: { key: 'romanian-deadlift' } });
    // Soulevé de terre 150 × 5 : e1RM 175, entre Avancé (171,5) et Élite (218) → 80 + 20 × 3,5 / 46,5 = 81,5 → 81.
    expect(hamstrings([ex('deadlift-barbell', 'deadlift', 150, 5), rdl])).toMatchObject({ kind: 'value', score: 81, lift: { key: 'deadlift' } });
  });

  it('nouveau seuil : version du score relevée à 2 (règle de config.ts, score publié depuis la 0.32.x)', () => {
    expect(STRENGTH_SCORE_VERSION).toBe(2);
  });
});
