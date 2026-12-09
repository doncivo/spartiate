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
 * PLUS-0324, lot A de l'inventaire : Plus › À propos › Journaux › Outils de test › « Tester le minuteur (60 s) ». Chaque état (aide iPhone ou PC,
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

describe('PLUS-0324 lot A : outils de test › minuterie', () => {
  it('plus.test-minuterie.ligne.aide-iphone : aide de l’iPhone au repos (tTimer rowHint)', async () => {
    open('ios');
    expect(await screen.findByText('Éprouve la Live Activity (écran verrouillé, Dynamic Island) et la notification de fin.')).toBeInTheDocument();
    expect(screen.getByText(tTimer('rowHint'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.aide-pc : aide du PC au repos', async () => {
    open('other');
    expect(await screen.findByText('Minuteur dans l’app. Sur l’iPhone, il s’affiche aussi sur l’écran verrouillé et dans la Dynamic Island.')).toBeInTheDocument();
    expect(screen.queryByText(tTimer('rowHint'))).toBeNull();
  });

  it('plus.test-minuterie.ligne.restant : minuterie en cours, temps restant (role=timer) « 1:00 »', async () => {
    open('ios');
    await launch();
    expect(await screen.findByRole('timer')).toHaveTextContent(/^1:00$/);
    expect(screen.queryByText(tTimer('rowHint'))).toBeNull();
  });

  it('plus.test-minuterie.ligne.notif-echec : notification non programmée', async () => {
    open('ios', { scheduled: false });
    await launch();
    expect(await screen.findByText('La notification n’a pas pu être programmée : aucune notification ne sonnera.')).toHaveAttribute('role', 'alert');
  });

  it('plus.test-minuterie.ligne.live-echec : Live Activity en échec au démarrage', async () => {
    open('ios', { start: { started: false, reason: 'failed', error: null } });
    await launch();
    expect(await screen.findByText('La Live Activity n’a pas pu démarrer : le minuteur reste dans l’app.')).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.live-desactivee : Live Activity indisponible, désactivée', async () => {
    open('ios', { availability: { available: false, reason: 'disabled', error: null } });
    await launch();
    expect(
      await screen.findByText('Les Live Activities sont désactivées pour Spartiate, ou absentes de cette installation (Réglages › Spartiate › Live Activities).'),
    ).toBeInTheDocument();
    expect(screen.queryByText(tTimer('liveReasonUnknown'))).toBeNull();
  });

  it('plus.test-minuterie.ligne.live-inconnue : Live Activity indisponible, raison inconnue', async () => {
    open('ios', { availability: { available: false, reason: 'unknown', error: null } });
    await launch();
    expect(await screen.findByText('Le système n’a pas dit pourquoi.')).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.arret-echec : la Live Activity ne se ferme pas à l’arrêt', async () => {
    open('ios', { end: { ended: false, error: null } });
    await launch();
    fireEvent.click(await screen.findByRole('button', { name: tTimer('stop') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^La Live Activity ne s’est pas fermée : rouvre l’app ou ferme-la depuis l’écran verrouillé\.$/);
  });

  it('plus.test-minuterie.ligne.notif-planifiee, live-demarree : iPhone, notification programmée et Live Activity démarrée', async () => {
    open('ios');
    await launch();
    expect(await screen.findByText(tTimer('notificationScheduled'))).toBeInTheDocument();
    expect(screen.getByText(tTimer('liveStarted'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.notif-refusee : notifications refusées, dit en alerte', async () => {
    open('ios', { permission: 'denied' });
    await launch();
    expect(await screen.findByText(tTimer('notificationDenied'))).toHaveAttribute('role', 'alert');
  });

  it('plus.test-minuterie.ligne.live-indisponible : Live Activity indisponible, le minuteur reste dans l’app', async () => {
    open('ios', { availability: { available: false, reason: 'disabled', error: null } });
    await launch();
    expect(await screen.findByText(tTimer('liveUnavailable'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.pc-seulement : sur PC, aucune notification système', async () => {
    open('other');
    await launch();
    expect(await screen.findByText(tTimer('pcOnly'))).toBeInTheDocument();
  });
});
