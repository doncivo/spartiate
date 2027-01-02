import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { groupByExercise, type RoutineInput } from '../../../domain/training';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { declareInjury } from '../../../domain/training/injuries';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { saveInjuries } from '../../settings/injuries/injuriesStore';
import { localDayOf } from '../cycle/currentCycle';
import { closeWorkout } from '../session/closeWorkout';
import { ReplaceExercise } from '../session/ReplaceExercise';
import { TodaySessionCard } from '../session/TodaySessionCard';
import { WorkoutSummary } from '../session/WorkoutSummary';
import { TrainingScreen } from '../TrainingScreen';
import { readTrainingData } from '../trainingState';
import { loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/** MAX-0340 : réponses d'Ali du 02/01 à l'écran (D-1438, D-1439, D-1442). Cycle illimité, semaine 1 du bloc 1, routine Haut A / Bas A. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-000000000347' as DeviceId;
const START = new Date(2026, 10, 9, 9, 0, 0).getTime();
const DAY_MS = 86_400_000;
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 470).padStart(12, '0')}`;
const BENCH = { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre' };
const INCLINE = { exerciseId: 'incline-press-barbell', exerciseName: 'Développé incliné à la barre' };
const SQUAT = { exerciseId: 'squat-barbell', exerciseName: 'Squat barre' };
const line = (id: string, e: typeof BENCH) => ({ id, ...e, sets: 3, repMin: 8, repMax: 10, rir: null, restSec: 150, position: 0 });
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [
    { id: u(2), name: 'Haut A', dayOrder: 1, exercises: [line(u(3), BENCH)] },
    { id: u(4), name: 'Bas A', dayOrder: 2, exercises: [line(u(5), SQUAT)] },
  ],
};
const TESTED = 'Un seul test par jour : celui d’aujourd’hui est fait';
const REST = 'Garde au moins un jour de repos entre le test et cette séance : ce sont les mêmes muscles.';
let db: TestDb;
const today = (): LocalDate => localDayOf(db.clock.nowMs());
const mountCard = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
async function ordinary(dayId: string): Promise<void> {
  const r = await db.data.repos.workouts();
  const w = await r.start({ source: 'routine', routineId: u(1), dayId });
  for (const s of w.sets) await r.validateSet(s.id, { reps: 10, loadKg: 60 });
  await closeWorkout(db.data, w.id);
  db.clock.advance(3_600_000);
}
const cycle = async () => {
  const c = (await db.driver.select<{ id: string }>('SELECT id FROM mesocycle'))[0];
  const record = await (await db.data.repos.mesocycles()).get(c?.id ?? '');
  if (record === null) throw new Error('cycle');
  return record;
};
async function launchTest() {
  const proposal = await loadMaxEffortProposal(db.data, await cycle(), today());
  if (proposal === null) throw new Error('aucune proposition');
  expect(await startMaxEffort(db.data, proposal, today())).toBe('started');
  const open = await (await db.data.repos.workouts()).getOpen();
  if (open === null) throw new Error('séance');
  return open;
}
async function finishTest(reps = 6) {
  const open = await launchTest();
  const r = await db.data.repos.workouts();
  for (const s of open.sets) await r.validateSet(s.id, { reps: s.setKind === 'work' ? reps : (s.targetRepsMin ?? 5), loadKg: s.targetLoadKg ?? 20 });
  return closeWorkout(db.data, open.id);
}
const ignore = async () => {
  const record = await cycle();
  await db.data.transaction(async (r) => void (await (await r.mesocycles()).save(record.id, { ...record, maxEffortIgnoredBlock: 1 })));
};

beforeAll(async () => {
  await import('./MaxEffortCard');
  await import('../session/todaySessionPreview');
  await (await import('../content')).loadTrainingContent();
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, START - 3 * DAY_MS);
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-05' as LocalDate, weeks: 'unlimited' }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
  await ordinary(u(2));
  await ordinary(u(4));
  db.clock.advance(START - db.clock.nowMs());
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('D-1438 : un seul test par jour', () => {
  it('après le test Haut A : Bas A non proposé, raison dite, lancement refusé ; proposé le lendemain', async () => {
    const early = await loadMaxEffortProposal(db.data, await cycle(), today());
    await finishTest();
    db.clock.advance(3_600_000);
    expect(await loadMaxEffortProposal(db.data, await cycle(), today())).toMatchObject({ kind: 'testedToday', dayName: 'Bas A' });
    // Écran resté ouvert : le lancement est refusé aussi.
    expect(await startMaxEffort(db.data, early as NonNullable<typeof early>, today())).toBe('gone');
    mountCard();
    expect(await screen.findByText(new RegExp(TESTED))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Saisir la séance ici' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Explication : ${TESTED}` }));
    expect(await screen.findByText(/Bas A sera proposée demain au plus tôt\./)).toBeInTheDocument();
    cleanup();
    db.clock.advance(DAY_MS);
    expect(await loadMaxEffortProposal(db.data, await cycle(), today())).toMatchObject({ kind: 'offer', dayName: 'Bas A' });
  });
});

describe('D-1439 : rotation sans jours fixes', () => {
  it('test Haut A fait, suivant ignoré : « Séance du jour » reste Haut A, repos conseillé jusqu’au lendemain', async () => {
    await finishTest();
    await ignore();
    mountCard();
    expect(await screen.findByText('Haut A')).toBeInTheDocument();
    expect(screen.getByText(REST)).toBeInTheDocument();
    cleanup();
    db.clock.advance(2 * DAY_MS);
    mountCard();
    expect(await screen.findByText('Haut A')).toBeInTheDocument();
    expect(screen.queryByText(REST)).toBeNull();
  });

  it('résumé du test : prochaine séance Haut A, repos conseillé', async () => {
    const closed = await finishTest();
    render(<WorkoutSummary access={db.data} closed={closed} onClose={vi.fn()} onJournal={vi.fn()} />);
    expect(await screen.findByText(/^Prochaine séance : Haut A/)).toBeInTheDocument();
    expect(await screen.findByText(REST)).toBeInTheDocument();
  });
});

describe('D-1442 : remplacer un mouvement prévu', () => {
  const sheet = async (name: string, onDone = vi.fn()) => {
    const workout = await (await db.data.repos.workouts()).getOpen();
    const block = groupByExercise(workout?.sets ?? [])[0];
    if (workout === null || block === undefined) throw new Error('bloc');
    render(<ReplaceExercise data={await readTrainingData(db.data)} access={db.data} workout={workout} block={block} excluded={new Set()} onRestore={vi.fn()} onCancel={vi.fn()} onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name }));
    return onDone;
  };
  /** Incliné à 60 kg × 10 d'habitude : 1RM 80 kg, test à 85 % = 68 kg, vers le bas 67,5 kg. */
  async function knownIncline(): Promise<void> {
    const r = await db.data.repos.workouts();
    const w = await r.start({ source: 'empty', name: 'Libre' });
    for (const s of (await r.addExercise(w.id, { ...INCLINE, sets: 3, targetRepsMin: 8, targetRepsMax: 10 })).sets) await r.validateSet(s.id, { reps: 10, loadKg: 60 });
    await closeWorkout(db.data, w.id);
    db.clock.advance(3_600_000);
  }
  const confirm = async (onDone: ReturnType<typeof vi.fn>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Remplacer' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    return (await db.data.repos.workouts()).getOpen();
  };

  it('1RM connu : charge du test dite, rampe et série au maximum du remplaçant, 1RM recalé à la clôture', async () => {
    await knownIncline();
    await launchTest();
    const done = await sheet('Développé incliné à la barre');
    const group = await screen.findByRole('group', { name: 'Par « Développé incliné à la barre »' });
    expect(await within(group).findByText('Il prend la place du mouvement testé : 67,5 kg au maximum de répétitions, et son 1RM sera recalé.')).toBeInTheDocument();
    const open = await confirm(done);
    expect(open?.maxEffortExercises).toEqual([INCLINE.exerciseId]);
    expect(open?.sets.every((s) => s.exerciseId === INCLINE.exerciseId)).toBe(true);
    expect(open?.sets.filter((s) => s.setKind === 'warmup').length).toBeGreaterThan(0);
    expect(open?.sets.filter((s) => s.setKind === 'work').map((s) => [s.targetLoadKg, s.targetRepsMin, s.targetRepsMax])).toEqual([[67.5, 1, null]]);
    const r = await db.data.repos.workouts();
    for (const s of open?.sets ?? []) await r.validateSet(s.id, { reps: s.setKind === 'work' ? 6 : 5, loadKg: s.targetLoadKg ?? 20 });
    await closeWorkout(db.data, open?.id ?? '');
    expect(await (await db.data.repos.progression()).maxEffortAnchor(INCLINE.exerciseId)).toMatchObject({ e1rmKg: 81 });
  });

  it('1RM inconnu : séance ordinaire pour lui, et c’est dit', async () => {
    await launchTest();
    const done = await sheet('Développé incliné à la barre');
    expect(await screen.findByText('Il ne sera pas testé : il comptera comme en séance ordinaire.')).toBeInTheDocument();
    const open = await confirm(done);
    expect(open?.maxEffortExercises).toEqual([BENCH.exerciseId]);
  });

  it('remplaçant non testable, puis retour au développé couché : rampe et 85 % retrouvés, et c’est dit', async () => {
    await launchTest();
    const first = await sheet('Développé incliné à la barre');
    await screen.findByText('Il ne sera pas testé : il comptera comme en séance ordinaire.');
    await confirm(first);
    cleanup();
    const done = await sheet('Développé couché à la barre');
    // 60 kg × 10 d'habitude : 1RM 80 kg, 85 % = 68 kg, vers le bas 67,5 kg.
    expect(await screen.findByText('Il prend la place du mouvement testé : 67,5 kg au maximum de répétitions, et son 1RM sera recalé.')).toBeInTheDocument();
    const open = await confirm(done);
    expect(open?.maxEffortExercises).toEqual([BENCH.exerciseId]);
    expect(open?.sets.every((s) => s.exerciseId === BENCH.exerciseId)).toBe(true);
    expect(open?.sets.filter((s) => s.setKind === 'warmup').length).toBeGreaterThan(0);
    expect(open?.sets.filter((s) => s.setKind === 'work').map((s) => [s.targetLoadKg, s.targetRepsMin, s.targetRepsMax])).toEqual([[67.5, 1, null]]);
  });

  const NOT_TESTED = 'Il ne sera pas testé : il comptera comme en séance ordinaire.';
  const TESTED_PRESS = 'Il prend la place du mouvement testé : 67,5 kg au maximum de répétitions, et son 1RM sera recalé.';
  /** Couché remplacé par l'incliné (1RM inconnu, non testé). */
  async function swapOut(): Promise<void> {
    await launchTest();
    const first = await sheet('Développé incliné à la barre');
    await screen.findByText(NOT_TESTED);
    await confirm(first);
    cleanup();
  }
  /** Retour au couché par la recherche : une gêne déclarée le retire des remplaçants proposés. */
  async function pickPress(): Promise<ReturnType<typeof vi.fn>> {
    const onDone = vi.fn();
    const workout = await (await db.data.repos.workouts()).getOpen();
    const block = groupByExercise(workout?.sets ?? [])[0];
    if (workout === null || block === undefined) throw new Error('bloc');
    render(<ReplaceExercise data={await readTrainingData(db.data)} access={db.data} workout={workout} block={block} excluded={new Set()} onRestore={vi.fn()} onCancel={vi.fn()} onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Chercher dans la bibliothèque' }));
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'Développé couché à la barre' } });
    const rows = await screen.findAllByRole('button', { name: /^Développé couché à la barre/ });
    fireEvent.click(rows.at(-1) as HTMLElement);
    return onDone;
  }

  it.each([
    [
      'gêne déclarée entre-temps',
      async () => {
        const read = await (await db.data.repos.injuries()).read();
        const declared = declareInjury(read, { id: u(90), muscleId: null, patterns: ['push-horizontal'], startedOn: today(), note: null }, today());
        if (!declared.ok) throw new Error(declared.issue);
        await saveInjuries(db.data.repos, read, declared.value);
      },
    ],
    ['gênes illisibles', async () => void (await db.driver.execute('ALTER TABLE injury RENAME TO injury_essai'))],
  ])('retour au mouvement prévu, %s : exercice ordinaire, sans consigne de maximum, 1RM non recalé', async (_label, obstacle) => {
    await swapOut();
    await obstacle();
    const done = await pickPress();
    expect(await screen.findByText(NOT_TESTED)).toBeInTheDocument();
    const open = await confirm(done);
    expect(open?.maxEffortExercises).toEqual([]);
    cleanup();
    useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' });
    render(
      <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
        <TrainingScreen session={{ os: 'other' }} />
      </AppContainerProvider>,
    );
    expect(await screen.findByRole('group', { name: 'Proposition' })).toBeInTheDocument();
    expect(screen.queryByText('Max de répétitions : arrête-toi à la dernière répétition propre')).toBeNull();
    const r = await db.data.repos.workouts();
    for (const s of open?.sets ?? []) await r.validateSet(s.id, { reps: 8, loadKg: 60 });
    await closeWorkout(db.data, open?.id ?? '');
    expect(await (await db.data.repos.progression()).maxEffortAnchor(BENCH.exerciseId)).toBeNull();
  });

  it('gênes illisibles puis « Réessayer » : le test est recalculé sans nouvel appui sur l’exercice', async () => {
    await swapOut();
    await db.driver.execute('ALTER TABLE injury RENAME TO injury_essai');
    await pickPress();
    expect(await screen.findByText(NOT_TESTED)).toBeInTheDocument();
    await db.driver.execute('ALTER TABLE injury_essai RENAME TO injury');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText(TESTED_PRESS)).toBeInTheDocument();
    expect(screen.queryByText(NOT_TESTED)).toBeNull();
  });

  it('« Remplacer aussi dans la routine » : la question de fin de séance n’est pas annoncée, un test ne la pose jamais', async () => {
    await launchTest();
    await sheet('Développé incliné à la barre');
    expect(await screen.findByRole('checkbox', { name: 'Remplacer aussi dans la routine' })).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/Mettre à jour la routine/)).toBeNull();
    cleanup();
    const r = await db.data.repos.workouts();
    await r.discard((await r.getOpen())?.id ?? '');
    await r.start({ source: 'routine', routineId: u(1), dayId: u(2) });
    await sheet('Développé incliné à la barre');
    expect(await screen.findByRole('checkbox', { name: 'Remplacer aussi dans la routine' })).toHaveAccessibleDescription('Sinon, la question « Mettre à jour la routine ? » sera posée à la fin de la séance.');
  });
});
