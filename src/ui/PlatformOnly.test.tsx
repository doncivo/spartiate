import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DesktopOnly, PhoneOnly } from './PlatformOnly';

const initialWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = initialWidth;
});

const tree = (
  <>
    <DesktopOnly>{'Ctrl+K pour chercher'}</DesktopOnly>
    <PhoneOnly>{'Glisse pour supprimer'}</PhoneOnly>
  </>
);

describe('DesktopOnly / PhoneOnly', () => {
  it('PC (≥ 1 024 px) : consigne clavier seule', () => {
    window.innerWidth = 1024;
    render(tree);
    expect(screen.getByText('Ctrl+K pour chercher')).toBeInTheDocument();
    expect(screen.queryByText('Glisse pour supprimer')).not.toBeInTheDocument();
  });

  it('iPhone (< 1 024 px) : consigne tactile seule, aucun raccourci clavier', () => {
    window.innerWidth = 1023;
    render(tree);
    expect(screen.queryByText('Ctrl+K pour chercher')).not.toBeInTheDocument();
    expect(screen.getByText('Glisse pour supprimer')).toBeInTheDocument();
  });
});
