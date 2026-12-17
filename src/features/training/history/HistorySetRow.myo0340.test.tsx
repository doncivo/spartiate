import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { HistorySetRow } from './HistorySetRow';

/**
 * MYO-0340 (D-1216, D-1221, D-1222) : au journal, une série gauche/droite s'affiche « 20 kg × G 10 · D 8 » et se corrige côté par côté (le plus
 * faible devient les répétitions) ; une activation porte « Myo-reps », une mini-série « Mini-série n ». Valeurs inventées.
 */
const set = {
  id: 's1',
  workoutId: 'w1',
  exerciseId: 'split-squat-dumbbell',
  exerciseName: 'Fente',
  position: 0,
  setKind: 'work',
  targetRepsMin: 8,
  targetRepsMax: 12,
  targetLoadKg: null,
  targetRestSec: null,
  reps: 8,
  loadKg: 20,
  durationSec: null,
  rir: null,
  done: true,
  doneAt: '2026-12-15T17:10:00.000Z',
  correctedAt: null,
} as unknown as WorkoutSet;

const mount = (over: Partial<WorkoutSet> = {}, number = 1) => {
  const onCorrect = vi.fn(async (_patch: unknown) => true);
  render(
    <ol>
      <HistorySetRow set={{ ...set, ...over }} number={number} timedExercise={false} metric="load-reps" busy={false} onCorrect={onCorrect} />
    </ol>,
  );
  return onCorrect;
};

describe('MYO-0340 : journal', () => {
  it('série gauche/droite : « 20 kg × G 10 · D 8 » ; corrigée côté par côté, le plus faible en répétitions', async () => {
    const onCorrect = mount({ sides: { left: 10, right: 8 } });
    expect(screen.getByText('20 kg × G 10 · D 8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.queryByLabelText('Répétitions')).toBeNull();
    fireEvent.change(screen.getByLabelText('Droite'), { target: { value: '9' } });
    fireEvent.keyDown(screen.getByLabelText('Droite'), { key: 'Enter' });
    await vi.waitFor(() => expect(onCorrect).toHaveBeenCalledWith({ setKind: 'work', loadKg: 20, rir: null, reps: 9, sides: { left: 10, right: 9 } }));
  });

  it('série d’avant (un seul chiffre) : inchangée, « 20 kg × 8 », champ Répétitions', () => {
    mount();
    expect(screen.getByText('20 kg × 8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.getByLabelText('Répétitions')).toHaveValue('8');
  });

  it('activation : « Myo-reps » ; mini-série : « Mini-série 2 »', () => {
    mount({ technique: 'myo' });
    expect(screen.getByText('Myo-reps')).toBeInTheDocument();
  });

  it('relecture #354 (2) : activation et mini-série : aucun sélecteur de type à la correction ; série normale : sélecteur présent', () => {
    mount({ technique: 'myo' });
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.queryByLabelText('Type de série')).toBeNull();
    cleanup();
    mount({ technique: 'myo', techniqueParentId: 'lead' }, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.queryByLabelText('Type de série')).toBeNull();
    cleanup();
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.getByLabelText('Type de série')).toBeInTheDocument();
  });

  it('mini-série : nommée par son rang dans le groupe', () => {
    mount({ technique: 'rest_pause', techniqueParentId: 'lead' }, 2);
    expect(screen.getByRole('group', { name: 'Mini-série 2' })).toBeInTheDocument();
  });
});
