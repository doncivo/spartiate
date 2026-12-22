import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tSession } from '../../../i18n/trainingSessionText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';
import { exerciseAction } from './sessionTestUtils';

/** AUDIT-0.34 (SF-1) : gênes ou exercices écartés illisibles, la séance proposée et le remplacement le disent. Base réelle, données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003f1' as DeviceId;
const u = (n: number): string => `4d3c2b01-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 90, position: 0 }] }],
};
const INJURIES_UNREAD = 'Gênes déclarées illisibles : la séance proposée n’en tient pas compte.';
const EXCLUSIONS_UNREAD = 'Exercices « ne plus proposer » illisibles : la séance proposée n’en tient pas compte.';

// Blocs à la demande préchargés : aucun import froid dans un test.
beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);

let db: TestDb;
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function open(fault: Partial<DataAccess['repos']>): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  const data: DataAccess = { ...db.data, repos: { ...db.data.repos, ...fault } };
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data });
  render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
}
async function proposal(fault: Partial<DataAccess['repos']>): Promise<HTMLElement> {
  open(fault);
  fireEvent.click(await screen.findByRole('button', { name: 'Proposer une séance' }));
  const region = await screen.findByRole('region', { name: 'Séance proposée' });
  await within(region).findByRole('list', { name: 'Exercices proposés' });
  return region;
}
const unreadable = () => Promise.reject(new Error('lecture impossible'));

describe('SF-1 : lectures en échec dites', () => {
  it('gênes illisibles : la séance proposée dit qu’elle n’en tient pas compte', async () => {
    const region = await proposal({ injuries: unreadable });
    expect(await within(region).findByText(INJURIES_UNREAD)).toHaveAttribute('role', 'alert');
    expect(within(region).queryByText(EXCLUSIONS_UNREAD)).toBeNull();
  });

  it('exercices écartés illisibles : la séance proposée le dit', async () => {
    const region = await proposal({ exerciseExclusions: unreadable });
    expect(await within(region).findByText(EXCLUSIONS_UNREAD)).toHaveAttribute('role', 'alert');
    expect(within(region).queryByText(INJURIES_UNREAD)).toBeNull();
  });

  it('lectures réussies : aucune de ces phrases', async () => {
    const region = await proposal({});
    expect(within(region).queryByText(/illisibles/)).toBeNull();
  });

  it('en séance, exercices écartés illisibles : le remplacement le dit', async () => {
    open({ exerciseExclusions: unreadable });
    fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
    await screen.findByRole('region', { name: BENCH });
    await exerciseAction(BENCH, tSession('replace'));
    const sheet = await screen.findByRole('region', { name: tSession('replaceTitle', { name: BENCH }) });
    expect(await within(sheet).findByText('Exercices « ne plus proposer » illisibles : les remplaçants proposés n’en tiennent pas compte.')).toHaveAttribute('role', 'status');
  });
});
