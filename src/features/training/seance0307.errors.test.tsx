import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RoutineInput } from '../../domain/training';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { logFailure } from '../../platform/desktop/log';
import type * as LogModule from '../../platform/desktop/log';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { TrainingScreen } from './TrainingScreen';
import { useTrainingData } from './trainingState';

vi.mock('../../platform/desktop/log', async (original) => ({ ...(await original<typeof LogModule>()), logFailure: vi.fn() }));

/**
 * SEANCE-0307 (C-079) : dans les écrans d'entraînement, aucun rejet n'est perdu : il est dit à l'écran ou journalisé. Séance active (relecture
 * après « Créer le groupe »), départ d'une séance (reprise de la séance ouverte illisible), liste des routines (ouverture d'une routine),
 * relecture des données de l'entraînement après une écriture (Bibliothèque, Matériel).
 */
const DEVICE = '60000000-0000-4000-8000-0000000003a9' as DeviceId;
const u = (n: number): string => `3a900000-0000-4000-8000-${String(n).padStart(12, '0')}`;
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
        { id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 2, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 },
        { id: u(4), exerciseId: 'row-barbell', exerciseName: 'Rowing à la barre', sets: 2, repMin: 8, repMax: 12, rir: null, restSec: 120, position: 1 },
      ],
    },
  ],
};
let db: TestDb;
const mount = (route: Route) => {
  act(() => useNavigationStore.getState().navigate(route));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
};
/** Le dépôt des séances (lecture hors transaction) devient illisible pour `method`. */
async function breakWorkouts(method: 'get' | 'getOpen'): Promise<void> {
  const real = await db.data.repos.workouts();
  vi.spyOn(db.data.repos, 'workouts').mockResolvedValue({ ...real, [method]: () => Promise.reject(new Error('base illisible')) });
}

beforeAll(async () => {
  await Promise.all([import('./session/ActiveSession'), import('./session/CircuitUi'), import('./session/StartSession'), import('./session/ExerciseProgression'), import('./session/RecoverySession')]);
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  vi.mocked(logFailure).mockClear();
  db = await openBaseDb(DEVICE, '2026-11-09T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('C-079 : rejets dits ou journalisés', () => {
  it('séance active : relecture en échec après « Créer le groupe » : le message d’échec est dit', async () => {
    mount({ tab: 'training', screen: 'session' } as Route);
    fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
    await screen.findByRole('heading', { level: 2, name: 'Haut A' });
    fireEvent.click(await screen.findByRole('button', { name: 'Grouper en circuit' }));
    const form = await screen.findByRole('region', { name: 'Superset, triset ou circuit' });
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Développé couché à la barre' }));
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Rowing à la barre' }));
    await breakWorkouts('get');
    fireEvent.click(within(form).getByRole('button', { name: 'Créer le groupe' }));
    expect(await screen.findByText('L’enregistrement a échoué. Réessaie : rien n’est perdu de ce qui est déjà validé.')).toBeInTheDocument();
  });

  it('départ d’une séance : départ refusé et séance ouverte illisible : le message est dit, aucun rejet perdu', async () => {
    mount({ tab: 'training', screen: 'session' } as Route);
    const start = await screen.findByRole('button', { name: /^Démarrer « Haut A »/ });
    vi.spyOn(db.data, 'transaction').mockRejectedValue(new Error('base verrouillée'));
    vi.spyOn(db.data.repos, 'workouts').mockRejectedValue(new Error('base illisible'));
    fireEvent.click(start);
    expect(await screen.findByText('La séance n’a pas pu démarrer. Réessaie.')).toBeInTheDocument();
    await waitFor(() => expect(start).not.toBeDisabled());
  });

  it('routines : une routine illisible à l’ouverture est dite', async () => {
    mount({ tab: 'training', screen: 'routines' } as Route);
    const row = await screen.findByRole('button', { name: /Haut \/ Bas/ });
    const real = await db.data.repos.trainingRoutines();
    vi.spyOn(db.data.repos, 'trainingRoutines').mockResolvedValue({ ...real, get: () => Promise.reject(new Error('base illisible')) });
    fireEvent.click(row);
    expect(await screen.findByText('La routine n’a pas pu être ouverte. Réessaie.')).toBeInTheDocument();
  });

  it('relecture des données après une écriture : un échec est journalisé (l’écran garde la dernière lecture)', async () => {
    const { result } = renderHook(() => useTrainingData(db.data));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    vi.spyOn(db.data.repos, 'equipmentProfiles').mockRejectedValue(new Error('base illisible'));
    await act(() => result.current.reload());
    expect(result.current.state.status).toBe('ready');
    expect(logFailure).toHaveBeenCalledWith('training', expect.any(Error));
  });
});
