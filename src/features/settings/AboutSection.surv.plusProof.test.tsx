// PLUS-0324 (survivants) : Plus › À propos › Version : le bouton qui ouvre les journaux s'appelle « Journaux ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { AboutSection } from './AboutSection';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003f6');

describe('Plus › À propos (survivants)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE, '2026-12-09T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.a-propos.version.journaux : la ligne Version propose le bouton « Journaux »', () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'ios' } });
    render(
      <AppContainerProvider container={container}>
        <AboutSection heading={false} />
      </AppContainerProvider>,
    );
    expect(screen.getByText('Journaux')).toBeInTheDocument();
  });
});
