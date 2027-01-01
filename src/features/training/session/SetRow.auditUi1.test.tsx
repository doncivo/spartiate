import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkoutSet } from '../../../domain/training';
import { tSession } from '../../../i18n/trainingSessionText';
import { tTraining } from '../../../i18n/trainingText';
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

/**
 * Seconde relecture : mêmes règles pour chaque mode de saisie. Les champs cachés (côtés d'une série ordinaire, répétitions d'une série par côté)
 * n'entrent pas dans la comparaison : ils gardent leur valeur de départ pendant que le champ affiché change.
 */
interface Mode {
  readonly name: string;
  readonly fields: readonly string[];
  readonly props: { readonly timed?: boolean; readonly distance?: boolean; readonly sides?: boolean };
  /** Valeurs en base pour la saisie `n` ; par côté : gauche `n`, droite `n` + 2. */
  readonly base: (n: number) => Partial<WorkoutSet>;
}
const MODES: readonly Mode[] = [
  { name: 'répétitions', fields: ['Répétitions'], props: {}, base: (n) => ({ reps: n }) },
  { name: 'durée (exercice chronométré)', fields: [tTraining('sessionDuration')], props: { timed: true }, base: (n) => ({ reps: null, durationSec: n }) },
  { name: 'distance', fields: [tTraining('sessionDistance')], props: { distance: true }, base: (n) => ({ reps: null, distanceM: n }) },
  { name: 'unilatéral', fields: [tSession('sideLeft'), tSession('sideRight')], props: { sides: true }, base: (n) => ({ reps: n, sides: { left: n, right: n + 2 } }) },
  { name: 'unilatéral en durée', fields: [tSession('sideLeftSec'), tSession('sideRightSec')], props: { sides: true, timed: true }, base: (n) => ({ reps: null, durationSec: n, sides: { left: n, right: n + 2 } }) },
];
describe.each(MODES)('AUDIT-0.34 UI-1, seconde relecture : $name', ({ fields, props, base }) => {
  const row = (n: number, onDraft: (patch: object) => void, onValidate: (entry: object) => void = vi.fn()) => (
    <ol>
      <SetRow set={{ ...make(45), ...base(n) }} number={1} timed={false} {...props} source="routine" busy={false} onValidate={onValidate} onDraft={onDraft} onUnvalidate={vi.fn()} onKind={vi.fn()} onRemove={vi.fn()} />
    </ol>
  );
  const input = (label: string): HTMLElement => screen.getByLabelText(label);
  const enter = (n: number): void => {
    fields.forEach((label, i) => fireEvent.change(input(label), { target: { value: String(n + 2 * i) } }));
    fireEvent.blur(input(fields[0] as string));
  };
  const expectShown = (n: number): void => fields.forEach((label, i) => expect(input(label)).toHaveValue(String(n + 2 * i)));

  it('8, puis 9 (gardé), puis 8 (gardé) ; relecture partie entre les deux : 8 reste à l’écran et c’est 8 qui est validé', async () => {
    const onDraft = vi.fn();
    const onValidate = vi.fn();
    const { rerender } = render(row(8, onDraft, onValidate));
    enter(9);
    enter(8);
    expect(onDraft).toHaveBeenCalledTimes(2);
    // Brouillon : seuls les champs affichés (pas de répétitions nulles).
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining(Object.fromEntries(Object.entries(base(8)).filter(([, v]) => v !== null))));
    rerender(row(9, onDraft, onValidate));
    expectShown(8);
    fireEvent.click(screen.getByRole('button', { name: tTraining('sessionValidate') }));
    await vi.waitFor(() => expect(onValidate).toHaveBeenCalledWith(expect.objectContaining(base(8))));
  });

  it('9 gardé puis relu, puis 12 reçu de la base : le champ suit, comme la charge', () => {
    const onDraft = vi.fn();
    const { rerender, unmount } = render(row(8, onDraft));
    enter(9);
    rerender(row(9, onDraft));
    rerender(row(12, onDraft));
    expectShown(12);
    unmount();
    expect(onDraft).toHaveBeenCalledTimes(1);
  });
});
