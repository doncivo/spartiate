// PLUS-0324 (lot B) : preuve de l'élément d'inventaire « refus : version incapable » de Plus › Avancé › Repartir de zéro (ResetDataScreen).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import type * as DataReset from '../../sync/dataReset';
import { tDataReset } from '../../i18n/dataResetText';
import { ResetDataScreen } from './ResetDataScreen';

// Version incapable : le moteur de remise à zéro répond `unsupported` (catalogue sans la table de remise à zéro). Le catalogue de
// production la contient toujours : l'état n'est atteint qu'en simulant cette réponse.
const refusal = vi.hoisted(() => ({ reason: 'unsupported' as 'unsupported' | 'session-open' }));
vi.mock('../../sync/dataReset', async (importOriginal) => ({
  ...(await importOriginal<typeof DataReset>()),
  resetAllData: () => Promise.resolve({ kind: 'refused', reason: refusal.reason }),
}));

const DEVICE = '60000000-0000-4000-8000-0000000003f1' as DeviceId;

describe('Repartir de zéro', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-12-09T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.repartir-de-zero.ecran.refus-version : « Cette version ne peut pas repartir de zéro. », rien n’est effacé', async () => {
    const onDone = vi.fn();
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync: null });
    render(
      <AppContainerProvider container={container}>
        <ResetDataScreen onDone={onDone} />
      </AppContainerProvider>,
    );
    fireEvent.change(screen.getByLabelText('Pour confirmer, tape EFFACER'), { target: { value: 'EFFACER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tout effacer' }));
    expect(await screen.findByText('Cette version ne peut pas repartir de zéro.')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('plus.repartir-de-zero.ecran.refus-seance : une séance est ouverte, rien n’est effacé', async () => {
    refusal.reason = 'session-open';
    const onDone = vi.fn();
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync: null });
    render(
      <AppContainerProvider container={container}>
        <ResetDataScreen onDone={onDone} />
      </AppContainerProvider>,
    );
    fireEvent.change(screen.getByLabelText('Pour confirmer, tape EFFACER'), { target: { value: 'EFFACER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tout effacer' }));
    expect(await screen.findByText(tDataReset('refusedSession'))).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    refusal.reason = 'unsupported';
  });
});
