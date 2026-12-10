import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sideStoreFr } from '../../i18n/fr.sidestore';
import { SideStoreScreen } from './SideStoreScreen';

/** PLUS-0324 (lot D) : procédure SideStore, quatrième étape (renvoi vers Plus › À propos et diagnostic). */
describe('Plus › Procédure SideStore : étapes (lot D)', () => {
  afterEach(() => cleanup());

  it('plus.sidestore.ecran.etape-4 : la quatrième étape dit de revenir dans Spartiate pour voir la date d’expiration mise à jour', () => {
    render(<SideStoreScreen />);
    expect(screen.getByText(sideStoreFr.steps[3])).toBeInTheDocument();
    expect(screen.getByText('Reviens dans Spartiate : la date d’expiration affichée dans Plus › À propos et diagnostic se met à jour.')).toBeInTheDocument();
  });
});
