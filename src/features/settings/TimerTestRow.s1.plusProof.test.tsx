// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tTimer } from '../../i18n/timerText';
import type { LiveActivity } from '../../platform/liveActivity';
import type { TimerNotifier } from '../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { TimerTestRow } from './TimerTestRow';

/** PLUS-0324 (lot s1) : minuterie de test : aide du PC, minuteur terminé, échec de lecture, erreur native, chacun cité par son texte du catalogue. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d3');
let db: TestDb;

const notifier: TimerNotifier = {
  permission: async () => 'granted',
  requestPermission: async () => 'granted',
  isPending: async () => false,
  schedule: async () => true,
  cancel: async () => undefined,
};
const liveWith = (start: Awaited<ReturnType<LiveActivity['start']>>): LiveActivity => ({
  isAvailable: async () => ({ available: true }),
  start: async () => start,
  end: async () => ({ ended: true, count: 1 }),
});
const open = (os: 'ios' | 'other', liveActivity: LiveActivity = liveWith({ started: true }), data = db.data) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data })}>
      <TimerTestRow os={os} notifier={notifier} liveActivity={liveActivity} />
    </AppContainerProvider>,
  );

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-06T10:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await db.close();
});

describe('PLUS-0324 lot s1 : outils de test › minuterie', () => {
  it('plus.test-minuterie.ligne.aide-pc : aide du PC au repos', async () => {
    open('other');
    expect(await screen.findByText(tTimer('rowHintPc'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.terminee : à l’échéance, le minuteur de test est dit terminé', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open('ios');
    fireEvent.click(await screen.findByRole('button', { name: tTimer('start') }));
    await screen.findByText('1:00');
    db.clock.advance(65_000);
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(await screen.findByText(tTimer('finished'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.echec : réglage illisible, l’échec est dit', async () => {
    const failing = { ...db.data, repos: { ...db.data.repos, settings: { ...db.data.repos.settings, get: () => Promise.reject(new Error('boom')), set: () => Promise.reject(new Error('boom')) } } } as typeof db.data;
    open('ios', undefined, failing);
    expect(await screen.findByText(tTimer('failed'))).toBeInTheDocument();
  });

  it('plus.test-minuterie.ligne.erreur-native : domaine, code et description natifs de la Live Activity', async () => {
    const native = { domain: 'com.apple.ActivityKit.ActivityInput', code: 4, description: 'Target does not include NSSupportsLiveActivities plist key' };
    open('ios', liveWith({ started: false, reason: 'failed', error: native }));
    fireEvent.click(await screen.findByRole('button', { name: tTimer('start') }));
    expect(await screen.findByText(tTimer('nativeError', { domain: native.domain, code: native.code, description: native.description }))).toBeInTheDocument();
  });
});
