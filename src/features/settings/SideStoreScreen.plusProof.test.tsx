import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { LicensesScreen } from './LicensesScreen';
import { SideStoreScreen } from './SideStoreScreen';

/** PLUS-0324 (lot C) : écran « Actualiser avec SideStore » (route more/sidestore, servi par le bloc à la demande des Licences). */
describe('Plus › Procédure SideStore : états (lot C)', () => {
  beforeEach(() => useNavigationStore.setState(INITIAL_NAVIGATION));
  afterEach(() => cleanup());

  it('plus.sidestore.ecran.ecran : la route more/sidestore ouvre l’écran « Actualiser avec SideStore »', async () => {
    useNavigationStore.getState().navigate({ tab: 'more', screen: 'sidestore' });
    render(<LicensesScreen />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Actualiser avec SideStore' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Licences' })).toBeNull();
  });

  it('plus.sidestore.ecran.intro : l’introduction dit la durée de 7 jours et que les données ne sont pas touchées', () => {
    render(<SideStoreScreen />);
    expect(screen.getByText('La signature de Spartiate dure 7 jours. Tant qu’elle n’est pas actualisée, l’app cesse de s’ouvrir à son expiration ; tes données ne sont pas touchées.')).toBeInTheDocument();
  });
});
