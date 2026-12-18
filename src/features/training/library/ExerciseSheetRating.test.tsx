import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Exercise, ExerciseSession } from '../../../domain/training/types';
import type { IsoDateTime } from '../../../domain/types';
import { tTraining } from '../../../i18n/trainingText';
import { SheetFigures } from './ExerciseSheetStats';

/**
 * SUCCES-0340 (D-1256, D-1257) : note de l'exercice sur 10 sous le 1RM estimé de la fiche, calcul derrière ⓘ ; garde « rien ne disparaît »
 * (1RM, record, 8 semaines). Données SYNTHÉTIQUES : 75 × 10, 78 × 10, 81 × 10 → 1RM 100, 104, 108 → note 8,7.
 */
const at = (day: string): IsoDateTime => `${day}T18:00:00.000Z` as IsoDateTime;
const NOW = at('2026-12-15');
/** Seuls `metric`, `bodyweightFraction` et `equipment` sont lus par la fiche (`sheetStats`). */
const exercise = (over: Partial<Exercise>): Exercise => ({ metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'], ...over }) as Exercise;
const LOAD = exercise({});
const session = (day: string, loadKg: number): ExerciseSession => ({ workoutId: `w-${day}`, endedAt: at(day), difficulty: null, sets: [{ position: 1, setKind: 'work', done: true, reps: 10, loadKg, rir: null }] });

afterEach(cleanup);

describe('fiche — note de l’exercice', () => {
  it('3 séances en 12 semaines : note 8,7 / 10, parties sur 5, explication ⓘ ; 1RM, record et 8 semaines toujours là', () => {
    render(<SheetFigures history={[session('2026-11-10', 75), session('2026-11-20', 78), session('2026-12-01', 81)]} exercise={LOAD} held={null} now={NOW} />);
    expect(screen.getByText(tTraining('sheetRatingValue', { score: '8,7' }))).toBeInTheDocument();
    expect(screen.getByText(tTraining('sheetRatingParts', { stability: '4,2', progression: '4,5' }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Explication : ${tTraining('sheetRating')}` }));
    expect(screen.getByText(tTraining('sheetRatingInfo'))).toBeInTheDocument();
    for (const key of ['sheetOneRm', 'sheetRecord', 'sheetTrend'] as const) expect(screen.getByRole('heading', { name: tTraining(key) })).toBeInTheDocument();
  });

  it('note = somme des parties affichées (D-1333) : stabilité 4,3 + progression 2,2 = 6,5', () => {
    render(<SheetFigures history={[session('2026-11-10', 75), session('2026-11-20', 70), session('2026-12-01', 74)]} exercise={LOAD} held={null} now={NOW} />);
    expect(screen.getByText(tTraining('sheetRatingValue', { score: '6,5' }))).toBeInTheDocument();
    expect(screen.getByText(tTraining('sheetRatingParts', { stability: '4,3', progression: '2,2' }))).toBeInTheDocument();
  });

  it('2 séances : pas de note, la raison est dite ; exercice sans 1RM (poids du corps) : aucune note', () => {
    render(<SheetFigures history={[session('2026-11-10', 75), session('2026-12-01', 81)]} exercise={LOAD} held={null} now={NOW} />);
    expect(screen.getByText(tTraining('sheetRatingNone', { n: 2 }))).toBeInTheDocument();
    cleanup();
    render(<SheetFigures history={[session('2026-11-10', 75)]} exercise={exercise({ bodyweightFraction: 1, equipment: [] })} held={null} now={NOW} />);
    expect(screen.queryByRole('button', { name: `Explication : ${tTraining('sheetRating')}` })).toBeNull();
  });
});
