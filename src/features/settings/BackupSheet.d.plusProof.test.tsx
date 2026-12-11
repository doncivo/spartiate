// PLUS-0324 (lot D) : feuille Restaurer (BackupSheet), étiquette « Avant restauration », marqueur de synchro non écrit, « Réessayer ».
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock, type ManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemoryBackup, type BackupVersion, type MemoryBackup } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { t } from '../../i18n';
import { tBackupRestore } from '../../i18n/backupRestoreText';
import { BackupRow } from './BackupRow';
import { RESTART_ANNOUNCE_MS } from './backupStore';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e1');
const local = (iso: string): number => new Date(iso).getTime();
const VERSION: BackupVersion = { name: 'spartiate-daily-20261207.db', kind: 'daily', stamp: '20261207', size: 40_960, modifiedMs: local('2026-12-07T03:12:00'), schemaVersion: 14 };

// Préchargement du module de restauration (chargé à la demande par la feuille) : la première transformation ne compte pas dans l’attente.
beforeAll(async () => {
  await import('./restoreFlow');
});

let db: TestDb;
let clock: ManualClock;
let backups: MemoryBackup;
let container: AppContainer;

beforeEach(async () => {
  db = await openTestDb(DEVICE);
  clock = createManualClock(local('2026-12-09T10:00:00'));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  backups = createMemoryBackup({ versions: [VERSION], nowMs: () => clock.nowMs() });
  container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  await db.close();
});

const click = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element);
  });

async function openSheet(): Promise<HTMLElement> {
  render(
    <AppContainerProvider container={container}>
      <BackupRow />
    </AppContainerProvider>,
  );
  await click(await screen.findByRole('button', { name: 'Restaurer une sauvegarde' }));
  return screen.findByRole('dialog', { name: 'Restaurer une sauvegarde' });
}

/** Choix de la version puis confirmation de la restauration. */
async function restore(dialog: HTMLElement): Promise<void> {
  await click(await within(dialog).findByRole('button', { name: /7 déc\. à 03:12/ }));
  await click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restaurer' }));
}

describe('Feuille des sauvegardes (lot D)', () => {
  it('plus.restaurer.feuille.etiquette-pre-restauration : une copie faite avant une restauration porte l’étiquette « Avant restauration »', async () => {
    backups = createMemoryBackup({ versions: [VERSION, { ...VERSION, name: 'spartiate-pre-restore-20261208.db', kind: 'pre-restore', stamp: '20261208' }], nowMs: () => clock.nowMs() });
    container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
    const dialog = await openSheet();
    expect(await within(dialog).findByText(t('backup.kindPreRestore'))).toHaveClass('ct-backup__tag');
    expect(within(dialog).getByText('Avant restauration')).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.marqueur-echec : la restauration est faite mais la synchro n’a pas pu être suspendue, le message porte le code', async () => {
    backups.markerNext({ marker: 'failed', markerCode: 'io' });
    const dialog = await openSheet();
    await click(await within(dialog).findByRole('button', { name: /7 déc\. à 03:12/ }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restaurer' }));
    expect(await screen.findByText(`${t('backup.markerFailed')} ${t('backup.errorCode', { code: 'io' })}`)).toBeInTheDocument();
    expect(screen.getByText('La restauration est faite, mais la synchronisation n’a pas pu être suspendue. Code : io')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESTART_ANNOUNCE_MS + 10);
    });
  });

  it('plus.restaurer.feuille.reessayer : un échec qu’un nouvel essai peut résoudre propose « Réessayer »', async () => {
    backups.failNext('restore', 'busy');
    await restore(await openSheet());
    expect(await screen.findByRole('button', { name: tBackupRestore('retry') })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});
