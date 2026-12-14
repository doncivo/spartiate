// PLUS-0324 (survivants) : Plus › Données › Sauvegarde automatique : résumé d'une sauvegarde plus ancienne, bouton « Restaurer ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemoryBackup, type BackupVersion } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { BackupRow } from './BackupRow';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003f3');
const local = (iso: string): number => new Date(iso).getTime();
const VERSIONS: BackupVersion[] = [
  { name: 'spartiate-daily-20261207.db', kind: 'daily', stamp: '20261207', size: 40_960, modifiedMs: local('2026-12-07T03:12:00'), schemaVersion: 14 },
  { name: 'spartiate-daily-20261206.db', kind: 'daily', stamp: '20261206', size: 40_960, modifiedMs: local('2026-12-06T03:12:00'), schemaVersion: 14 },
];

describe('Plus › Sauvegarde automatique (survivants)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clock = createManualClock(local('2026-12-09T10:00:00'));
    const backups = createMemoryBackup({ versions: VERSIONS, nowMs: () => clock.nowMs() });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
    render(
      <AppContainerProvider container={container}>
        <BackupRow />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  it('plus.sauvegarde.ligne.resume-autre : la dernière sauvegarde date d’il y a plus d’un jour, le résumé dit la date, l’heure et le nombre de versions', async () => {
    expect(await screen.findByText('7 déc. 03:12 · 2 versions')).toBeInTheDocument();
  });

  it('plus.sauvegarde.ligne.restaurer : le bouton de la ligne affiche « Restaurer »', async () => {
    expect(await screen.findByText('Restaurer')).toBeInTheDocument();
  });
});
