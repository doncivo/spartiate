import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { t } from '../../i18n';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { resetAppLockStore, useAppLockStore } from '../security/appLockStore';
import { SecuritySection } from './SecuritySection';

/** PLUS-0324 (lot D) : ligne de verrou de Plus, échec du cache de confidentialité et notes d'explication (ⓘ). */
const DEVICE = '60000000-0000-4000-8000-0000000003d8' as DeviceId;

describe('Plus : verrouillage (lot D)', () => {
  let db: TestDb;
  const mount = () =>
    render(
      <AppContainerProvider
        container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, authenticator: guardAuthenticator(createFakeAuthenticator()) })}
      >
        <SecuritySection />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    resetAppLockStore();
  });
  afterEach(async () => {
    cleanup();
    resetAppLockStore();
    await db.close();
  });

  it('plus.verrouillage.ligne.cache-echec : le verrou est actif et le cache de confidentialité n’a pas pu être posé, l’alerte porte le code', async () => {
    mount();
    await screen.findByRole('switch');
    act(() => useAppLockStore.setState({ enabled: true, shieldFailure: 'unavailable' }));
    expect(await screen.findByText(t('security.settings.shieldFailed', { code: 'unavailable' }))).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Le cache de confidentialité n’a pas pu être activé (unavailable) : l’aperçu du sélecteur d’apps peut montrer tes données.')).toBeInTheDocument();
  });

  it('plus.verrouillage.ligne.note-reverrouillage : l’explication (ⓘ) dit quand l’app se reverrouille', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Verrouillage Face ID' }));
    expect(await screen.findByText(`${t('security.settings.relockNote')} ${t('security.settings.notificationsNote')}`)).toBeInTheDocument();
    expect(screen.getByText('Verrouillée au lancement et après 30 s en arrière-plan. Protège l’app, pas le texte des notifications (Réglages iOS › Notifications).')).toBeInTheDocument();
  });

  it('plus.verrouillage.ligne.note-notifications : l’explication (ⓘ) dit que le texte des notifications n’est pas protégé', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Verrouillage Face ID' }));
    const note = await screen.findByText(`${t('security.settings.relockNote')} ${t('security.settings.notificationsNote')}`);
    expect(note).toHaveTextContent(t('security.settings.notificationsNote'));
    expect(note).toHaveTextContent('Protège l’app, pas le texte des notifications (Réglages iOS › Notifications).');
  });
});
