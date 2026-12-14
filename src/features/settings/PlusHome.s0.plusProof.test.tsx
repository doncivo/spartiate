import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { createMemoryBackup, type BackupVersion } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SettingsScreen } from './SettingsScreen';

/** PLUS-0324 (lot s0) : la ligne « Dernière sauvegarde » de la carte « État de l’app » reprend le résumé de la sauvegarde (iPhone). */
const DEVICE = '60000000-0000-4000-8000-0000000003d0' as DeviceId;
const local = (iso: string): number => new Date(iso).getTime();
const daily = (day: string, at: string): BackupVersion => ({ name: `spartiate-daily-${day}.db`, kind: 'daily', stamp: day, size: 51_200, modifiedMs: local(at), schemaVersion: 14 });

describe('PLUS-0324 lot s0 : carte « État de l’app », Dernière sauvegarde', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE);
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(async () => {
    cleanup();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    useAppStore.setState({ timeZone: null });
    vi.unstubAllGlobals();
    await db.close();
  });

  it('plus.cible.carte-etat.derniere-sauvegarde : sauvegarde du jour, la ligne dit « Aujourd’hui {heure} · {n} versions »', async () => {
    const clock = createManualClock(local('2026-10-05T10:00:00'));
    const backups = createMemoryBackup({ versions: [daily('20261004', '2026-10-04T21:40:00'), daily('20261005', '2026-10-05T03:12:00')], nowMs: () => clock.nowMs() });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'ios' }, backups });
    render(
      <AppContainerProvider container={container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    const card = within(await screen.findByRole('region', { name: 'État de l’app' }));
    const row = await card.findByRole('button', { name: /^Dernière sauvegarde/ });
    expect(row).toHaveTextContent(t('backup.summaryToday', { time: '03:12', count: 2 }));
    expect(row).toHaveTextContent(/^Dernière sauvegarde/);
  });
});
