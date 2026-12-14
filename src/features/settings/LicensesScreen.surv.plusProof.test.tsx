// PLUS-0324 (survivants) : Plus › À propos › Licences : titre et introduction, en français littéral.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { LicensesScreen } from './LicensesScreen';

describe('Plus › Licences (survivants)', () => {
  beforeEach(() => useNavigationStore.setState(INITIAL_NAVIGATION));
  afterEach(() => cleanup());

  it('plus.licences.ecran.titre : le titre de l’écran est « Licences »', () => {
    render(<LicensesScreen />);
    expect(screen.getByRole('heading', { level: 1, name: 'Licences' })).toBeInTheDocument();
  });

  it('plus.licences.ecran.intro : l’introduction est dite en entier', () => {
    render(<LicensesScreen />);
    expect(screen.getByText('Polices, icônes, données et bibliothèques embarquées dans Spartiate. Rien n’est chargé depuis Internet pour les polices et les icônes.')).toBeInTheDocument();
  });
});
