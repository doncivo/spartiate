// PLUS-0324 (lot B) : preuves des éléments d'inventaire de la fenêtre d'association du PC (PairingView, RecoveryKeyEntry), chacun dans
// l'état qui l'affiche (instance `show` : QR et clé de secours ; instance `import` : saisie de la clé de secours).
import { cleanup, render, screen } from '@testing-library/react';
import qrcode from 'qrcode-generator';
import { afterEach, describe, expect, it } from 'vitest';
import { epochId, type DeviceAck } from '../../../domain/sync/format';
import type { DeviceId, Hlc } from '../../../domain/types';
import { MemorySyncFolder, createMemorySyncPlatform, type MemorySyncPlatform } from '../../../platform/sync';
import { reducePairingPlatform } from './pairingPlatform';
import { PairingView, PairingWindow } from './PairingView';

const A = '3f2b8c1e-5a7d-4e9b-9c2a-1b2c3d4e53c1' as DeviceId;
const B = '7d4e1a2b-3c5f-4a6b-8d7e-9f0a1b2c33c2' as DeviceId;
const E1 = epochId(1, A);
const hlc = (ms: number): Hlc => `${String(ms).padStart(15, '0')}-0000-${A}` as Hlc;
const nowMs = 1_800_000_000_000;
const now = (): number => nowMs;

/** PC lié, avec sa clé et un journal publié. */
async function pc(folder: MemorySyncFolder): Promise<MemorySyncPlatform> {
  const p = createMemorySyncPlatform({ folder, nowMs: now });
  await p.folder.choose();
  await p.bindDevice(A);
  await p.key.create();
  await p.appendJournal({ epoch: E1, segment: 1, expectRecords: 0, sv: 14, maxHlc: hlc(10), records: ['{"k":"ops","n":1}'] });
  await p.writeState({ sv: 14, state: { deviceId: A, platform: 'windows', appVersion: '0.1.1', sm: 1, sv: 14, epoch: E1, stateSeq: 1, head: { epoch: E1, segment: 1, record: 1, hlc: hlc(10), stateSeq: 1 }, acks: new Map<DeviceId, DeviceAck>(), snapshot: null, purgeHorizon: null, lastSyncHlc: hlc(1_000), forgotten: [], reset: null } });
  return p;
}

afterEach(() => cleanup());

describe('Fenêtre d’association du PC', () => {
  it('plus.association-fenetre-pc.fenetre.fenetre : QR code, clé de secours, validité, renouveler, imprimer, annuler', async () => {
    const platform = await pc(new MemorySyncFolder());
    await platform.key.openPairing('show');
    render(<PairingView platform={reducePairingPlatform(platform.key)} now={now} loadQr={() => Promise.resolve(qrcode)} print={() => undefined} />);
    expect(await screen.findByRole('img', { name: 'QR code d’association' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Associer l’iPhone' })).toBeInTheDocument();
    expect(screen.getByTestId('pairing-recovery-key').textContent).toMatch(/^SP1(-[0-9A-Z]{5})+$/);
    expect(screen.getByTestId('pairing-validity')).toHaveTextContent('Code valable 5 minutes');
    expect(screen.getByRole('button', { name: 'Imprimer la clé de secours' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuler et fermer la fenêtre d’association' })).toBeInTheDocument();
  });

  it('plus.association-fenetre-pc.fenetre.saisie-cle : instance import, saisie de la clé de secours', async () => {
    const folder = new MemorySyncFolder();
    const a = await pc(folder);
    await a.key.openPairing('show');
    await a.key.pairingPayload();
    await a.key.closePairing();
    const b = createMemorySyncPlatform({ folder, nowMs: now });
    await b.folder.choose();
    await b.bindDevice(B);
    await b.key.openPairing('import');
    render(<PairingWindow platform={reducePairingPlatform(b.key)} now={now} />);
    expect(await screen.findByLabelText('Clé de secours')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByRole('heading', { level: 1, name: 'Associer cet appareil' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Associer' })).toBeInTheDocument();
  });
});
