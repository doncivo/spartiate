import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tMeasurementRhythm } from '../../i18n/measurementRhythmText';
import { createFakeNotificationScheduler } from '../../platform/notifications';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { MeasurementRhythmSettings } from './measurementRhythm/MeasurementRhythmSettings';

/** PLUS-0324 (lot s1) : rythme des mesures (monté dans Progrès › Corps) : aucune séance, aide du rappel, enregistrement en échec. */
const DEVICE = '60000000-0000-4000-8000-0000000003d5' as DeviceId;
const NOW = '2026-11-12T09:00:00.000Z';
let db: TestDb;

const mount = (samples: readonly { kind: string; day: LocalDate }[], data: TestDb['data'] = db.data) =>
  render(
    <AppContainerProvider
      container={createAppContainer({
        clock: db.clock,
        hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
        data,
        platform: { runtime: 'web', os: 'ios' },
        notifications: createFakeNotificationScheduler(),
        notificationClock: { nowMs: () => Date.parse(NOW), zone: () => 'Europe/Paris' },
      })}
    >
      <MeasurementRhythmSettings samples={samples} />
    </AppContainerProvider>,
  );

beforeEach(async () => {
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('PLUS-0324 lot s1 : rythme des mesures', () => {
  it('plus.rythme-mesures.rythme.aucune et rappel-aide : sans séance, l’aide du rappel de l’iPhone', async () => {
    mount([]);
    expect(await screen.findByText(tMeasurementRhythm('none'))).toBeInTheDocument();
    expect(screen.getByText(tMeasurementRhythm('reminderHint'))).toBeInTheDocument();
  });

  it('plus.rythme-mesures.rythme.enregistrement-echec : écriture refusée, le réglage non enregistré est dit', async () => {
    const settings = new Proxy(db.data.repos.settings, {
      get: (target, key, receiver) => (key === 'set' ? async () => Promise.reject(new Error('écriture refusée (test)')) : Reflect.get(target, key, receiver)),
    });
    const repos = new Proxy(db.data.repos, { get: (target, key, receiver) => (key === 'settings' ? settings : Reflect.get(target, key, receiver)) });
    mount([{ kind: 'waist', day: '2026-11-09' as LocalDate }], { ...db.data, repos });
    const radio = await screen.findByRole('radio', { name: 'Toutes les 2 semaines' });
    await waitFor(() => expect(radio).toBeEnabled());
    fireEvent.click(radio);
    expect(await screen.findByText(tMeasurementRhythm('saveFailed'))).toBeInTheDocument();
  });
});
