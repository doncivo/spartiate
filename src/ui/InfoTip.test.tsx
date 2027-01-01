import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createUser } from './testing/user';
import { afterEach, describe, expect, it } from 'vitest';
import { InfoTip } from './InfoTip';

const initialWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = initialWidth;
});

describe.each([
  ['PC', 1440],
  ['iPhone', 440],
])('InfoTip (%s)', (_name, width) => {
  const setup = () => {
    window.innerWidth = width;
    render(<InfoTip subject="Charge estimée" text="Dernière charge × (1 + reps / 30)." />);
    return createUser();
  };

  it('nomme le bouton « Explication : sujet », replié au départ', () => {
    setup();
    const button = screen.getByRole('button', { name: 'Explication : Charge estimée' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Dernière charge/)).not.toBeInTheDocument();
  });

  it('ouvre au clic et affiche le texte passé en props', async () => {
    const user = setup();
    const button = screen.getByRole('button', { name: 'Explication : Charge estimée' });
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Dernière charge × (1 + reps / 30).')).toBeInTheDocument();
  });

  it('Échap ferme et rend le focus au bouton', async () => {
    const user = setup();
    const button = screen.getByRole('button', { name: 'Explication : Charge estimée' });
    await user.click(button);
    await user.keyboard('{Escape}');
    expect(screen.queryByText(/Dernière charge/)).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('le bouton « Fermer » ferme et rend le focus', async () => {
    const user = setup();
    const button = screen.getByRole('button', { name: 'Explication : Charge estimée' });
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByText(/Dernière charge/)).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('porte la classe 44 pt (la cible réelle est posée par InfoTip.css)', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Explication : Charge estimée' })).toHaveClass('ct-info-tip__button');
  });
});

describe('InfoTip : particularités PC', () => {
  it('un clic à l’extérieur ferme la bulle', async () => {
    window.innerWidth = 1440;
    const user = createUser();
    render(
      <>
        <InfoTip subject="Volume" text="Séries × reps × charge." />
        <p>{'Dehors'}</p>
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Explication : Volume' }));
    await user.click(screen.getByText('Dehors'));
    expect(screen.queryByText('Séries × reps × charge.')).not.toBeInTheDocument();
  });
});

// SUITES-0347 (D-1410) : une explication peut tenir en plusieurs lignes ; jsdom ne met pas en page, la règle est donc lue dans la feuille de style.
it('InfoTip : les retours à la ligne du texte sont rendus', () => {
  const css = readFileSync(resolve(__dirname, 'InfoTip.css'), 'utf8');
  expect(/\.ct-info-tip__text \{[^}]*\}/.exec(css)?.[0]).toContain('white-space: pre-line;');
});
