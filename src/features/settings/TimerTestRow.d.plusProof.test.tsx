// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tTimer } from '../../i18n/timerText';
import type { LiveActivity, LiveActivityAvailability, LiveActivityEnd, LiveActivityStart } from '../../platform/liveActivity';
import type { TimerNotifier } from '../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { TimerTestRow } from './TimerTestRow';

/**
 * PLUS-0324, lot D : Plus › À propos › Journaux › Outils de test › « Tester le minuteur (60 s) ». Chaque état (aide iPhone ou PC,
 * temps restant, échecs de la notification et de la Live Activity, fermeture manquée) est construit par les faux de plateforme et cité en entier.
 */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a2');
let db: TestDb;

interface Options {
  readonly scheduled?: boolean;
  readonly permission?: 'granted' | 'denied';
  readonly availability?: LiveActivityAvailability;
  readonly start?: LiveActivityStart;
  readonly end?: LiveActivityEnd;
}
function fakes(options: Options = {}): { readonly notifier: TimerNotifier; readonly liveActivity: LiveActivity } {
  return {
    notifier: {
      permission: async () => options.permission ?? 'granted',
      requestPermission: async () => options.permission ?? 'granted',
      isPending: async () => false,
      schedule: async () => options.scheduled ?? true,
      cancel: async () => undefined,
    },
    liveActivity: {
      isAvailable: async () => options.availability ?? { available: true },
      start: async () => options.start ?? { started: true },
      end: async () => options.end ?? { ended: true, count: 1 },
    },
  };
}
const open = (os: 'ios' | 'other', options: Options = {}) => {
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  return render(
    <AppContainerProvider container={container}>
      <TimerTestRow os={os} {...fakes(options)} />
    </AppContainerProvider>,
  );
};
const launch = async () => fireEvent.click(await screen.findByRole('button', { name: tTimer('start') }));

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-06T10:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('PLUS-0324 lot D : outils de test › minuterie', () => {
  it('plus.test-minuterie.ligne.arret-echec : la Live Activity ne se ferme pas à l’arrêt, le message est dit en entier', async () => {
    open('ios', { end: { ended: false, error: null } });
    await launch();
    fireEvent.click(await screen.findByRole('button', { name: tTimer('stop') }));
    expect(await screen.findByText(tTimer('stopFailed'))).toHaveAttribute('role', 'alert');
    expect(screen.getByText('La Live Activity ne s’est pas fermée : rouvre l’app ou ferme-la depuis l’écran verrouillé.')).toBeInTheDocument();
  });
});
