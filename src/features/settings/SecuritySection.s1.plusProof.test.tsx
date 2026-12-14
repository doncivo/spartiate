import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeAuthenticator, guardAuthenticator, type BiometricStatus } from '../../platform/biometric';
import { t } from '../../i18n';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { LockScreen } from '../security/LockScreen';
import { resetAppLockStore, useAppLockStore } from '../security/appLockStore';
import { SecuritySection } from './SecuritySection';

/** PLUS-0324 (lot s1) : libellés et messages de la ligne de verrou de Plus, écran de verrou (états construits par le store de verrou). */
const DEVICE = '60000000-0000-4000-8000-0000000003d1' as DeviceId;

describe('Plus : verrouillage (lot s1)', () => {
  let db: TestDb;
  const mount = (status?: BiometricStatus) =>
    render(
      <AppContainerProvider
        container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, authenticator: guardAuthenticator(createFakeAuthenticator(status)) })}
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

  it('autre biométrie que Face ID : « Verrouillage par biométrie »', async () => {
    mount({ kind: 'touch-id', biometryAvailable: true, passcode: 'set', code: null });
    expect(await screen.findByRole('switch', { name: t('security.settings.rowBiometry') })).toBeInTheDocument();
  });

  it('seul le code de l’iPhone disponible : « Verrouillage par code de l’iPhone »', async () => {
    mount({ kind: 'none', biometryAvailable: false, passcode: 'set', code: 'not-enrolled' });
    expect(await screen.findByRole('switch', { name: t('security.settings.rowPasscode') })).toBeInTheDocument();
  });

  it('refus à la désactivation : « Le verrouillage n’a pas été désactivé »', async () => {
    mount();
    await screen.findByRole('switch');
    act(() => useAppLockStore.setState({ settingsMessage: { main: 'notDisabled', detail: null, code: null } }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('security.settings.notDisabled'));
  });
  it('aucun code défini : détail sous le message', async () => {
    mount();
    await screen.findByRole('switch');
    act(() => useAppLockStore.setState({ settingsMessage: { main: 'notEnabled', detail: 'noPasscode', code: null } }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('security.settings.noPasscode'));
  });
  it('non pris en charge : détail avec le code', async () => {
    mount();
    await screen.findByRole('switch');
    act(() => useAppLockStore.setState({ settingsMessage: { main: 'notEnabled', detail: 'unsupported', code: 'not-available' } }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('security.settings.unsupported', { code: 'not-available' }));
  });
  it('réglage non enregistré : détail', async () => {
    mount();
    await screen.findByRole('switch');
    act(() => useAppLockStore.setState({ settingsMessage: { main: 'notDisabled', detail: 'saveFailed', code: null } }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('security.settings.saveFailed'));
  });
  it('écran de verrou : titre, Déverrouiller, Désactiver le verrouillage puis sa confirmation', async () => {
    useAppLockStore.setState({ noPasscodeExit: true, phase: 'locked' });
    render(<LockScreen />);
    expect(screen.getByRole('heading', { level: 1, name: t('security.lock.title') })).toBeInTheDocument();
    expect(screen.getByText(t('security.lock.unlock'))).toBeInTheDocument();
    const disable = screen.getByRole('button', { name: t('security.lock.disable') });
    expect(disable).toBeInTheDocument();
    act(() => disable.click());
    expect(await screen.findByText(t('security.lock.disableConfirmTitle'))).toBeInTheDocument();
  });
});
