import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';

/**
 * AUDIT-0.34, SI-6 : l'en-tête d'un exercice compte les séries comme la liste les numérote : une activation et ses mini-séries valent une série
 * (3 numéros à l'écran, jamais « 6 séries »). Base SQLite réelle, contenu embarqué réel, valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-0000000005a6' as DeviceId;
const u = (n: number): string => `5a6b1a00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 }] }],
};

let db: TestDb;
// Importations à froid préchauffées, modèle de SessionPause.test.tsx : aucun délai de `findBy` allongé.
beforeAll(async () => {
  await Promise.all([import('../TrainingScreen'), import('./ActiveSession'), import('./ExerciseProgression'), import('./StartSession'), import('./RecoverySession'), import('./WorkoutSummary')]);
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-12-22T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const openScreen = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TrainingScreen />
    </AppContainerProvider>,
  );
};

/** Séance ouverte par le dépôt, première série passée en myo-reps avec 3 mini-séries ; `doneMinis` : activation et mini-séries validées. */
const startWithMinis = async (doneMinis: boolean): Promise<HTMLElement> => {
  await db.data.transaction(async (repos) => {
    const r = await repos.workouts();
    const first = (await r.start({ source: 'routine', routineId: u(1), dayId: u(2) })).sets[0];
    if (!first) throw new Error('séance absente');
    await r.updateSet(first.id, { technique: 'myo' });
    if (doneMinis) await r.validateSet(first.id, { loadKg: 60, reps: 12 });
    for (let i = 0; i < 3; i += 1) {
      const mini = await r.addMiniSet(first.id);
      if (doneMinis) await r.validateSet(mini.id, { loadKg: 60, reps: 4 });
    }
  });
  openScreen();
  return screen.findByRole('region', { name: BENCH });
};

describe('AUDIT-0.34 SI-6 : compteur de séries de l’exercice', () => {
  it('activation + 3 mini-séries, puis 2 séries : « 3 séries », comme les numéros de la liste', async () => {
    const region = await startWithMinis(false);
    expect(within(region).getByText(/^3 séries · repos/)).toBeInTheDocument();
    expect(within(region).queryByText(/6 séries/)).toBeNull();
  });

  it('activation et mini-séries validées : « 1 / 3 faites »', async () => {
    const region = await startWithMinis(true);
    expect(within(region).getByText(/1 \/ 3 faites/)).toBeInTheDocument();
  });
});
