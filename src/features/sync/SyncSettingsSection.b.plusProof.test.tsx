// PLUS-0324 (lot B, preuves strictes) : dossier de synchro de Plus : textes des boutons et erreurs, chacun dans l'état qui l'affiche.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceAck, EpochId } from '../../domain/sync/format';
import { asEntityId, type DeviceId, type Hlc, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { MemorySyncFolder, SyncPlatformError, createMemorySyncPlatform, type MemorySyncPlatform, type SyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { SyncSettingsSection } from './SyncSettingsSection';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c5');
const PC = '70000000-0000-4000-8000-0000000003c6' as DeviceId;
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function renderFor(platform: SyncPlatform, os: 'ios' | 'windows'): void {
  const sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
  const container: AppContainer = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop(), platform: { runtime: 'tauri', os } });
  render(
    <AppContainerProvider container={container}>
      <SyncSettingsSection />
    </AppContainerProvider>,
  );
}

/** Dossier où le PC a déjà publié sous sa clé ; l'appareil rendu (`kind`) l'a choisi sans clé. */
async function folderFromPc(kind: 'ios' | 'windows'): Promise<MemorySyncPlatform> {
  const folder = new MemorySyncFolder('icloud');
  const pc = createMemorySyncPlatform({ folder, nowMs: () => db.clock.nowMs() });
  await pc.folder.choose();
  await pc.key.create();
  await pc.bindDevice(PC);
  const epoch = `e0001-${PC}` as EpochId;
  const hlc = `000001759651200-0000-${PC}` as Hlc;
  await pc.appendJournal({ epoch, segment: 1, expectRecords: 0, sv: 14, maxHlc: hlc, records: ['{}'] });
  await pc.writeState({
    sv: 14,
    state: { deviceId: PC, platform: 'windows', appVersion: '0.2.1', sm: 1, sv: 14, epoch, stateSeq: 1, head: { epoch, segment: 1, record: 1, hlc, stateSeq: 1 }, acks: new Map<DeviceId, DeviceAck>(), snapshot: null, purgeHorizon: null, lastSyncHlc: hlc, forgotten: [], reset: null },
  });
  const other = createMemorySyncPlatform({ folder, platform: kind, nowMs: () => db.clock.nowMs() });
  await other.folder.choose();
  await other.bindDevice(SELF);
  return other;
}

describe('Dossier de synchro de Plus', () => {
  it('plus.dossier-synchro.ligne.choisir : dossier non configuré, bouton « Choisir »', async () => {
    renderFor(createMemorySyncPlatform(), 'windows');
    expect(await screen.findByText(t('sync.folder.choose'))).toBeInTheDocument();
  });

  it('plus.dossier-synchro.ligne.erreur-icloud-windows et plus.dossier-synchro.ligne.reessayer : iCloud arrêté sur Windows, la cause est dite et « Réessayer » est proposé', async () => {
    const memory = createMemorySyncPlatform();
    const stopped: SyncPlatform = { ...memory, folder: { ...memory.folder, info: () => Promise.reject(new SyncPlatformError('cloud-provider-stopped')) } };
    renderFor(stopped, 'windows');
    expect(await screen.findByText(t('sync.folder.errorProviderStopped'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.folder.retry'))).toBeInTheDocument();
  });

  it('plus.dossier-synchro.nouvelle-synchro.commencer : iPhone sans clé, « Commencer »', async () => {
    renderFor(await folderFromPc('ios'), 'ios');
    expect(await screen.findByText(t('sync.key.startNewAction'))).toBeInTheDocument();
  });

  it('plus.dossier-synchro.association.associer-pc-action : PC sans clé, « Associer »', async () => {
    renderFor(await folderFromPc('windows'), 'windows');
    expect(await screen.findByText(t('sync.pairing.importAction'))).toBeInTheDocument();
  });
});
