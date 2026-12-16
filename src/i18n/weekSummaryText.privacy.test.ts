import { describe, expect, it } from 'vitest';
import { weekSummaryText } from './weekSummaryText';
import type { LocalDate } from '../domain/types';
import { weekSummary, type WeekSummaryInput } from '../domain/review/weekSummary';

/**
 * RESUME-0340 (D-1054, PRD § 22) : le résumé copié pour Claude ne contient AUCUNE donnée corporelle. Les entrées de ce test portent poids, HRV,
 * FC, sommeil, mensurations, photo et note libre (valeurs inventées, choisies pour être uniques) à tous les niveaux ; ni le modèle ni le texte
 * n'en gardent la trace. Preuve par mutant : recopier l'objet séance (`...w`) ou la note dans le modèle fait tomber ce test (docs/RESUME-0340.md).
 */

const BODY = {
  bodyWeightKg: 87.3,
  weightKg: 87.3,
  hrvMs: 63.9,
  restingHeartRate: 47,
  heartRateAvg: 139,
  sleepMinutes: 431,
  waistCm: 91.2,
  photoUri: 'IMG_4242.jpg',
  notes: 'dormi mal, ventre gonflé',
} as const;

const FORBIDDEN_VALUES = ['87,3', '87.3', '63,9', '63.9', '47', '139', '431', '91,2', '91.2', 'IMG_4242', 'dormi', 'ventre'];
const FORBIDDEN_KEYS = Object.keys(BODY);

const D = (s: string): LocalDate => s as LocalDate;

// Entrée « polluée » : les champs corporels sont ajoutés par conversion, comme une ligne lue avec des colonnes en trop.
const polluted = {
  ...BODY,
  start: D('2026-12-09'),
  end: D('2026-12-15'),
  loadFieldOf: () => 'load',
  workouts: [
    {
      ...BODY,
      id: 'w1',
      name: 'Haut A',
      day: D('2026-12-10'),
      startedAt: '2026-12-10T08:00:00.000Z',
      closed: true,
      deload: false,
      sets: [
        { ...BODY, exerciseId: 'bench', exerciseName: 'Développé couché', position: 0, setKind: 'work', reps: 8, loadKg: 80, durationSec: null, distanceM: null, rir: 2, done: true, deletedAt: null },
        { ...BODY, exerciseId: 'plank', exerciseName: 'Gainage', position: 1, setKind: 'timed', reps: null, loadKg: null, durationSec: 60, distanceM: null, rir: null, done: true, deletedAt: null },
      ],
    },
  ],
  records: [{ ...BODY, workoutId: 'w1', exerciseName: 'Développé couché', kind: 'load', value: 82.5, previous: 80 }],
} as unknown as WeekSummaryInput;

describe('résumé de la semaine : aucune donnée corporelle (D-1054)', () => {
  it('le modèle ne garde aucun champ corporel', () => {
    const json = JSON.stringify(weekSummary(polluted));
    for (const key of FORBIDDEN_KEYS) expect(json).not.toContain(`"${key}"`);
    for (const value of FORBIDDEN_VALUES) expect(json).not.toContain(value);
  });

  it('le texte copié ne contient aucune valeur corporelle ni la note libre', () => {
    const text = weekSummaryText(weekSummary(polluted));
    // Le texte reste celui des séances (garde contre un faux vert sur un texte vide).
    expect(text).toContain('Développé couché');
    expect(text).toContain('80 kg × 8');
    for (const value of FORBIDDEN_VALUES) expect(text).not.toContain(value);
    for (const key of FORBIDDEN_KEYS) expect(text).not.toContain(key);
  });
});
