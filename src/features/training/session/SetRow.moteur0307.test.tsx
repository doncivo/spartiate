import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { SetRow, type SetRowProps } from './SetRow';

/** MOTEUR-0307 (BL-112, D-900) : série d'un exercice de distance (portés) : champ « Distance (m) » à la place des répétitions. Synthétique. */
const base = {
  workoutId: 'w1',
  exerciseId: 'farmer-carry',
  exerciseName: 'Marche du fermier',
  setKind: 'work',
  targetRepsMin: 20,
  targetRepsMax: 20,
  targetLoadKg: null,
  targetRestSec: null,
  reps: null,
  loadKg: null,
  durationSec: null,
  rir: null,
  done: false,
  doneAt: null,
};
const make = (over: Partial<WorkoutSet> = {}) => ({ ...base, id: 's1', position: 0, ...over }) as unknown as WorkoutSet;
const row = (props: Partial<SetRowProps> & Record<string, unknown>) =>
  render(
    <ol>
      <SetRow set={make()} number={1} timed={false} distance source="routine" busy={false} onValidate={vi.fn()} onUnvalidate={vi.fn()} onKind={vi.fn()} onRemove={vi.fn()} {...props} />
    </ol>,
  );

describe('MOTEUR-0307 : saisie de la distance en séance', () => {
  it('champ « Distance (m) » pré-rempli par la cible unique, aucun champ de répétitions ; cible dite en mètres', () => {
    row({});
    expect(screen.getByLabelText('Distance (m)')).toHaveValue('20');
    expect(screen.queryByLabelText('Répétitions')).toBeNull();
    expect(screen.getByText('Cible : 20 m')).toBeInTheDocument();
  });

  it('valider : la distance part dans la saisie (répétitions et durée nulles)', () => {
    const onValidate = vi.fn();
    row({ onValidate });
    fireEvent.change(screen.getByLabelText('Charge (kg)'), { target: { value: '24' } });
    fireEvent.change(screen.getByLabelText('Distance (m)'), { target: { value: '25' } });
    fireEvent.keyDown(screen.getByLabelText('Distance (m)'), { key: 'Enter' });
    expect(onValidate).toHaveBeenCalledWith({ reps: null, loadKg: 24, durationSec: null, rir: null, distanceM: 25 });
  });

  it('distance vide : validation refusée, message dit', () => {
    const onValidate = vi.fn();
    row({ onValidate, set: make({ targetRepsMin: 20, targetRepsMax: 40 }) });
    fireEvent.keyDown(screen.getByLabelText('Distance (m)'), { key: 'Enter' });
    expect(onValidate).not.toHaveBeenCalled();
    expect(screen.getByText('Indique la distance en mètres avant de valider.')).toBeInTheDocument();
  });

  it('série validée : « 24 kg · 20 m »', () => {
    row({ set: make({ done: true, loadKg: 24, distanceM: 20 } as Partial<WorkoutSet>) });
    expect(screen.getByText('24 kg · 20 m')).toBeInTheDocument();
  });
});

describe('MOTEUR-0307 : historique', () => {
  it('série de distance close : « 24 kg · 20 m » dans l’historique', async () => {
    const { valueText } = await import('../history/HistorySetRow');
    expect(valueText(make({ done: true, loadKg: 24, distanceM: 20 } as Partial<WorkoutSet>))).toBe('24 kg · 20 m');
  });
});
