import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tMeasurementRhythm } from '../../i18n/measurementRhythmText';
import { createFakeNotificationScheduler, type NotificationScheduler } from '../../platform/notifications';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { MeasurementRhythmSettings } from './measurementRhythm/MeasurementRhythmSettings';

/**
 * PLUS-0324, lot A de l'inventaire : rythme des mesures (monté dans Progrès › Corps, code sous src/features/settings/measurementRhythm).
 * iPhone : choix du rythme, interrupteur et aide du rappel ; PC : statut du rappel ; lecture des réglages en échec. Valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003a3' as DeviceId;
const NOW = '2026-11-12T09:00:00.000Z';
let db: TestDb;

const mount = (notifications?: NotificationScheduler, data: TestDb['data'] = db.data) =>
  render(
    <AppContainerProvider
      container={createAppContainer({
        clock: db.clock,
        hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
        data,
        platform: { runtime: 'web', os: notifications ? 'ios' : 'other' },
        ...(notifications ? { notifications, notificationClock: { nowMs: () => Date.parse(NOW), zone: () => 'Europe/Paris' } } : {}),
      })}
    >
      <MeasurementRhythmSettings samples={[{ kind: 'waist', day: '2026-11-09' as LocalDate }]} />
    </AppContainerProvider>,
  );

beforeEach(async () => {
  db = await openBaseDb(DEVICE, NOW);
  await (await db.data.repos.measurements()).save('2026-11-09' as LocalDate, 'waist', 80);
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('aucune requête réseau attendue'))));
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.close();
});

describe('PLUS-0324 lot A : rythme des mesures', () => {
  it('plus.rythme-mesures.rythme.rythme, rappel, rappel-aide : iPhone, choix segmenté 7 / 14 / 28 jours, interrupteur et aide du rappel', async () => {
    mount(createFakeNotificationScheduler());
    const group = await screen.findByRole('radiogroup', { name: 'Rythme des mesures' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Chaque semaine' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Toutes les 2 semaines' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Toutes les 4 semaines' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Chaque semaine' })).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByRole('switch', { name: 'Rappel le matin du jour prévu' })).toBeInTheDocument();
    expect(screen.getByText('Notification à 09:00 sur cet iPhone, sans zone ni valeur.')).toBeInTheDocument();
    expect(screen.queryByText('Le rappel est émis sur l’iPhone.')).toBeNull();
  });

  it('plus.rythme-mesures.rythme.rappel-pc : PC, statut du rappel, aucun interrupteur', async () => {
    mount();
    expect(await screen.findByText('Le rappel est émis sur l’iPhone.')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Rappel le matin du jour prévu' })).toBeNull();
  });

  it('plus.rythme-mesures.rythme.lecture-echec : réglages illisibles, « Réessayer »', async () => {
    const settings = new Proxy(db.data.repos.settings, {
      get: (target, key, receiver) => (key === 'get' ? async () => Promise.reject(new Error('lecture refusée (test)')) : Reflect.get(target, key, receiver)),
    });
    const repos = new Proxy(db.data.repos, { get: (target, key, receiver) => (key === 'settings' ? settings : Reflect.get(target, key, receiver)) });
    mount(createFakeNotificationScheduler(), { ...db.data, repos });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/^Réglages du rythme illisibles : rien n’a été modifié\./);
    expect(screen.getByText('Réglages du rythme illisibles : rien n’a été modifié.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });

  it('plus.rythme-mesures.rythme.rappel-permission : notifications refusées au moment d’activer le rappel', async () => {
    const scheduler = createFakeNotificationScheduler();
    scheduler.setPermission('denied');
    scheduler.setPermissionAnswer('denied');
    mount(scheduler);
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Chaque semaine' })).toHaveAttribute('aria-checked', 'true'));
    fireEvent.click(screen.getByRole('switch', { name: tMeasurementRhythm('reminderLabel') }));
    await waitFor(() => expect(screen.getByText(tMeasurementRhythm('reminderPermission'))).toBeInTheDocument());
  });
});
