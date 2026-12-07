import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { allEmpty, EmptyLine } from './EmptyLine';

describe('EmptyLine', () => {
  it('rend une seule ligne de texte, sans paragraphe', () => {
    const { container } = render(<EmptyLine>{'Aucune séance cette semaine'}</EmptyLine>);
    expect(screen.getByText('Aucune séance cette semaine')).toBeInTheDocument();
    expect(container.querySelector('p')).toBeNull();
    expect(container.children).toHaveLength(1);
  });
});

describe('allEmpty', () => {
  it('vrai si toutes les valeurs sont 0, null, absentes ou « — »', () => {
    expect(allEmpty([0, null, undefined, '—', '', 0])).toBe(true);
  });
  it('vrai pour une liste vide', () => {
    expect(allEmpty([])).toBe(true);
  });
  it('faux dès qu’une valeur porte une information', () => {
    expect(allEmpty([0, '—', 12])).toBe(false);
    expect(allEmpty([0, 'Squat'])).toBe(false);
    expect(allEmpty([-1])).toBe(false);
  });
});
