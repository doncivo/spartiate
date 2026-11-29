import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { HistorySetRow } from './HistorySetRow';

/**
 * MOTEUR-0311 (BL-112, Q-56 A, D-989) : la distance d'une série d'une séance close se corrige au journal, comme la charge et les répétitions :
 * champ « Distance (m) » à la place des répétitions, saisie à la virgule, valeur relue au format de saisie (1200, sans séparateur de milliers) ;
 * valeur d'avant affichée (« 20 → 25 m »). Valeurs inventées.
 */
const set = {
  id: 's1',
  workoutId: 'w1',
  exerciseId: 'farmer-carry',
  exerciseName: 'Marche du fermier',
  position: 0,
  setKind: 'work',
  targetRepsMin: 20,
  targetRepsMax: 40,
  targetLoadKg: null,
  targetRestSec: null,
  reps: null,
  loadKg: 24,
  durationSec: null,
  rir: null,
  distanceM: 1200,
  done: true,
  doneAt: '2026-11-20T17:10:00.000Z',
  correctedAt: null,
} as unknown as WorkoutSet;

const mount = (over: Partial<WorkoutSet> = {}) => {
  const onCorrect = vi.fn(async (_patch: unknown) => true);
  render(
    <ol>
      <HistorySetRow set={{ ...set, ...over }} number={1} timedExercise={false} metric="distance" busy={false} onCorrect={onCorrect} />
    </ol>,
  );
  return onCorrect;
};

describe('MOTEUR-0311 : distance corrigée au journal', () => {
  it('« Corriger » ouvre « Distance (m) » (pas de répétitions), pré-rempli à 1200 ; enregistré tel quel : 1200 m relus', async () => {
    const onCorrect = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.queryByLabelText('Répétitions')).toBeNull();
    const field = screen.getByLabelText('Distance (m)');
    expect(field).toHaveValue('1200');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));
    await vi.waitFor(() => expect(onCorrect).toHaveBeenCalledWith(expect.objectContaining({ distanceM: 1200, loadKg: 24 })));
    expect(onCorrect.mock.calls[0]?.[0]).not.toHaveProperty('reps');
  });

  it('saisie à la virgule : « 1250,5 » envoie 1250,5 m', async () => {
    const onCorrect = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    fireEvent.change(screen.getByLabelText('Distance (m)'), { target: { value: '1250,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));
    await vi.waitFor(() => expect(onCorrect).toHaveBeenCalledWith(expect.objectContaining({ distanceM: 1250.5 })));
  });

  it('distance vidée ou illisible : message, rien n’est envoyé', async () => {
    const onCorrect = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    fireEvent.change(screen.getByLabelText('Distance (m)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Indique la distance en mètres avant de valider.');
    fireEvent.change(screen.getByLabelText('Distance (m)'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la correction' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onCorrect).not.toHaveBeenCalled();
  });

  it('relecture : exercice à répétitions (metric « load-reps »), aucun champ « Distance (m) »', () => {
    render(
      <ol>
        <HistorySetRow set={{ ...set, reps: 8, distanceM: null } as unknown as WorkoutSet} number={1} timedExercise={false} metric="load-reps" busy={false} onCorrect={vi.fn(async () => true)} />
      </ol>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(screen.queryByLabelText('Distance (m)')).toBeNull();
    expect(screen.getByLabelText('Répétitions')).toBeInTheDocument();
  });

  it('série corrigée : « corrigée : 20 → 25 m »', () => {
    mount({ distanceM: 25, correctedAt: '2026-11-21T08:00:00.000Z', correctedFrom: { reps: null, loadKg: 24, durationSec: null, rir: null, distanceM: 20 } } as unknown as Partial<WorkoutSet>);
    expect(screen.getByText('corrigée : 20 → 25 m')).toBeInTheDocument();
  });
});
