import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { SetRow } from './SetRow';

/** AUDIT-0.34, UI-1 : une charge remise à sa valeur d'origine est gardée comme n'importe quelle saisie, jamais remplacée par la valeur annulée. */
const make = (loadKg: number): WorkoutSet =>
  ({ id: 's1', position: 0, workoutId: 'w1', exerciseId: 'bench-press-barbell', exerciseName: 'Exercice synthétique', setKind: 'work', targetRepsMin: null, targetRepsMax: null, targetLoadKg: null, targetRestSec: null, reps: 8, loadKg, durationSec: null, rir: null, done: false, doneAt: null }) as unknown as WorkoutSet;
const ui = (loadKg: number, onDraft: (patch: object) => void) => (
  <ol>
    <SetRow set={make(loadKg)} number={1} timed={false} source="routine" busy={false} onValidate={vi.fn()} onDraft={onDraft} onUnvalidate={vi.fn()} onKind={vi.fn()} onRemove={vi.fn()} />
  </ol>
);
const load = (): HTMLElement => screen.getByLabelText('Charge (kg)');
const type = (value: string): void => {
  fireEvent.change(load(), { target: { value } });
  fireEvent.blur(load());
};

describe('AUDIT-0.34 UI-1 : charge remise à sa valeur d’origine', () => {
  it('45, puis 47,5 (gardé), puis 45 : la dernière valeur gardée est 45', () => {
    const onDraft = vi.fn();
    render(ui(45, onDraft));
    type('47,5');
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ loadKg: 47.5 }));
    type('45');
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ loadKg: 45 }));
    expect(onDraft).toHaveBeenCalledTimes(2);
  });

  it('séance relue avec 47,5 avant que le retour à 45 soit gardé : le champ reste à 45, et 45 est gardé au démontage', () => {
    const onDraft = vi.fn();
    const { rerender, unmount } = render(ui(45, onDraft));
    type('47,5');
    fireEvent.change(load(), { target: { value: '45' } });
    rerender(ui(47.5, onDraft));
    expect(load()).toHaveValue('45');
    unmount();
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ loadKg: 45 }));
  });

  it('45 déjà gardé quand arrive une relecture qui avait lu 47,5 : le champ reste à 45, puis suit la base', () => {
    const onDraft = vi.fn();
    const { rerender } = render(ui(45, onDraft));
    type('47,5');
    type('45');
    rerender(ui(47.5, onDraft));
    expect(load()).toHaveValue('45');
    rerender(ui(45, onDraft));
    expect(load()).toHaveValue('45');
    rerender(ui(50, onDraft));
    expect(load()).toHaveValue('50');
  });

  it('45 gardé, puis proposition acceptée à 50 : le champ suit', () => {
    const onDraft = vi.fn();
    const { rerender } = render(ui(45, onDraft));
    type('47,5');
    type('45');
    rerender(ui(50, onDraft));
    expect(load()).toHaveValue('50');
  });

  it('47,5 gardé, puis 50 reçu de la base, puis 47,5 retapé : 47,5 est gardé de nouveau', () => {
    const onDraft = vi.fn();
    const { rerender } = render(ui(45, onDraft));
    type('47,5');
    rerender(ui(47.5, onDraft));
    rerender(ui(50, onDraft));
    expect(load()).toHaveValue('50');
    type('47,5');
    expect(onDraft).toHaveBeenCalledTimes(2);
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ loadKg: 47.5 }));
  });

  it('valeur changée en base sans saisie (proposition acceptée) : le champ suit, rien n’est réécrit', () => {
    const onDraft = vi.fn();
    const { rerender, unmount } = render(ui(45, onDraft));
    rerender(ui(50, onDraft));
    expect(load()).toHaveValue('50');
    unmount();
    expect(onDraft).not.toHaveBeenCalled();
  });
});
