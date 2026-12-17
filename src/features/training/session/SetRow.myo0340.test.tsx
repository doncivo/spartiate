import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { SetRow, type SetRowProps } from './SetRow';

/**
 * MYO-0340 (D-1216, D-1221) : saisie des myo-reps et du rest-pause (sélecteur, mini-séries, « + mini-série ») et des côtés gauche/droite
 * (deux champs sur une ligne, une seule coche, « G 10 · D 8 »). Synthétique.
 */
const base = {
  workoutId: 'w1',
  exerciseId: 'split-squat-dumbbell',
  exerciseName: 'Fente',
  setKind: 'work',
  targetRepsMin: 8,
  targetRepsMax: 12,
  targetLoadKg: 20,
  targetRestSec: null,
  reps: null,
  loadKg: null,
  durationSec: null,
  rir: null,
  done: false,
  doneAt: null,
};
const make = (over: Partial<WorkoutSet> = {}) => ({ ...base, id: 's1', position: 0, ...over }) as unknown as WorkoutSet;
const row = (props: Partial<SetRowProps>) =>
  render(
    <ol>
      <SetRow set={make()} number={1} timed={false} source="routine" busy={false} onValidate={vi.fn()} onUnvalidate={vi.fn()} onKind={vi.fn()} onRemove={vi.fn()} {...props} />
    </ol>,
  );

describe('MYO-0340 : myo-reps et rest-pause', () => {
  it('le sélecteur propose Myo-reps et Rest-pause, en plus des types existants (rien ne disparaît)', () => {
    const onKind = vi.fn();
    row({ onKind });
    const select = screen.getByLabelText('Type de série');
    expect([...(select as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['Normale', 'Échec', 'Échauffement', 'Dégressive', 'Partielle', 'Myo-reps', 'Rest-pause']);
    fireEvent.change(select, { target: { value: 'myo' } });
    expect(onKind).toHaveBeenCalledWith('myo');
  });

  it('activation : le sélecteur affiche Myo-reps ; « + mini-série » appelle l’ajout', () => {
    const onAddMini = vi.fn();
    row({ set: make({ technique: 'myo' }), onAddMini });
    expect((screen.getByLabelText('Type de série') as HTMLSelectElement).value).toBe('myo');
    fireEvent.click(screen.getByRole('button', { name: '+ mini-série' }));
    expect(onAddMini).toHaveBeenCalledTimes(1);
  });

  it('mini-série : libellé « Mini-série 2 », charge pré-remplie, aucun sélecteur de type, validation en un tap', () => {
    const onValidate = vi.fn();
    row({ set: make({ technique: 'rest_pause', techniqueParentId: 'lead', targetRepsMin: null, targetRepsMax: null }), mini: 2, onValidate });
    expect(screen.getByRole('group', { name: 'Mini-série 2' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Type de série')).toBeNull();
    expect(screen.getByLabelText('Charge (kg)')).toHaveValue('20');
    fireEvent.change(screen.getByLabelText('Répétitions'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série' }));
    expect(onValidate).toHaveBeenCalledWith({ reps: 3, loadKg: 20, durationSec: null, rir: null });
  });
});

describe('Q-139 A (D-1313) : activation retirée ou changée de type', () => {
  const lead = make({ technique: 'myo' });
  it('retirer : confirmation qui donne le nombre de mini-séries, puis retrait', () => {
    const onRemove = vi.fn();
    row({ set: lead, minis: 2, onRemove });
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la série' }));
    expect(screen.getByText('2 mini-séries sont retirées avec elle.')).toBeInTheDocument();
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('changer de type : confirmation au singulier, puis changement', () => {
    const onKind = vi.fn();
    row({ set: lead, minis: 1, onKind });
    fireEvent.change(screen.getByLabelText('Type de série'), { target: { value: 'drop' } });
    expect(screen.getByText('1 mini-série est retirée si tu changes de type.')).toBeInTheDocument();
    expect(onKind).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    expect(onKind).toHaveBeenCalledWith('drop');
  });

  it('activation sans mini-série : aucun message, changement direct', () => {
    const onKind = vi.fn();
    row({ set: lead, minis: 0, onKind });
    fireEvent.change(screen.getByLabelText('Type de série'), { target: { value: 'drop' } });
    expect(onKind).toHaveBeenCalledWith('drop');
  });
});

describe('MYO-0340 : gauche/droite', () => {
  it('deux champs Gauche et Droite à la place des répétitions ; la saisie porte les deux côtés et le plus faible', () => {
    const onValidate = vi.fn();
    row({ sides: true, onValidate });
    expect(screen.queryByLabelText('Répétitions')).toBeNull();
    fireEvent.change(screen.getByLabelText('Gauche'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Droite'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série' }));
    expect(onValidate).toHaveBeenCalledWith({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } });
  });

  it('un côté vide : validation refusée, message dit', () => {
    const onValidate = vi.fn();
    row({ sides: true, onValidate });
    fireEvent.change(screen.getByLabelText('Gauche'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série' }));
    expect(onValidate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Indique les répétitions de chaque côté avant de valider.');
  });

  it('exercice en durée : secondes par côté, la durée enregistrée est le côté le plus faible', () => {
    const onValidate = vi.fn();
    row({ sides: true, timed: true, onValidate, set: make({ setKind: 'timed', targetLoadKg: null }) });
    fireEvent.change(screen.getByLabelText('Gauche (s)'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Droite (s)'), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série' }));
    expect(onValidate).toHaveBeenCalledWith({ reps: null, loadKg: null, durationSec: 30, rir: null, sides: { left: 30, right: 45 } });
  });

  it('série validée : « 20 kg × G 10 · D 8 » ; série d’avant (un seul chiffre) : affichée telle quelle', () => {
    const { unmount } = row({ sides: true, set: make({ done: true, loadKg: 20, reps: 8, sides: { left: 10, right: 8 } }) });
    expect(screen.getByText('20 kg × G 10 · D 8')).toBeInTheDocument();
    unmount();
    row({ sides: true, set: make({ done: true, loadKg: 20, reps: 8 }) });
    expect(screen.getByText('20 kg × 8')).toBeInTheDocument();
  });
});
