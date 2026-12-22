import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RoutineInput } from '../../domain/training';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { createMesocycleSpec } from '../../domain/training/mesocycle';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { tImport } from '../../i18n/programImportText';
import { tTraining } from '../../i18n/trainingText';
import { TrainingScreen } from './TrainingScreen';
import { warmTraining } from './warmTraining';

/** AUDIT-0.34, UI-6 : changer d'onglet ou de section avec une routine ou un import en cours demande d'abord (règle C-073, D-356). Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005a6' as DeviceId;
const u = (n: number): string => `3c2b1a00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'libre',
  days: [
    {
      id: u(2),
      name: 'Haut A',
      dayOrder: 1,
      exercises: [
        { id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 },
        { id: u(4), exerciseId: 'row-barbell', exerciseName: 'Rowing à la barre', sets: 2, repMin: 8, repMax: 12, rir: null, restSec: 120, position: 1 },
        { id: u(5), exerciseId: 'overhead-press-barbell', exerciseName: 'Développé militaire', sets: 2, repMin: 6, repMax: 10, rir: 2, restSec: 120, position: 2 },
      ],
    },
  ],
};

let db: TestDb;
const container = () => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
function show(screenId: 'routines'): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: screenId } as Route));
  render(
    <AppContainerProvider container={container()}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
}
async function openEditor(): Promise<HTMLElement> {
  show('routines');
  // TRAIN-0323 : Programme lit aussi le cycle (même base, lectures en file) ; le cycle affiché, les routines sont lues.
  await screen.findByRole('region', { name: 'Cycle d’entraînement' });
  fireEvent.click(await screen.findByRole('button', { name: /^Haut \/ Bas/ }));
  return screen.findByRole('group', { name: 'Haut A' });
}
/** Demande de quitter l'écran (barre d'onglets, Ctrl+1 à 5, ou section) : question, « Continuer » garde tout, « Quitter » change d'écran. */
async function expectGuard(leave: () => void, left: () => boolean, kept: () => void): Promise<void> {
  act(leave);
  const dialog = await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
  expect(left()).toBe(false);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(left()).toBe(false);
  kept();
  act(leave);
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
  expect(left()).toBe(true);
  expect(screen.queryByRole('alertdialog')).toBeNull();
}
const nav = () => useNavigationStore.getState();

beforeAll(async () => {
  const warm = await openBaseDb(DEVICE, '2026-12-22T17:00:00.000Z');
  await warmTraining(warm);
  await warm.close();
}, 60_000);

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-12T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('AUDIT-0.34 UI-6 : Entraînement, travail en cours', () => {
  it('routine modifiée : autre onglet, puis autre section, demandent ; le brouillon est gardé', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    act(() => nav().navigate({ tab: 'training', screen: 'library' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer la saisie' }));
    await expectGuard(
      () => nav().goToTab('today'),
      () => nav().route.tab === 'today',
      () => expect(screen.getByLabelText(tTraining('routineName'))).toHaveValue('Autre nom'),
    );
  });

  it('« Lancer la séance » avec une routine modifiée : question AVANT toute écriture ; « Continuer » ne crée rien, « Quitter » lance', async () => {
    const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-12' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
    if (spec === null) throw new Error('spec');
    await db.data.transaction(async (repos) => void (await (await repos.mesocycles()).start(spec, { today: spec.startDate })));
    const openWorkout = async () => (await db.data.repos.workouts()).getOpen();
    await openEditor();
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    const launch = await screen.findByRole('button', { name: /^(Lancer la séance|Saisir la séance ici)$/ });
    fireEvent.click(launch);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer la saisie' }));
    expect(await openWorkout()).toBeNull();
    expect(launch).toBeEnabled();
    expect(screen.getByLabelText(tTraining('routineName'))).toHaveValue('Autre nom');
    fireEvent.click(launch);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
    await waitFor(() => expect(nav().route).toEqual({ tab: 'training', screen: 'session' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await openWorkout()).not.toBeNull();
  });

  it('même onglet affiché (Programme : routines, cycle, matériel ; palette) : aucune question, le brouillon reste', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    for (const route of [{ tab: 'training' }, { tab: 'training', screen: 'cycle' }, { tab: 'training', screen: 'equipment' }, { tab: 'training', screen: 'routines' }] as const) {
      act(() => nav().navigate(route));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(nav().route).toEqual(route);
      expect(screen.getByLabelText(tTraining('routineName'))).toHaveValue('Autre nom');
    }
  });

  it('routine intacte : aucun message ; onglet déjà affiché : aucun message', async () => {
    await openEditor();
    act(() => nav().goToTab('today'));
    expect(nav().route.tab).toBe('today');
    act(() => nav().goToTab('training'));
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    act(() => nav().goToTab('training'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('import de programme avec un texte : autre onglet demande ; le texte est gardé', async () => {
    show('routines');
    fireEvent.click(await screen.findByRole('button', { name: tTraining('importProgram') }));
    await screen.findByRole('heading', { name: tImport('title') });
    fireEvent.change(screen.getByLabelText(tImport('textLabel')), { target: { value: 'Jour A\nCurl marteau 3 x 12' } });
    await expectGuard(
      () => nav().goToTab('today'),
      () => nav().route.tab === 'today',
      () => expect(screen.getByLabelText(tImport('textLabel'))).toHaveValue('Jour A\nCurl marteau 3 x 12'),
    );
  });
});
