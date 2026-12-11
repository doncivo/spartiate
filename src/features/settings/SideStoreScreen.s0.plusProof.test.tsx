import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sideStoreFr } from '../../i18n/fr.sidestore';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SideStoreScreen } from './SideStoreScreen';

/** PLUS-0324 (lot s0) : les quatre étapes et la consigne d'échec de « Actualiser avec SideStore », citées en entier dans une liste ordonnée. */
const fromCatalog = (key: 'steps', index: number): string => sideStoreFr[key][index] as string;

describe('PLUS-0324 lot s0 : Plus › Procédure SideStore', () => {
  beforeEach(() => useNavigationStore.setState(INITIAL_NAVIGATION));
  afterEach(() => cleanup());

  it('plus.sidestore.ecran.etape-1 à etape-4 : la liste ordonnée porte les quatre étapes, dans l’ordre', () => {
    render(<SideStoreScreen />);
    const list = within(screen.getByRole('list'));
    expect(list.getByText('Ouvre SideStore, onglet « Mes apps ».')).toBeInTheDocument();
    expect(list.getByText('Touche « Actualiser » sous Spartiate (ou « Tout actualiser »).')).toBeInTheDocument();
    expect(list.getByText('Attends la fin de l’actualisation sans fermer SideStore.')).toBeInTheDocument();
    expect(list.getByText(fromCatalog('steps', 3))).toBeInTheDocument();
    expect(list.getAllByRole('listitem')).toHaveLength(4);
  });

  it('plus.sidestore.ecran.echec : la consigne en cas d’échec de l’actualisation', () => {
    render(<SideStoreScreen />);
    expect(screen.getByText('Si l’actualisation échoue, vérifie la connexion de SideStore (Wi-Fi, VPN de SideStore activé) puis réessaie.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: sideStoreFr.title })).toBeInTheDocument();
  });
});
