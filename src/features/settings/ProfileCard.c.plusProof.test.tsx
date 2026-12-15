import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tPlus } from '../../i18n/plusText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ProfileCard } from './ProfileCard';

/** PLUS-0324 (lot C) : ligne « Profil et poids » du groupe MOI, résumé construit avec la dernière pesée du jour. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;

describe('PLUS-0324 lot C : ProfileCard', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-04T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.accueil-iphone.groupe-moi.profil-resume-aujourdhui : une pesée du jour donne « 82,4 kg · dernière pesée aujourd’hui »', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-11-04' as LocalDate, kg: 82.4, timezone: 'Europe/Paris' }, '2026-11-04' as LocalDate);
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <ProfileCard />
      </AppContainerProvider>,
    );
    const row = await screen.findByRole('button');
    await screen.findByText(/dernière pesée/);
    expect(row).toHaveTextContent(tPlus('profileWeight', { kg: '82,4', when: tPlus('profileWeightToday') }));
  });
});
