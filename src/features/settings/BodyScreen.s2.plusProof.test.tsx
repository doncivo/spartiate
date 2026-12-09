import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { tBody } from '../../i18n/bodyText';
import { BodyScreen } from './BodyScreen';

/** PLUS-0324 (lot s2) : « Profil et poids » sans aucune pesée. */
const DEVICE = '60000000-0000-4000-8000-0000000003d2' as DeviceId;

describe('Plus › Profil et poids : sans pesée (lot s2)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
  });
  afterEach(async () => {
    useNavigationStore.setState({ ...INITIAL_NAVIGATION });
    cleanup();
    await db.close();
  });

  it('plus.profil.poids.dernier-poids-aucun, .liste-vide : sans pesée, le bloc POIDS le dit', async () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <BodyScreen />
      </AppContainerProvider>,
    );
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText(tBody('weightLatestNone'))).toBeInTheDocument();
    expect(within(section).getByText(tBody('weightEmpty'))).toBeInTheDocument();
  });
});
