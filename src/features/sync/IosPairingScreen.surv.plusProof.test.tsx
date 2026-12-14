// @vitest-environment jsdom
// PLUS-0324 (survivants des mutants) : écran « Associer au PC » de l'iPhone : « Choisir le dossier » (sans dossier) et « Annuler » du scan.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { MemorySyncPlatform, SyncPlatform } from '../../platform/sync';
import { PAIRING_PHONE_ID as SELF, publishedPcFolder, type PcWorld } from '../../../tests/fixtures/pairingWorld';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { IosPairingScreen } from './IosPairingScreen';
import { createFakeSyncService } from './testKit';

const NOW = '2026-12-09T08:00:00.000Z';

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
async function phone(chosen: boolean): Promise<MemorySyncPlatform> {
  const p = await world.device('ios', SELF, chosen);
  p.testing.setCameraPermission('granted');
  return p;
}

describe('Associer au PC (survivants)', () => {
  it('plus.association-iphone.ecran.choisir-dossier : sans dossier choisi, le bouton dit « Choisir le dossier »', async () => {
    open(await phone(false));
    const button = await screen.findByRole('button', { name: 'Choisir le dossier iCloud Drive / Spartiate' });
    expect(button.textContent).toBe('Choisir le dossier');
  });

  it('plus.association-iphone.ecran.annuler-scan : pendant le scan, le bouton dit « Annuler »', async () => {
    const p = await phone(true);
    const scanning: SyncPlatform = { ...p, key: { ...p.key, scanAndImport: () => new Promise<never>(() => undefined) } };
    open(scanning);
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la caméra et scanner le code d’association' }));
    const button = await screen.findByRole('button', { name: 'Annuler le scan' });
    expect(button.textContent).toBe('Annuler');
  });
});
