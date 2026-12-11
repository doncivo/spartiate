// PLUS-0324 (lot B, preuves strictes) : écran « Associer au PC » de l'iPhone, étape terminée : bouton « Fermer ».
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { t } from '../../i18n';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { SyncPlatform } from '../../platform/sync';
import { PAIRING_PHONE_ID as SELF, publishedPcFolder } from '../../../tests/fixtures/pairingWorld';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { IosPairingScreen } from './IosPairingScreen';
import { createFakeSyncService } from './testKit';

const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Associer au PC : fin', () => {
  it('plus.association-iphone.ecran.fermer : une fois associé, l’écran propose « Fermer »', async () => {
    const world = await publishedPcFolder(() => db.clock.nowMs());
    const phone = await world.device('ios', SELF, true);
    phone.testing.setCameraPermission('granted');
    const imported: SyncPlatform = { ...phone, key: { ...phone.key, scanAndImport: () => Promise.resolve({ kind: 'imported', result: { kid: '0123456789abcdef', pairedBy: null, epoch: null } }) } };
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync: createFakeSyncService(), syncPlatform: imported, platform: { runtime: 'tauri', os: 'ios' } });
    render(
      <AppContainerProvider container={container}>
        <IosPairingScreen platform={imported} onClose={() => undefined} />
      </AppContainerProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la caméra et scanner le code d’association' }));
    expect(await screen.findByText(t('sync.pairing.ios.close'))).toBeInTheDocument();
  });
});
