import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';

/**
 * BL-105 (NUTRI-0307) : la garde qui précède `readPrefs` (SupplementsView.tsx) a son cas. Vue démontée AVANT la fin du chargement différé du
 * module des notifications : ni lecture des préférences, ni replanification.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000e8' as DeviceId;
const readPrefs = vi.fn(() => Promise.resolve({ enabled: true }));
const replan = vi.fn(() => Promise.resolve({ status: 'scheduled' }));
vi.mock('../../notifications', () => ({ supplementNotificationsFor: () => ({ readPrefs, replan }) }));

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-13T06:00:00.000Z');
  readPrefs.mockClear();
  replan.mockClear();
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('SupplementsView : garde avant readPrefs', () => {
  it('démontée avant le chargement du module des notifications : readPrefs et replan jamais appelés', async () => {
    const { SupplementsView } = await import('./SupplementsView');
    const view = render(
      <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
        <SupplementsView today={'2026-11-13' as LocalDate} />
      </AppContainerProvider>,
    );
    view.unmount();
    await vi.dynamicImportSettled();
    await Promise.resolve();
    expect(readPrefs).not.toHaveBeenCalled();
    expect(replan).not.toHaveBeenCalled();
  });
});
