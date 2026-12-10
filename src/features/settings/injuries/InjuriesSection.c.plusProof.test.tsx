import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { formatDayLabel } from '../../../i18n/format';
import { tInjuries } from '../../../i18n/injuriesText';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { InjuriesSection } from './InjuriesSection';

/** PLUS-0324 (lot C) : section Blessures de « Profil et poids », gêne active avec sa date de début. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003c3' as DeviceId;

describe('PLUS-0324 lot C : InjuriesSection', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-20T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.blessures.section.active-depuis : une gêne active est listée « (depuis le … ) »', async () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <InjuriesSection />
      </AppContainerProvider>,
    );
    const select = await screen.findByLabelText(tInjuries('muscle'));
    await waitFor(() => expect(within(select).getAllByRole('option').length).toBeGreaterThan(1));
    fireEvent.change(select, { target: { value: 'chest' } });
    fireEvent.click(screen.getByRole('button', { name: tInjuries('save') }));
    const active = await screen.findByRole('list', { name: tInjuries('activeTitle') });
    expect(within(active).getByRole('listitem')).toHaveTextContent(tInjuries('since', { date: formatDayLabel('2026-11-20') }));
  });
});
