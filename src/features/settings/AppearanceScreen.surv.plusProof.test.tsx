import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { setFormatPrefs } from '../../i18n/formatPrefs';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AppearanceScreen } from './AppearanceScreen';

/** PLUS-0324 (survivants des mutants) : écran « Apparence et formats », titres, aides et libellés cités en entier. Données synthétiques. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e6');

describe('PLUS-0324 survivants : AppearanceScreen', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    setFormatPrefs({ firstWeekday: 'monday', timeFormat: '24h' });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <AppearanceScreen />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    setFormatPrefs({ firstWeekday: 'monday', timeFormat: '24h' });
    document.documentElement.removeAttribute('data-theme');
    window.localStorage.removeItem('ct.theme');
    await db.close();
  });

  it('plus.apparence.entete.titre : le titre est « Apparence et formats »', async () => {
    expect(await screen.findByRole('heading', { level: 1, name: 'Apparence et formats' })).toBeInTheDocument();
  });

  it('plus.apparence.entete.retour : le bouton de retour s’appelle « Retour aux réglages »', async () => {
    expect(await screen.findByRole('button', { name: 'Retour aux réglages' })).toBeInTheDocument();
  });

  it('plus.apparence.theme.titre : la section du thème est titrée « THÈME »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'THÈME' })).toBeInTheDocument();
  });

  it('plus.apparence.theme.aide : l’aide du thème est « Ce choix est propre à cet appareil. « Système » suit Windows ou l’iPhone. »', async () => {
    expect(await screen.findByText('Ce choix est propre à cet appareil. « Système » suit Windows ou l’iPhone.')).toBeInTheDocument();
  });

  it('plus.apparence.semaine.titre : la section de la semaine est titrée « SEMAINE »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'SEMAINE' })).toBeInTheDocument();
  });

  it('plus.apparence.semaine.aide : l’aide de la semaine dit « Ce réglage change le premier jour de la semaine affichée. »', async () => {
    expect(await screen.findByText('Ce réglage change le premier jour de la semaine affichée.')).toBeInTheDocument();
  });

  it('plus.apparence.langue.titre : la section de la langue est titrée « LANGUE »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'LANGUE' })).toBeInTheDocument();
  });

  it('plus.apparence.langue.ligne : la ligne de langue porte le libellé « Langue » et la valeur « Français »', async () => {
    expect(await screen.findByText('Langue')).toBeInTheDocument();
    expect(screen.getByText('Français')).toHaveClass('ct-appearance__value');
  });

  it('plus.apparence.heure.titre : la section de l’heure est titrée « HEURE »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'HEURE' })).toBeInTheDocument();
  });
});
