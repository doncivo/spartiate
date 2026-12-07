import { render, screen } from '@testing-library/react';
import { createUser } from './testing/user';
import { describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from './OverflowMenu';

const setup = () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <OverflowMenu
      subject="Squat"
      items={[
        { id: 'edit', label: 'Modifier', onSelect: onEdit },
        { id: 'delete', label: 'Supprimer', onSelect: onDelete, danger: true },
      ]}
    />,
  );
  return { user: createUser(), onEdit, onDelete, button: screen.getByRole('button', { name: 'Plus d’actions : Squat' }) };
};

describe('OverflowMenu', () => {
  it('bouton nommé « Plus d’actions : sujet », menu fermé au départ', () => {
    const { button } = setup();
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('ouvre le menu au clic et focalise le premier élément', async () => {
    const { user, button } = setup();
    await user.click(button);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Modifier' })).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('flèches, Fin et Début circulent entre les éléments', async () => {
    const { user, button } = setup();
    await user.click(button);
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Supprimer' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Modifier' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Supprimer' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('menuitem', { name: 'Modifier' })).toHaveFocus();
  });

  it('Flèche bas sur le bouton ouvre le menu', async () => {
    const { user, button } = setup();
    button.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('Échap ferme et rend le focus au bouton', async () => {
    const { user, button } = setup();
    await user.click(button);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('choisir un élément appelle onSelect et ferme', async () => {
    const { user, button, onDelete } = setup();
    await user.click(button);
    await user.click(screen.getByRole('menuitem', { name: 'Supprimer' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('un clic à l’extérieur ferme le menu', async () => {
    const { user, button } = setup();
    await user.click(button);
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('OverflowMenu : Tab', () => {
  it('Tab ferme le menu et rend le focus au bouton (jamais perdu sur body)', async () => {
    const { user, button } = setup();
    await user.click(button);
    await user.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });
});
