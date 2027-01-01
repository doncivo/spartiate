import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { SyncErrorCode } from '../../domain/sync/format';
import { isPermanentSyncError } from '../../domain/sync/errorFamily';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemorySyncPlatform } from '../../platform/sync/memory';
import { SyncPlatformError, type SyncPlatform } from '../../platform/sync/types';
import { INITIAL_STATUS } from '../../sync/status';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncSettingsSection } from './SyncSettingsSection';
import { statusLine } from './syncText';

/**
 * AUDIT-SYNC, SY-3, relecture sync-icloud de 8aba1ea7c : `folder.json` abîmé (`folder-record-invalid`) demande de rechoisir le MÊME dossier ;
 * en suivre un autre séparerait les deux appareils. Un dossier réellement inutilisable (`unsafe-folder`) garde son texte.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c3' as DeviceId;
const CODE: SyncErrorCode = 'folder-record-invalid';
const TEXT = 'Le réglage du dossier de synchro est abîmé sur cet appareil : choisis de nouveau le même dossier, celui de tes autres appareils';

describe('SY-3 : folder.json abîmé, dossier à rechoisir à l’identique', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });
  const lineFor = (errorCode: SyncErrorCode): string => statusLine({ ...INITIAL_STATUS, phase: 'error', errorCode, devices: [] }, Date.parse('2026-10-05T08:00:00.000Z'));

  it('ligne d’état : le même dossier, jamais un autre ; erreur permanente', () => {
    expect(lineFor(CODE)).toBe(TEXT);
    expect(lineFor('unsafe-folder')).toBe('Ce dossier ne peut pas servir à la synchronisation : choisis-en un autre');
    expect(isPermanentSyncError(CODE)).toBe(true);
  });

  it('section Synchronisation : même texte, avec « Choisir le dossier »', async () => {
    const base = createMemorySyncPlatform();
    const platform: SyncPlatform = { ...base, folder: { ...base.folder, info: () => Promise.reject(new SyncPlatformError(CODE)) } };
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, syncPlatform: platform });
    render(
      <AppContainerProvider container={container}>
        <SyncSettingsSection platform={platform} />
      </AppContainerProvider>,
    );
    expect(await screen.findByText(TEXT)).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: 'Choisir le dossier de synchronisation' })).toBeInTheDocument();
  });
});
