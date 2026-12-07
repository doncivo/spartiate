import { render, screen } from '@testing-library/react';
import { createUser } from './testing/user';
import { describe, expect, it, vi } from 'vitest';
import { DisclosureRow } from './DisclosureRow';

describe('DisclosureRow', () => {
  it('replié : titre et résumé visibles, contenu absent, aria-expanded=false', () => {
    render(<DisclosureRow title={'Rappels'} summary="3 actifs">{'Détail des rappels'}</DisclosureRow>);
    const row = screen.getByRole('button', { name: /Rappels/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('3 actifs')).toBeInTheDocument();
    expect(screen.queryByText('Détail des rappels')).not.toBeInTheDocument();
  });

  it('ouvre et referme le contenu replié, aria-controls relié à la région', async () => {
    const user = createUser();
    render(<DisclosureRow title={'Rappels'} summary="3 actifs">{'Détail des rappels'}</DisclosureRow>);
    const row = screen.getByRole('button', { name: /Rappels/ });
    await user.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    const region = screen.getByText('Détail des rappels');
    expect(row.getAttribute('aria-controls')).toBe(region.id);
    await user.click(row);
    expect(screen.queryByText('Détail des rappels')).not.toBeInTheDocument();
  });

  it('ouvre au clavier (Entrée)', async () => {
    const user = createUser();
    render(<DisclosureRow title={'Rappels'}>{'Détail'}</DisclosureRow>);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Détail')).toBeInTheDocument();
  });

  it('avec onOpen : navigue, sans aria-expanded', async () => {
    const user = createUser();
    const onOpen = vi.fn();
    render(<DisclosureRow title={'Synchronisation'} summary="À jour" onOpen={onOpen} />);
    const row = screen.getByRole('button', { name: /Synchronisation/ });
    expect(row).not.toHaveAttribute('aria-expanded');
    await user.click(row);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('defaultOpen ouvre au départ', () => {
    render(<DisclosureRow title={'Rappels'} defaultOpen>{'Détail'}</DisclosureRow>);
    expect(screen.getByText('Détail')).toBeInTheDocument();
  });
});
