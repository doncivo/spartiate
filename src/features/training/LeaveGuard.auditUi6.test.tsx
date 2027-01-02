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
function show(screenId: 'routines' | 'library' | 'equipment'): void {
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

describe('D-1423 (Q-236 B) : « Retour » de l’import', () => {
  it('rien de collé : aucune question ; texte collé, puis aperçu : question', async () => {
    show('routines');
    const start = async (): Promise<void> => void fireEvent.click(await screen.findByRole('button', { name: tTraining('importProgram') }));
    const goBack = (): void => void fireEvent.click(screen.getByRole('button', { name: tImport('back') }));
    const text = (): HTMLElement | null => screen.queryByLabelText(tImport('textLabel'));
    await start();
    await screen.findByRole('heading', { name: tImport('title') });
    goBack();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await start();
    await screen.findByRole('heading', { name: tImport('title') });
    fireEvent.change(screen.getByLabelText(tImport('textLabel')), { target: { value: 'Jour A\nCurl marteau 3 x 12' } });
    goBack();
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer la saisie' }));
    expect(text()).toHaveValue('Jour A\nCurl marteau 3 x 12');
    fireEvent.click(screen.getByRole('button', { name: tImport('analyze') }));
    const preview = (): HTMLElement | null => screen.queryByRole('heading', { name: tImport('previewTitle') });
    expect(preview()).toBeInTheDocument();
    await expectGuard(
      goBack,
      () => preview() === null && text() === null,
      () => expect(preview()).toBeInTheDocument(),
    );
  });
});

describe('Q-205 B : « Annuler » d’un exercice personnel ou d’un profil de matériel', () => {
  const answer = async (name: 'Continuer la saisie' | 'Quitter sans enregistrer'): Promise<void> => {
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' })).getByRole('button', { name }));
  };
  const field = (): HTMLElement => screen.getByLabelText(tTraining('name'));

  it('exercice personnel : rien de saisi, aucune question ; saisi, « Annuler » et un autre onglet demandent', async () => {
    show('library');
    const create = () => screen.findByRole('button', { name: tTraining('newExercise') });
    const cancel = () => fireEvent.click(screen.getByRole('button', { name: tTraining('cancel') }));
    fireEvent.click(await create());
    cancel();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(await create());
    fireEvent.change(field(), { target: { value: 'Tirage inventé' } });
    cancel();
    await answer('Continuer la saisie');
    expect(field()).toHaveValue('Tirage inventé');
    act(() => nav().goToTab('today'));
    await answer('Continuer la saisie');
    expect(nav().route.tab).toBe('training');
    cancel();
    await answer('Quitter sans enregistrer');
    expect(await create()).toBeInTheDocument();
  });

  const profileName = (): HTMLElement => screen.getByLabelText(tTraining('profileName'));
  /** Profil intégré dupliqué, puis ouvert en modification. */
  async function editProfile(): Promise<HTMLElement> {
    fireEvent.click(await screen.findByRole('button', { name: tTraining('duplicate') }));
    fireEvent.click(await screen.findByRole('button', { name: tTraining('editProfile') }));
    return screen.findByLabelText(tTraining('profileName'));
  }

  it('profil de matériel : « Annuler » et le choix d’un autre profil demandent seulement après une saisie', async () => {
    show('equipment');
    await editProfile();
    const form = (): HTMLElement => profileName().closest('form') as HTMLElement;
    const cancel = () => fireEvent.click(within(form()).getByRole('button', { name: tTraining('cancel') }));
    cancel();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: tTraining('editProfile') }));
    fireEvent.change(profileName(), { target: { value: 'Salle inventée' } });
    cancel();
    await answer('Continuer la saisie');
    expect(profileName()).toHaveValue('Salle inventée');
    const others = within(screen.getByRole('region', { name: tTraining('profiles') })).getAllByRole('button');
    const other = others.find((button) => button.getAttribute('aria-current') !== 'true') as HTMLElement;
    fireEvent.click(other);
    await answer('Continuer la saisie');
    expect(profileName()).toHaveValue('Salle inventée');
    fireEvent.click(other);
    await answer('Quitter sans enregistrer');
    expect(screen.queryByLabelText(tTraining('profileName'))).toBeNull();
    expect(other).toHaveAttribute('aria-current', 'true');
  });

  it('D-1423, replier « Matériel » : question seulement après une saisie ; une routine modifiée à côté n’est pas concernée', async () => {
    show('equipment');
    const fold = (): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${tTraining('sectionEquipment')}`) });
    const folded = (): boolean => fold().getAttribute('aria-expanded') === 'false';
    fireEvent.click(await screen.findByRole('button', { name: /^Haut \/ Bas/ }));
    await screen.findByRole('group', { name: 'Haut A' });
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    await editProfile();
    fireEvent.click(fold());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(folded()).toBe(true);
    fireEvent.click(fold());
    fireEvent.change(await editProfile(), { target: { value: 'Salle inventée' } });
    // Programme déjà affiché : la route `routines` ne replie pas la ligne sous une saisie.
    act(() => nav().navigate({ tab: 'training', screen: 'routines' }));
    expect(profileName()).toHaveValue('Salle inventée');
    fireEvent.click(fold());
    expect(await screen.findByText('Les changements faits dans ce profil de matériel seront perdus.')).toBeInTheDocument();
    await answer('Continuer la saisie');
    expect(profileName()).toHaveValue('Salle inventée');
    fireEvent.click(fold());
    await answer('Quitter sans enregistrer');
    expect(folded()).toBe(true);
    // Rouverte par la palette (route `equipment`) après ce repli.
    act(() => nav().navigate({ tab: 'training', screen: 'equipment' }));
    expect(folded()).toBe(false);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText(tTraining('routineName'))).toHaveValue('Autre nom');
  });

  it('routine et profil modifiés ensemble (même écran) : chacun est demandé ; l’un enregistré ou abandonné, l’autre reste protégé', async () => {
    show('equipment');
    fireEvent.click(await screen.findByRole('button', { name: /^Haut \/ Bas/ }));
    await screen.findByRole('group', { name: 'Haut A' });
    fireEvent.change(screen.getByLabelText(tTraining('routineName')), { target: { value: 'Autre nom' } });
    fireEvent.change(await editProfile(), { target: { value: 'Salle inventée' } });
    act(() => nav().goToTab('today'));
    expect(await screen.findByText('Les changements faits dans ce profil de matériel seront perdus.')).toBeInTheDocument();
    await answer('Quitter sans enregistrer');
    expect(await screen.findByText('Les changements faits dans cette routine seront perdus.')).toBeInTheDocument();
    await answer('Continuer la saisie');
    expect(nav().route.tab).toBe('training');
    fireEvent.click(within(profileName().closest('form') as HTMLElement).getByRole('button', { name: tTraining('cancel') }));
    await answer('Quitter sans enregistrer');
    act(() => nav().goToTab('today'));
    await answer('Continuer la saisie');
    expect(screen.getByLabelText(tTraining('routineName'))).toHaveValue('Autre nom');
  });
});
