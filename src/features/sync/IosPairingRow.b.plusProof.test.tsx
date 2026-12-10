// PLUS-0324 (lot B, preuves strictes) : ligne « Associer au PC » de l'iPhone, caméra refusée.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { createMemorySyncPlatform, type SyncPlatform } from '../../platform/sync';
import { IosPairingRow } from './IosPairingRow';

afterEach(cleanup);

describe('Ligne « Associer au PC »', () => {
  it('plus.association.ligne.associer-au-pc, plus.association.ligne.camera-refusee et plus.association.ligne.ouvrir-reglages : libellé, refus de la caméra et accès aux réglages', async () => {
    const memory = createMemorySyncPlatform({ platform: 'ios' });
    const platform: SyncPlatform = { ...memory, key: { ...memory.key, cameraPermission: () => Promise.resolve('denied'), openCameraSettings: () => Promise.resolve() } };
    render(<IosPairingRow platform={platform} onOpen={() => undefined} />);
    expect(await screen.findByText(t('sync.pairing.ios.cameraDenied'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.ios.openSettings'))).toBeInTheDocument();
    expect(screen.getAllByText(t('sync.pairing.ios.open')).length).toBeGreaterThan(0);
  });
});
