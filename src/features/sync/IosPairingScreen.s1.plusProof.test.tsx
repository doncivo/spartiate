// @vitest-environment jsdom
// PLUS-0324 (lot s1) : écran « Associer au PC » de l'iPhone : titre, aide, dossier d'abord, scanner, réception, clé de secours.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { t } from '../../i18n';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { MemorySyncPlatform, SyncPlatform } from '../../platform/sync';
import { PAIRING_PHONE_ID as SELF, publishedPcFolder, type PcWorld } from '../../../tests/fixtures/pairingWorld';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { IosPairingScreen } from './IosPairingScreen';
import { createFakeSyncService } from './testKit';

const NOW = '2026-12-09T08:00:00.000Z';
const SCAN = 'Ouvrir la caméra et scanner le code d’association';

let db: TestDb;
let world: PcWorld;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  world = await publishedPcFolder(() => db.clock.nowMs());
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function open(platform: SyncPlatform, sync = createFakeSyncService()): void {
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, platform: { runtime: 'tauri', os: 'ios' } });
  render(
    <AppContainerProvider container={container}>
      <IosPairingScreen platform={platform} onClose={() => undefined} />
    </AppContainerProvider>,
  );
}
async function phone(chosen: boolean): Promise<MemorySyncPlatform> {
  const p = await world.device('ios', SELF, chosen);
  p.testing.setCameraPermission('granted');
  return p;
}

describe('Associer au PC (iPhone sans clé), lot s1', () => {
  it('plus.association-iphone.ecran.titre, aide et dossier-dabord : sans dossier choisi', async () => {
    open(await phone(false));
    expect(await screen.findByRole('heading', { level: 1, name: t('sync.pairing.ios.title') })).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.ios.hint'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.ios.folderFirst'))).toBeInTheDocument();
  });

  it('plus.association-iphone.ecran.scanner et cle-de-secours : dossier choisi, caméra autorisée', async () => {
    open(await phone(true));
    expect(await screen.findByText(t('sync.pairing.ios.scan'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.ios.recovery'))).toBeInTheDocument();
  });

  it('plus.association-iphone.ecran.reception : après un scan réussi, « Réception de la clé de chiffrement… » reste affichée jusqu’à la fin de l’association, puis l’écran passe à « Cet iPhone est associé au PC »', async () => {
    const p = await phone(true);
    const imported: SyncPlatform = { ...p, key: { ...p.key, scanAndImport: () => Promise.resolve({ kind: 'imported', result: { kid: '0123456789abcdef', pairedBy: null, epoch: null } }) } };
    const sync = createFakeSyncService();
    sync.hold = true; // le cycle lancé par l'association dure : la réception n'est pas finie
    open(imported, sync);
    fireEvent.click(await screen.findByRole('button', { name: SCAN }));
    expect(await screen.findByText(t('sync.pairing.ios.receiving'))).toBeInTheDocument();
    await act(async () => { for (let i = 0; i < 25; i += 1) await Promise.resolve(); }); // microtâches de la promesse du scan, sans délai réel
    expect(sync.calls).toEqual(['manual']);
    expect(screen.queryByText(t('sync.pairing.ios.done'))).toBeNull();
    expect(screen.getByText(t('sync.pairing.ios.receiving'))).toBeInTheDocument();
    sync.release();
    expect(await screen.findByText(t('sync.pairing.ios.done'))).toBeInTheDocument();
    expect(screen.queryByText(t('sync.pairing.ios.receiving'))).toBeNull();
  });
});
