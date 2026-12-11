// PLUS-0324 (lot B) : preuves des éléments d'inventaire de la feuille Restaurer (BackupSheet, Plus › Données › Restaurer), chacun dans
// l'état qui l'affiche.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock, type ManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemoryBackup, type BackupVersion, type MemoryBackup } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { tBackupRestore } from '../../i18n/backupRestoreText';
import { BackupRow } from './BackupRow';
import { BackupSheet } from './BackupSheet';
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

describe('Feuille des sauvegardes', () => {
  it('plus.restaurer.feuille.sauvegarde-en-cours : « Sauvegarde en cours… »', async () => {
    vi.spyOn(backups, 'createDaily').mockReturnValue(new Promise<never>(() => undefined));
    const dialog = await openSheet();
    await click(within(dialog).getByRole('button', { name: 'Sauvegarder maintenant' }));
    expect(within(dialog).getByRole('button', { name: 'Sauvegarde en cours…' })).toBeDisabled();
  });

  it('plus.restaurer.feuille.sauvegarde-echec : « La sauvegarde a échoué. Tes données ne sont pas modifiées. »', async () => {
    backups.failNext('daily', 'io');
    const dialog = await openSheet();
    await click(within(dialog).getByRole('button', { name: 'Sauvegarder maintenant' }));
    expect(await within(dialog).findByText('La sauvegarde a échoué. Tes données ne sont pas modifiées.')).toHaveAttribute('role', 'alert');
  });

  it('plus.restaurer.feuille.erreur-occupee : autre opération en cours, rien n’est modifié', async () => {
    backups.failNext('restore', 'busy');
    await restore(await openSheet());
    expect(await screen.findByText('Une autre opération est en cours (sauvegarde, restauration ou mise à jour des notifications) : réessaie dans un instant. Rien n’a été modifié.')).toBeInTheDocument();
    expect(backups.restarts.count).toBe(0);
  });

  it('plus.restaurer.feuille.voir-synchro : marqueur de synchro non écrit, « Voir la synchronisation »', async () => {
    backups.markerNext({ marker: 'failed', markerCode: 'io' });
    const dialog = await openSheet();
    await click(await within(dialog).findByRole('button', { name: /7 déc\. à 03:12/ }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restaurer' }));
    expect(await screen.findByRole('button', { name: 'Voir la synchronisation' })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESTART_ANNOUNCE_MS + 10);
    });
  });

  it('plus.restaurer.feuille.erreur-synchro-occupee : une synchronisation est en cours, rien n’est modifié', async () => {
    backups.failNext('restore', 'sync-busy');
    await restore(await openSheet());
    expect(await screen.findByText(tBackupRestore('errorSyncBusy'))).toBeInTheDocument();
    expect(backups.restarts.count).toBe(0);
  });

  it('plus.restaurer.feuille.erreur-base-ouverte : la base n’a pas pu être fermée, rien n’est modifié', async () => {
    backups.failNext('restore', 'db-open');
    await restore(await openSheet());
    expect(await screen.findByText(tBackupRestore('errorDbOpen'))).toBeInTheDocument();
    expect(backups.restarts.count).toBe(0);
  });

  it('plus.restaurer.feuille.erreur-avant-reset : sauvegarde d’avant « Repartir de zéro », refusée', async () => {
    backups.failNext('restore', 'before-reset');
    await restore(await openSheet());
    expect(await screen.findByText(tBackupRestore('errorBeforeReset'))).toBeInTheDocument();
    expect(backups.restarts.count).toBe(0);
  });

  it('plus.restaurer.feuille.chargement : tant que la liste se lit, « Chargement des versions… »', async () => {
    vi.spyOn(backups, 'list').mockReturnValue(new Promise<never>(() => undefined));
    const dialog = await openSheet();
    expect(await within(dialog).findByText('Chargement des versions…')).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.erreur-chargement : liste illisible, « Impossible de lire la liste des sauvegardes. »', async () => {
    backups.failNext('list', 'io');
    render(
      <AppContainerProvider container={container}>
        <BackupSheet onClose={() => undefined} />
      </AppContainerProvider>,
    );
    expect(await screen.findByText('Impossible de lire la liste des sauvegardes.')).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.liste : « Versions sauvegardées », une ligne par version', async () => {
    const dialog = await openSheet();
    const list = await within(dialog).findByRole('list', { name: 'Versions sauvegardées' });
    expect(within(list).getByRole('button', { name: /7 déc\. à 03:12/ })).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.etiquette-pre-restauration : une copie faite avant une restauration est étiquetée « Avant restauration »', async () => {
    backups = createMemoryBackup({ versions: [VERSION, { ...VERSION, name: 'spartiate-pre-restore-20261208.db', kind: 'pre-restore', stamp: '20261208' }], nowMs: () => clock.nowMs() });
    container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
    const dialog = await openSheet();
    expect(await within(dialog).findByText(/Avant restauration/)).toBeInTheDocument();
  });

  it('plus.restaurer.feuille.restauration-en-cours : pendant la restauration, « Restauration en cours… »', async () => {
    vi.spyOn(backups, 'restore').mockReturnValue(new Promise<never>(() => undefined));
    await restore(await openSheet());
    expect(await screen.findByText('Restauration en cours…')).toBeInTheDocument();
  });
});
