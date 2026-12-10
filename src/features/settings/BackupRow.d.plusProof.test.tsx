import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { createMemoryBackup } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { BackupRow } from './BackupRow';
import { startBackupScheduler } from './backupScheduler';

/** PLUS-0324 (lot D) : ligne « Sauvegarde automatique » de Plus › Données, état d'échec (résumé en rouge et code). */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d7');

describe('Plus › Sauvegarde automatique : échec (lot D)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  async function open() {
    const clock = createManualClock(new Date('2026-10-05T10:00:00').getTime());
    const backups = createMemoryBackup({ versions: [], nowMs: () => clock.nowMs() });
    backups.failNext('daily', 'io');
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups });
    render(
      <AppContainerProvider container={container}>
        <BackupRow />
      </AppContainerProvider>,
    );
    await startBackupScheduler(container, {
      document: { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() },
      window: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
      setInterval: () => 0,
      clearInterval: () => undefined,
    }).ready;
    return screen.findByTestId('backup-summary');
  }

  it('plus.sauvegarde.ligne.resume-echec : la sauvegarde du jour échoue, le résumé dit « Dernière sauvegarde échouée » en alerte', async () => {
    const summary = await open();
    await screen.findByText(/Code : io/);
    expect(summary).toHaveTextContent(t('backup.summaryFailed'));
    expect(summary).toHaveTextContent('Dernière sauvegarde échouée');
    expect(summary).toHaveAttribute('role', 'alert');
  });

  it('plus.sauvegarde.ligne.code : le code de l’échec suit le résumé', async () => {
    const summary = await open();
    await screen.findByText(/Code : io/);
    expect(summary).toHaveTextContent(t('backup.errorCode', { code: 'io' }));
    expect(summary).toHaveTextContent('Dernière sauvegarde échouée Code : io');
  });
});
