import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { formatDayLabel } from '../../i18n/format';
import { tInjuries } from '../../i18n/injuriesText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { InjuriesSection } from './injuries/InjuriesSection';

/** PLUS-0324 (lot s1) : Profil et poids › Blessures : confirmation d'enregistrement, gêne passée avec sa date de guérison. */
const DEVICE = '60000000-0000-4000-8000-0000000003d6' as DeviceId;
const TODAY = '2026-11-20';

describe('Plus › Profil et poids › Blessures (lot s1)', () => {
  let db: TestDb;
  // Catalogue des muscles chargé à la demande : préchargé, hors de la mesure des attentes.
  beforeAll(async () => {
    await import('../../../content/exercises/muscles.json');
  }, 60_000);
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, `${TODAY}T08:00:00.000Z`);
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <InjuriesSection />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  async function declare(): Promise<void> {
    const select = await screen.findByLabelText(tInjuries('muscle'));
    await waitFor(() => expect(within(select).getAllByRole('option').length).toBeGreaterThan(1));
    fireEvent.change(select, { target: { value: 'chest' } });
    fireEvent.click(screen.getByRole('button', { name: tInjuries('save') }));
  }

  it('plus.blessures.section.enregistree : « Gêne enregistrée. » après la déclaration', async () => {
    await declare();
    expect(await screen.findByRole('status')).toHaveTextContent(tInjuries('saved'));
  });

  it('plus.blessures.section.guerie-le : gêne marquée guérie, la liste des gênes passées dit « guérie le … »', async () => {
    await declare();
    fireEvent.click(await screen.findByRole('button', { name: tInjuries('markHealed') }));
    const past = await screen.findByRole('list', { name: tInjuries('pastTitle') });
    expect(past).toHaveTextContent(tInjuries('healedOn', { date: formatDayLabel(TODAY as never) }));
  });
});
