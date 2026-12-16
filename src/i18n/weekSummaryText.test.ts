import { describe, expect, it } from 'vitest';
import type { WeekSummary, WeekSummarySet } from '../domain/review/weekSummary';
import type { LocalDate } from '../domain/types';
import { weekSummarySetText, weekSummaryText } from './weekSummaryText';

/** RESUME-0340 (BL-226, D-1054) : texte copié (format de la recommandation Q-RESUME-3 A). Valeurs inventées uniquement. */

const D = (s: string): LocalDate => s as LocalDate;
const NB = ' '; // séparateur des milliers du français (formatLocaleNumber)

const s = (over: Partial<WeekSummarySet> = {}): WeekSummarySet => ({ kind: 'work', loadKg: 80, reps: 8, rir: 2, durationSec: null, distanceM: null, ...over });

const SUMMARY: WeekSummary = {
  start: D('2026-12-09'),
  end: D('2026-12-15'),
  setCount: 9,
  sessions: [
    {
      day: D('2026-12-09'),
      name: 'Haut A',
      deload: false,
      exercises: [
        { name: 'Développé couché', loadField: 'load', sets: [s(), s({ reps: 7, rir: 1 })] },
        { name: 'Tractions lestées', loadField: 'ballast', sets: [s({ loadKg: 10, reps: 6 })] },
        { name: 'Tractions assistées', loadField: 'assistance', sets: [s({ loadKg: 20, reps: 10 })] },
        { name: 'Gainage', loadField: 'load', sets: [s({ loadKg: null, reps: null, rir: null, durationSec: 60, kind: 'timed' })] },
      ],
      records: [
        { exerciseName: 'Développé couché', kind: 'load', value: 82.5, previous: 80 },
        { exerciseName: 'Squat', kind: 'set-volume', value: 1200, previous: 1140 },
      ],
    },
    {
      day: D('2026-12-13'),
      name: 'Bas B',
      deload: true,
      exercises: [
        { name: 'Squat', loadField: 'load', sets: [s({ kind: 'drop', loadKg: 90, rir: null })] },
        { name: 'Rameur', loadField: 'load', sets: [s({ loadKg: null, reps: null, rir: null, distanceM: 2000, durationSec: 480, kind: 'timed' })] },
        { name: 'Pompes', loadField: 'ballast', sets: [s({ loadKg: 0, reps: 15, rir: 1 })] },
      ],
      records: [],
    },
  ],
};

describe('weekSummaryText', () => {
  it('texte complet : en-tête, séances, exercices, séries, records, mention finale', () => {
    expect(weekSummaryText(SUMMARY)).toBe(
      [
        'Spartiate — mes séances du 9 au 15 décembre 2026',
        '2 séances, 9 séries.',
        '',
        'Mercredi 9 décembre — Haut A',
        '- Développé couché : 80 kg × 8 (RIR 2) ; 80 kg × 7 (RIR 1)',
        '- Tractions lestées : +10 kg × 6 (RIR 2)',
        '- Tractions assistées : assistance 20 kg × 10 (RIR 2)',
        '- Gainage : 60 s',
        `Records : Développé couché, charge la plus lourde 82,5 kg (avant 80 kg) ; Squat, meilleure série 1${NB}200 kg soulevés (avant 1${NB}140 kg).`,
        '',
        'Dimanche 13 décembre — Bas B (décharge)',
        '- Squat : 90 kg × 8 (dégressive)',
        `- Rameur : 2${NB}000 m en 480 s`,
        '- Pompes : 15 rép. (RIR 1)',
        '',
        'Séances seules : aucune donnée corporelle (poids, sommeil, HRV, FC, mensurations).',
      ].join('\n'),
    );
  });

  it('période sans séance : une phrase le dit, jamais un texte vide', () => {
    expect(weekSummaryText({ start: D('2026-11-30'), end: D('2026-12-06'), sessions: [], setCount: 0 })).toBe(
      ['Spartiate — mes séances du 30 novembre au 6 décembre 2026', 'Aucune séance close sur cette période.', '', 'Séances seules : aucune donnée corporelle (poids, sommeil, HRV, FC, mensurations).'].join('\n'),
    );
  });

  it('période à cheval sur deux années ; 1er du mois ; une séance, une série au singulier', () => {
    const text = weekSummaryText({
      start: D('2026-12-26'),
      end: D('2027-01-01'),
      setCount: 1,
      sessions: [{ day: D('2027-01-01'), name: 'Haut A', deload: false, exercises: [{ name: 'Curl', loadField: 'load', sets: [s({ loadKg: 12.5, rir: null })] }], records: [] }],
    });
    expect(text.split('\n').slice(0, 5)).toEqual(['Spartiate — mes séances du 26 décembre 2026 au 1er janvier 2027', '1 séance, 1 série.', '', 'Vendredi 1er janvier — Haut A', '- Curl : 12,5 kg × 8']);
  });

  it('séries : partielle, annotations cumulées, répétitions sans charge, durée seule, distance seule', () => {
    expect(weekSummarySetText(s({ kind: 'partial', rir: 0 }), 'load')).toBe('80 kg × 8 (RIR 0, partielle)');
    expect(weekSummarySetText(s({ loadKg: null, reps: 12, rir: null }), 'load')).toBe('12 rép.');
    expect(weekSummarySetText(s({ loadKg: null, reps: null, rir: null, durationSec: 45 }), 'load')).toBe('45 s');
    expect(weekSummarySetText(s({ loadKg: null, reps: null, rir: null, distanceM: 400 }), 'load')).toBe('400 m');
    expect(weekSummarySetText(s({ loadKg: 0, reps: 5 }), 'load')).toBe('0 kg × 5 (RIR 2)');
    expect(weekSummarySetText(s({ loadKg: 0, reps: 5 }), 'assistance')).toBe('5 rép. (RIR 2)');
  });
});
