import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';

/** AUDIT-0.34, UI-2 : une saisie non validée est encore à l'écran après « Ajouter un exercice » ou « Remplacer », puis « Annuler ». Base réelle, valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005a2' as DeviceId;
const u = (n: number): string => `5a2b1a00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 2, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 }] }],
};

let db: TestDb;
// Importations à froid préchauffées, modèle de SessionPause.test.tsx : aucun délai de `findBy` allongé.
beforeAll(async () => {
  await Promise.all([import('../TrainingScreen'), import('./ActiveSession'), import('./ExerciseProgression'), import('./ReplaceExercise'), import('./StartSession'), import('./RecoverySession'), import('./WorkoutSummary')]);
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-12-22T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
  await db.data.transaction(async (repos) => void (await (await repos.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(2) })));
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TrainingScreen />
    </AppContainerProvider>,
  );
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const bench = (): Promise<HTMLElement> => screen.findByRole('region', { name: BENCH });
const loadOf = (region: HTMLElement): HTMLElement => within(region).getAllByLabelText('Charge (kg)')[0] as HTMLElement;
async function typeLoad(): Promise<void> {
  fireEvent.change(loadOf(await bench()), { target: { value: '60' } });
}
const expectKept = async (): Promise<void> => {
  const region = await bench();
  await waitFor(() => expect(loadOf(region)).toHaveValue('60'));
};

describe('AUDIT-0.34 UI-2 : saisie gardée à l’écran après une annulation', () => {
  it('« Ajouter un exercice », puis « Annuler »', async () => {
    await typeLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un exercice' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await expectKept();
  });

  it('« Ajouter un exercice », puis Échap', async () => {
    await typeLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un exercice' }));
    fireEvent.keyDown(await screen.findByRole('region', { name: 'Ajouter un exercice à la séance' }), { key: 'Escape' });
    await expectKept();
  });

  it('« Remplacer », puis « Annuler »', async () => {
    await typeLoad();
    const region = await bench();
    fireEvent.click(region.querySelector('.ct-overflow__button') as HTMLElement);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Remplacer/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await expectKept();
  });

  it('ajout refusé (exercice déjà dans la séance) : l’erreur est dite et la saisie reste', async () => {
    await typeLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un exercice' }));
    const picker = await screen.findByRole('region', { name: 'Ajouter un exercice à la séance' });
    fireEvent.change(within(picker).getByRole('searchbox'), { target: { value: BENCH } });
    fireEvent.click((await within(picker).findAllByRole('button', { name: new RegExp(BENCH) }))[0] as HTMLElement);
    expect(await screen.findByText('Cet exercice est déjà dans la séance : ajoute-lui une série.')).toBeInTheDocument();
    await expectKept();
  });
});
