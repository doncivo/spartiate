import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TypedConfirmDialog } from './TypedConfirmDialog';
import { tPlusHome } from '../i18n/plusHomeText';

const TITLE = tPlusHome('forgetTitle');
const PROMPT = tPlusHome('forgetPrompt');
const CONFIRM = tPlusHome('forgetConfirm');

afterEach(cleanup);

describe('TypedConfirmDialog (D-1022)', () => {
  const setup = () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<TypedConfirmDialog title={TITLE} word="OUBLIER" prompt={PROMPT} confirmLabel={CONFIRM} onConfirm={onConfirm} onCancel={onCancel} />);
    return { onConfirm, onCancel };
  };
  it('le bouton reste inactif tant que le mot n’est pas tapé', () => {
    const { onConfirm } = setup();
    const button = screen.getByRole('button', { name: CONFIRM });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('OUBLIER'), { target: { value: 'oubli' } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('OUBLIER'), { target: { value: 'oublier' } });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  it('Échap annule sans rien confirmer', () => {
    const { onConfirm, onCancel } = setup();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
