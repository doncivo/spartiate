import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { createFakeNotificationScheduler, createUnavailableNotificationScheduler } from '../../../platform/notifications';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { SupplementsView } from './SupplementsView';

/** AUDIT-0.34 (SF-2) : rappels des compléments ; réglage illisible ou choix non enregistré, dits à l'écran. */
const DEVICE = '60000000-0000-4000-8000-0000000003f2' as DeviceId;
const service = { readPrefs: vi.fn(), replan: vi.fn(), requestPermissionAndReplan: vi.fn() };
vi.mock('../../notifications', () => ({ supplementNotificationsFor: () => service }));
const NAME = 'Rappels sur cet iPhone';
const UNREAD = 'Le réglage des rappels n’a pas pu être lu. Tes rappels déjà prévus sont gardés.';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-13T06:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  await db.close();
});
const open = (notifications = createFakeNotificationScheduler() as ReturnType<typeof createUnavailableNotificationScheduler>) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, notifications })}>
      <SupplementsView today={'2026-11-13' as LocalDate} />
    </AppContainerProvider>,
  );

describe('SF-2 : rappels de Compléments', () => {
  it('réglage illisible : phrase d’échec, aucun interrupteur « éteint » ; « Réessayer » relit', async () => {
    service.readPrefs.mockRejectedValueOnce(new Error('lecture')).mockResolvedValue({ v: 1, enabled: true });
    open();
    expect(await screen.findByText(UNREAD)).toHaveAttribute('role', 'alert');
    expect(screen.queryByRole('switch', { name: NAME })).toBeNull();
    service.replan.mockResolvedValue({ status: 'planned', planned: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('switch', { name: NAME })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('PC : réglage illisible, la phrase « envoyés par l’iPhone » reste seule', async () => {
    service.readPrefs.mockRejectedValue(new Error('lecture'));
    open(createUnavailableNotificationScheduler());
    expect(await screen.findByText('Les rappels sont envoyés par l’iPhone.')).toBeInTheDocument();
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('choix non enregistré : l’interrupteur garde l’état enregistré et le dit', async () => {
    service.readPrefs.mockResolvedValue({ v: 1, enabled: false });
    service.replan.mockResolvedValue({ status: 'off', planned: 0 });
    service.requestPermissionAndReplan.mockResolvedValue({ status: 'failed', planned: 0, saveFailed: true });
    open();
    fireEvent.click(await screen.findByRole('switch', { name: NAME }));
    expect(await screen.findByText('Les rappels n’ont pas pu être modifiés.')).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('switch', { name: NAME })).toHaveAttribute('aria-checked', 'false');
  });

  it('choix enregistré mais planification en échec : l’interrupteur suit le réglage, la phrase le dit', async () => {
    service.readPrefs.mockResolvedValue({ v: 1, enabled: false });
    service.replan.mockResolvedValue({ status: 'off', planned: 0 });
    service.requestPermissionAndReplan.mockResolvedValue({ status: 'failed', planned: 0 });
    open();
    fireEvent.click(await screen.findByRole('switch', { name: NAME }));
    await waitFor(() => expect(screen.getByRole('switch', { name: NAME })).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByText('Les rappels n’ont pas pu être planifiés. Réessaie plus tard.')).toBeInTheDocument();
  });
});
