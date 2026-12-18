import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Exercise, ExerciseSession, HistorySet } from '../../../domain/training';
import type { IsoDateTime } from '../../../domain/types';
import { SheetSessions } from './ExerciseSheetStats';

/**
 * MYO-0340 (Q-152 A, D-1327) : dans la liste des séances de la fiche d'exercice, l'activation est suivie de « + n mini-séries (r reps) »,
 * comme dans l'historique ; une séance sans technique s'affiche comme avant (rien ne disparaît). Données inventées.
 */
const EXERCISE = { id: 'curl-dumbbell', metric: 'load-reps', bodyweightFraction: null, equipment: ['dumbbell'] } as unknown as Exercise;
const NOW = '2026-12-18T12:00:00.000Z' as IsoDateTime;
const LEAD = 'a0000000-0000-4000-8000-000000000001';
const set = (position: number, reps: number, over: Partial<HistorySet> = {}): HistorySet => ({ position, setKind: 'work', done: true, reps, loadKg: 14, rir: null, ...over });
const session = (id: string, day: string, sets: HistorySet[]): ExerciseSession => ({ workoutId: id, endedAt: `${day}T18:00:00.000Z` as IsoDateTime, difficulty: null, sets });
const mount = (history: ExerciseSession[]) => render(<SheetSessions history={history} exercise={EXERCISE} held={null} now={NOW} limit={null} label="Séances" />);

describe('Q-152 A : mini-séries dans les séances de la fiche', () => {
  it('activation suivie de « + 2 mini-séries (8 reps) », puis les séries suivantes ; au singulier « + 1 mini-série (4 reps) »', () => {
    mount([
      session('w2', '2026-12-17', [set(0, 12, { technique: 'myo' }), set(1, 5, { technique: 'myo', techniqueParentId: LEAD }), set(2, 3, { technique: 'myo', techniqueParentId: LEAD }), set(3, 10)]),
      session('w1', '2026-12-10', [set(0, 15, { technique: 'rest_pause' }), set(1, 4, { technique: 'rest_pause', techniqueParentId: LEAD })]),
    ]);
    expect(screen.getByText('14 kg × 12 + 2 mini-séries (8 reps) · 14 kg × 10')).toBeInTheDocument();
    expect(screen.getByText('14 kg × 15 + 1 mini-série (4 reps)')).toBeInTheDocument();
  });

  it('séance sans technique : ligne inchangée', () => {
    mount([session('w1', '2026-12-10', [set(0, 12), set(1, 10)])]);
    expect(screen.getByText('14 kg × 12, 10')).toBeInTheDocument();
  });
});
