import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { TodaySessionCard } from './TodaySessionCard';

/**
 * FIX-0320a (relecture) : « Terminer » et « Abandonner » du bandeau « restée ouverte » arrêtent le minuteur de repos (notification, Live Activity)
 * comme l'écran de séance (`timer.stop()`), une fois la séance close ou abandonnée.
 */

const stop = vi.fn(async () => undefined);
vi.mock('./restController', () => ({ restControllerFor: () => ({ stop }) }));

const DEVICE = '60000000-0000-4000-8000-0000000003a2' as DeviceId;
const H = 3_600_000;
let db: TestDb;
const renderCard = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
async function staleWithOneSet(): Promise<void> {
  const repo = await db.data.repos.workouts();
  const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Jambes' }));
  const added = await repo.addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 2 });
  await repo.validateSet(added.sets[0]?.id ?? '', { reps: 5, loadKg: 100 });
  db.clock.advance(400 * H);
}

beforeEach(async () => {
  stop.mockClear();
  db = await openBaseDb(DEVICE, '2026-12-03T17:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('bandeau « restée ouverte » : minuteur arrêté', () => {
  it('Terminer : séance close puis minuteur arrêté', async () => {
    await staleWithOneSet();
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  });

  it('Abandonner (confirmé) : minuteur arrêté', async () => {
    await staleWithOneSet();
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Abandonner' }));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  });
});
