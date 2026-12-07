import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { LiveActivity } from '../../../platform/liveActivity';
import type { TimerNotifier } from '../../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { TodaySessionCard } from './TodaySessionCard';

/**
 * FIX-0320a (BL-192, D-1014) : séance restée ouverte plus de 24 h. Constat d'Ali : séance non terminée depuis jeudi, 0 série sur 20, chrono de plus de
 * 400 h, Aujourd'hui et Entraînement proposent « Reprendre la séance ». Tests DOM sur base SQLite réelle (wasm), horloge manuelle (fuseau Europe/Paris).
 */

const DEVICE = '60000000-0000-4000-8000-0000000003a0' as DeviceId;
const u = (n: number): string => `3c2b1a00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const H = 3_600_000;
const START = '2026-12-03T17:00:00.000Z'; // jeudi 3 décembre, 18:00 à Paris
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [
    {
      id: u(2),
      name: 'Haut A',
      dayOrder: 1,
      exercises: [
        { id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 },
        { id: u(4), exerciseId: 'row-barbell', exerciseName: 'Rowing à la barre', sets: 2, repMin: 8, repMax: 12, rir: null, restSec: 120, position: 1 },
      ],
    },
  ],
};

let db: TestDb;
const container = () => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
const notifier: TimerNotifier = {
  permission: async () => 'granted',
  requestPermission: async () => 'granted',
  isPending: async () => false,
  schedule: async () => true,
  cancel: async () => undefined,
};
const liveActivity: LiveActivity = { isAvailable: async () => ({ available: true }), start: async () => ({ started: true }), end: async () => ({ ended: true, count: 0 }) };

async function startRoutine(): Promise<string> {
  const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'routine', routineId: ROUTINE.id, dayId: u(2) }));
  return w.id;
}
async function validateFirst(n: number): Promise<void> {
  const open = await (await db.data.repos.workouts()).getOpen();
  for (const s of (open?.sets ?? []).slice(0, n)) await (await db.data.repos.workouts()).validateSet(s.id, { reps: 8, loadKg: 60 });
}
const row = async () => (await db.driver.select<{ ended_at: string | null; deleted_at: string | null; started_at: string }>('SELECT ended_at, deleted_at, started_at FROM workout'))[0];
const renderToday = () =>
  render(
    <AppContainerProvider container={container()}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
const renderTraining = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'training' }));
  return render(
    <AppContainerProvider container={container()}>
      <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
    </AppContainerProvider>,
  );
};

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, START);
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('séance restée ouverte : bandeau (critères 1 et 2)', () => {
  it('Aujourd’hui : « Séance de jeudi 3/12 restée ouverte (0 série) », Terminer · Abandonner, plus de « Reprendre la séance »', async () => {
    await startRoutine();
    db.clock.advance(400 * H);
    renderToday();
    expect(await screen.findByText('Séance de jeudi 3/12 restée ouverte (0 série)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terminer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abandonner' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reprendre la séance' })).toBeNull();
  });

  it('Entraînement : même bandeau, avec le nombre de séries validées', async () => {
    await startRoutine();
    await validateFirst(2);
    db.clock.advance(30 * H);
    renderTraining();
    expect(await screen.findByText('Séance de jeudi 3/12 restée ouverte (2 séries)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reprendre la séance' })).toBeNull();
  });

  it('séance récente (24 h pile) : comportement inchangé, « Reprendre la séance »', async () => {
    await startRoutine();
    db.clock.advance(24 * H);
    renderToday();
    expect(await screen.findByRole('button', { name: 'Reprendre la séance' })).toBeInTheDocument();
    expect(screen.queryByText(/restée ouverte/)).toBeNull();
  });

  it('séance ancienne avec une série validée il y a une heure : « Reprendre la séance »', async () => {
    await startRoutine();
    db.clock.advance(40 * H);
    await validateFirst(1);
    db.clock.advance(H);
    renderToday();
    expect(await screen.findByRole('button', { name: 'Reprendre la séance' })).toBeInTheDocument();
  });
});

describe('Terminer (critère 3) : clôture à l’heure de la dernière activité', () => {
  it('ended_at = dernière série validée, durée enregistrée ≤ 24 h, bandeau retiré', async () => {
    await startRoutine();
    db.clock.advance(50 * 60_000);
    await validateFirst(2);
    const lastDone = new Date(db.clock.nowMs()).toISOString();
    db.clock.advance(400 * H);
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    await waitFor(async () => expect((await row())?.ended_at).toBe(lastDone));
    const r = await row();
    expect(Date.parse(r?.ended_at ?? '') - Date.parse(r?.started_at ?? '')).toBeLessThanOrEqual(24 * H);
    await waitFor(() => expect(screen.queryByText(/restée ouverte/)).toBeNull());
  });

  it('0 série de travail validée : la règle existante tient, rien n’est écrit, le message le dit', async () => {
    await startRoutine();
    db.clock.advance(400 * H);
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Valide au moins une série de travail pour terminer la séance, ou abandonne-la.');
    expect((await row())?.ended_at).toBeNull();
  });
});

describe('Abandonner (critère 4) : confirmation existante', () => {
  it('Annuler garde la séance ; confirmer la supprime logiquement', async () => {
    await startRoutine();
    db.clock.advance(400 * H);
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Abandonner la séance ?' });
    expect(within(dialog).getByText('Les séries saisies seront effacées de cet appareil.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect((await row())?.deleted_at).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Abandonner la séance ?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abandonner' }));
    await waitFor(async () => expect((await row())?.deleted_at).not.toBeNull());
    expect((await row())?.ended_at).toBeNull();
  });
});

describe('chrono borné (critère 5)', () => {
  it('séance restée ouverte : le chrono s’arrête à la dernière activité, jamais 400 h', async () => {
    await startRoutine();
    db.clock.advance(45 * 60_000);
    await validateFirst(1);
    db.clock.advance(400 * H);
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
    render(
      <AppContainerProvider container={container()}>
        <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
      </AppContainerProvider>,
    );
    expect(await screen.findByRole('timer', { name: 'Durée de la séance' })).toHaveTextContent(/^45:00$/);
  });

  it('durée effective au-delà de 24 h : « plus de 24 h »', async () => {
    await startRoutine();
    db.clock.advance(30 * H);
    await validateFirst(1);
    db.clock.advance(H);
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
    render(
      <AppContainerProvider container={container()}>
        <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
      </AppContainerProvider>,
    );
    expect(await screen.findByRole('timer', { name: 'Durée de la séance' })).toHaveTextContent('plus de 24 h');
  });
});

describe('« Terminer la séance » depuis l’écran de séance (critère 3 bis)', () => {
  it('séance restée ouverte : ended_at = dernière série validée, pas l’heure du geste', async () => {
    await startRoutine();
    db.clock.advance(45 * 60_000);
    await validateFirst(1);
    const lastDone = new Date(db.clock.nowMs()).toISOString();
    db.clock.advance(400 * H);
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
    render(
      <AppContainerProvider container={container()}>
        <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
      </AppContainerProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer la séance' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Terminer la séance ?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Terminer' }));
    await waitFor(async () => expect((await row())?.ended_at).toBe(lastDone));
  });
});
