// @vitest-environment jsdom
// PLUS-0324 (lot B) : preuves des éléments d'inventaire de l'écran « Associer au PC » de l'iPhone (IosPairingScreen), chacun dans l'état qui l'affiche.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

function open(platform: SyncPlatform): void {
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync: createFakeSyncService(), syncPlatform: platform, platform: { runtime: 'tauri', os: 'ios' } });
  render(
    <AppContainerProvider container={container}>
      <IosPairingScreen platform={platform} onClose={() => undefined} />
    </AppContainerProvider>,
  );
}

async function phoneWithFolder(): Promise<MemorySyncPlatform> {
  const phone = await world.device('ios', SELF, true);
  phone.testing.setCameraPermission('granted');
  return phone;
}

describe('Associer au PC (iPhone sans clé)', () => {
  it('plus.association-iphone.ecran.etape-camera et .etape-cle : étapes 2 et 3 de la liste', async () => {
    open(await phoneWithFolder());
    expect(await screen.findByRole('button', { name: SCAN })).toBeInTheDocument();
    expect(screen.getByText('Autorisation caméra accordée')).toBeInTheDocument();
    // Clé citée (et non son texte, préfixe de celui de l’étape « receiving », jamais affichée).
    expect(screen.getByText(t('sync.pairing.ios.stepKey'))).toBeInTheDocument();
  });

  it('plus.association-iphone.ecran.etape-dossier, camera-explication : étape 1 de la liste et explication de la caméra', async () => {
    open(await phoneWithFolder());
    expect(await screen.findByText(t('sync.pairing.ios.cameraExplain'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.ios.stepFolder'))).toBeInTheDocument();
  });

  it('plus.association-iphone.ecran.viser : consigne pendant le scan', async () => {
    const phone = await phoneWithFolder();
    const scanning: SyncPlatform = { ...phone, key: { ...phone.key, scanAndImport: () => new Promise<never>(() => undefined) } };
    open(scanning);
    fireEvent.click(await screen.findByRole('button', { name: SCAN }));
    expect(await screen.findByText('Place le code affiché sur le PC dans le cadre')).toBeInTheDocument();
  });

  it('plus.association-iphone.ecran.reception : après un scan réussi, « Réception de la clé de chiffrement… » est rendu, puis l’écran passe à « Cet iPhone est associé au PC »', async () => {
    const phone = await phoneWithFolder();
    const imported: SyncPlatform = { ...phone, key: { ...phone.key, scanAndImport: () => Promise.resolve({ kind: 'imported', result: { kid: '0123456789abcdef', pairedBy: null, epoch: null } }) } };
    // Chaque état du DOM est relevé : le texte de réception doit avoir existé avant celui de fin (un rendu groupé les confondait).
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      const text = document.body.textContent ?? '';
      if (text.includes(t('sync.pairing.ios.receiving'))) seen.push('receiving');
      if (text.includes(t('sync.pairing.ios.done'))) seen.push('done');
    });
    open(imported);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    fireEvent.click(await screen.findByRole('button', { name: SCAN }));
    expect(await screen.findByText(t('sync.pairing.ios.done'))).toBeInTheDocument();
    observer.disconnect();
    expect(seen[0]).toBe('receiving');
    expect(seen).toContain('done');
  });
});
