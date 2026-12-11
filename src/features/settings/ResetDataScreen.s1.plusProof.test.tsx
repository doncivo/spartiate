// PLUS-0324 (lot s1) : Plus › Repartir de zéro : effacement en cours, refus (séance, version) et échec.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import type * as DataReset from '../../sync/dataReset';
import { tDataReset } from '../../i18n/dataResetText';
import { ResetDataScreen } from './ResetDataScreen';

type Mode = 'unsupported' | 'session-open' | 'pending' | 'rejected' | 'done';
const engine = vi.hoisted(() => ({ mode: 'unsupported' as Mode }));
vi.mock('../../sync/dataReset', async (importOriginal) => ({
  ...(await importOriginal<typeof DataReset>()),
  resetAllData: () => {
    if (engine.mode === 'pending') return new Promise<never>(() => undefined);
    if (engine.mode === 'rejected') return Promise.reject(new Error('boom'));
    if (engine.mode === 'done') return Promise.resolve({ kind: 'done' });
    return Promise.resolve({ kind: 'refused', reason: engine.mode });
  },
}));

const DEVICE = '60000000-0000-4000-8000-0000000003d4' as DeviceId;

describe('Repartir de zéro, lot s1', () => {
  let db: TestDb;
  // Moteur de remise à zéro chargé à la demande par l'écran : préchargé, hors de la mesure des attentes.
  beforeAll(async () => {
    await import('../../sync/dataReset');
  }, 60_000);
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-12-09T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  async function confirmed(mode: Mode): Promise<void> {
    engine.mode = mode;
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync: null });
    render(
      <AppContainerProvider container={container}>
        <ResetDataScreen onDone={() => undefined} />
      </AppContainerProvider>,
    );
    fireEvent.change(screen.getByLabelText(tDataReset('confirmLabel')), { target: { value: 'EFFACER' } });
    fireEvent.click(screen.getByRole('button', { name: tDataReset('submit') }));
  }

  it('plus.repartir-de-zero.ecran.en-cours : le bouton dit « Effacement en cours… »', async () => {
    await confirmed('pending');
    expect(await screen.findByRole('button', { name: tDataReset('busy') })).toBeDisabled();
  });
  it('plus.repartir-de-zero.ecran.refus-seance : séance en cours', async () => {
    await confirmed('session-open');
    expect(await screen.findByText(tDataReset('refusedSession'))).toBeInTheDocument();
  });
  it('plus.repartir-de-zero.ecran.refus-version : version incapable', async () => {
    await confirmed('unsupported');
    expect(await screen.findByText(tDataReset('refusedUnsupported'))).toBeInTheDocument();
  });
  it('plus.repartir-de-zero.ecran.echec : effacement échoué', async () => {
    await confirmed('rejected');
    expect(await screen.findByText(tDataReset('failed'))).toBeInTheDocument();
  });
  it('plus.repartir-de-zero.ecran.fait : une fois effacé, l’écran le dit avant le redémarrage', async () => {
    await confirmed('done');
    expect(await screen.findByText('Tes données sont effacées. Spartiate redémarre.')).toBeInTheDocument();
  });
});
