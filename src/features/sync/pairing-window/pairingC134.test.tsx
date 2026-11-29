// @vitest-environment jsdom
// DATA-0311b (C-134) : fenêtre d'appairage. Couleurs fixes prises dans tokens.css (plus d'exemption, plus de palette recopiée), secrets
// effacés quand le dessin du QR échoue (le QR et la clé de secours ne survivent pas à l'échec), case du QR jamais vide (texte i18n).
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { afterEach, describe, expect, it } from 'vitest';
import { syncPairingWindowFr } from '../../../i18n/fr.syncPairing';
import { SyncPlatformError } from '../../../platform/sync';
import type { PairingPlatform } from './pairingPlatform';
import { createSecretSlot, PairingView } from './PairingView';

const T = syncPairingWindowFr;
const HERE = dirname(fileURLToPath(import.meta.url));
const SYNC = join(HERE, '..');
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const T0 = 1_800_000_000_000;

const platform: PairingPlatform = {
  pairingPayload: () => Promise.resolve({ qrText: 'SPPAIR1.fake', recoveryKey: 'SP1-AAAAA-BBBBB-CCCCC', expiresAt: T0 + 5 * 60_000 }),
  closePairing: () => Promise.resolve(),
  import: () => Promise.reject(new SyncPlatformError('invalid-pairing')),
};

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(cleanup);

describe('C-134 couleurs de l’appairage', () => {
  it('aucune couleur hexadécimale dans les feuilles et les vues de features/sync : les fixes sont des jetons de tokens.css', () => {
    const files = [...readdirSync(SYNC).map((n) => join(SYNC, n)), ...readdirSync(HERE).map((n) => join(HERE, n))].filter((f) => /\.(css|tsx)$/.test(f) && !f.endsWith('.test.tsx'));
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => ({ line: line.trim(), at: `${file.slice(SYNC.length + 1)}:${String(i + 1)}` }))
        .filter(({ line }) => HEX.test(line) && !line.startsWith('/*') && !line.startsWith('*') && !line.startsWith('//'))
        .map(({ at, line }) => `${at} ${line}`),
    );
    expect(offenders).toEqual([]);
  });

  it('les jetons fixes de l’appairage sont déclarés une seule fois, dans tokens.css', () => {
    const tokens = readFileSync(join(HERE, '..', '..', '..', 'ui', 'theme', 'tokens.css'), 'utf8');
    for (const name of ['--ct-pair-qr-surface', '--ct-pair-qr-ink', '--ct-pair-print-ink', '--ct-pair-scan-bg']) {
      expect(tokens.match(new RegExp(`${name}:`, 'g'))?.length, name).toBe(1);
    }
  });

  it('noHardCodedColors n’exempte plus pairing.css', () => {
    expect(readFileSync(join(HERE, '..', '..', '..', 'ui', 'theme', 'noHardCodedColors.test.ts'), 'utf8')).not.toContain('pairing-window/pairing.css');
  });
});

describe('C-134 états du QR', () => {
  it('dessin du QR impossible : secrets effacés, ni QR ni clé de secours, message d’échec', async () => {
    const slot = createSecretSlot();
    render(<PairingView platform={platform} now={() => T0} slot={slot} loadQr={() => Promise.reject(new Error('chunk'))} />);
    await flush();
    expect(screen.getByRole('status')).toHaveTextContent(T.window.loadFailed);
    expect(slot.peek()).toBeNull();
    expect(screen.queryByTestId('pairing-recovery-key')).toBeNull();
    expect(screen.queryByRole('img', { name: T.window.qrLabel })).toBeNull();
  });

  it('QR pas encore dessiné : la case porte un texte i18n, jamais un marqueur vide', async () => {
    render(<PairingView platform={platform} now={() => T0} loadQr={() => new Promise(() => undefined)} />);
    await flush();
    expect(screen.getByText(T.window.qrPreparing)).toBeInTheDocument();
  });

  it('QR dessiné : fond et encre par classes (jetons), sans couleur dans les attributs', async () => {
    const { container } = render(<PairingView platform={platform} now={() => T0} loadQr={() => Promise.resolve(qrcode)} />);
    await flush();
    const svg = screen.getByRole('img', { name: T.window.qrLabel });
    expect(svg.querySelector('[fill]')).toBeNull();
    expect(container.querySelector('.ct-pair__qrSurface')).not.toBeNull();
    expect(container.querySelector('.ct-pair__qrInk')).not.toBeNull();
  });
});
