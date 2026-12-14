// PLUS-0324 (survivants) : feuille « Restaurer une sauvegarde » : introduction et état vide, en français littéral.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemoryBackup, type BackupVersion } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { BackupRow } from './BackupRow';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003f4');
const local = (iso: string): number => new Date(iso).getTime();
const VERSION: BackupVersion = { name: 'spartiate-daily-20261207.db', kind: 'daily', stamp: '20261207', size: 40_960, modifiedMs: local('2026-12-07T03:12:00'), schemaVersion: 14 };

beforeAll(async () => {
  await import('./restoreFlow');
});

describe('Plus › Restaurer : feuille (survivants)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
    await db.close();
  });

  async function openSheet(versions: BackupVersion[]): Promise<HTMLElement> {
    const clock = createManualClock(local('2026-12-09T10:00:00'));
    const backups = createMemoryBackup({ versions, nowMs: () => clock.nowMs() });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
    render(
      <AppContainerProvider container={container}>
        <BackupRow />
      </AppContainerProvider>,
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Restaurer une sauvegarde' }));
    });
    return screen.findByRole('dialog', { name: 'Restaurer une sauvegarde' });
  }

  it('plus.restaurer.feuille.intro : la feuille dit comment choisir la version', async () => {
    const dialog = await openSheet([VERSION]);
    expect(await within(dialog).findByText('Choisis la version à retrouver. Les plus récentes sont en premier.')).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.vide-texte : sans sauvegarde, la feuille explique la copie quotidienne', async () => {
    const dialog = await openSheet([]);
    expect(await within(dialog).findByText('Une copie est faite automatiquement chaque jour. Tu peux en faire une tout de suite.')).toBeInTheDocument();
  });
});
