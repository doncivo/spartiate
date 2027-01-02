import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { logFailure } from '../../../platform/desktop/log';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, setLeaveGuard, useNavigationStore, type Route } from '../../app/navigation';
import { closeWorkout } from '../session/closeWorkout';
import * as redDayState from '../session/redDayState';
import { WorkoutSummary } from '../session/WorkoutSummary';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';

vi.mock('../../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

/**
 * MAX-0340 : la séance effort maximal hors de la carte d'Aujourd'hui : bouton du bilan (D-1245), consigne en séance et marque du journal (D-1250),
 * 1RM recalé au résumé (Q-115 A, D-1250) ; lecture en échec journalisée, jamais silencieuse. Base SQLite réelle, valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-000000000344' as DeviceId;
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 380).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const LAUNCH = 'Lancer la séance effort maximal';
let db: TestDb;
const open = (target: 'cycle' | 'history' | 'session') => {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: target } as Route));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  return render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
};
/** Séance effort maximal ouverte : une AMRAP à 85 kg. */
const startMax = async () =>
  (await db.data.repos.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(2), maxEffortPlan: [{ exerciseId: 'bench-press-barbell', exerciseName: BENCH, setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 }] });
async function closeMax(reps: number, loadKg = 85) {
  const w = await startMax();
  for (const s of w.sets) await (await db.data.repos.workouts()).validateSet(s.id, { reps, loadKg });
  return closeWorkout(db.data, w.id);
}

beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);
beforeEach(async () => {
  vi.mocked(logFailure).mockClear();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, new Date(2026, 10, 12, 9, 0, 0).getTime());
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  // 1RM d'avant : 75 × 10, Epley 100 kg.
  const repo = await db.data.repos.workouts();
  const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await repo.validateSet(s.id, { reps: 10, loadKg: 75 });
  await closeWorkout(db.data, w.id);
  db.clock.advance(3_600_000);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

/** Cycle de 4 semaines fini le 9/11 : fenêtre ouverte le 12/11. */
async function finishedCycle(): Promise<void> {
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-12' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: '2026-11-12' as LocalDate }));
}

describe('bilan de l’écran Cycle', () => {
  it('« Lancer la séance effort maximal » (Q-231 B, D-1418) à côté de « Répéter » : un geste lance la séance marquée et ouvre l’écran de séance', async () => {
    await finishedCycle();
    open('cycle');
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    fireEvent.click(await within(region).findByRole('button', { name: LAUNCH }));
    await waitFor(async () => expect((await (await db.data.repos.workouts()).getOpen())?.maxEffort).toBe(true));
    await waitFor(() => expect(useNavigationStore.getState().route).toMatchObject({ tab: 'training', screen: 'session' }));
  });

  it('travail non enregistré (UI-6) : la question précède le lancement depuis le bilan ; refus : rien n’est écrit ; accord : séance lancée, une seule question', async () => {
    await finishedCycle();
    open('cycle');
    await screen.findByRole('button', { name: LAUNCH });
    const before = useNavigationStore.getState().route;
    const asked: (() => void)[] = [];
    const release = setLeaveGuard((leave) => void asked.push(leave));
    try {
      const launch = screen.getByRole('button', { name: LAUNCH });
      fireEvent.click(launch);
      await waitFor(() => expect(asked).toHaveLength(1));
      // Refus : la question est posée avant toute écriture, rien n'est lancé et le bouton reste utilisable.
      expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
      expect(useNavigationStore.getState().route).toEqual(before);
      expect(launch).toBeEnabled();
      fireEvent.click(launch);
      await waitFor(() => expect(asked).toHaveLength(2));
      act(() => asked[1]?.());
      await waitFor(() => expect(useNavigationStore.getState().route).toMatchObject({ tab: 'training', screen: 'session' }));
      expect((await (await db.data.repos.workouts()).getOpen())?.maxEffort).toBe(true);
      // Accord donné : la navigation qui suit l'écriture ne redemande rien.
      expect(asked).toHaveLength(2);
    } finally {
      release();
    }
  });

  it('proposition illisible : aucun bouton, le bilan reste, l’échec est journalisé', async () => {
    await finishedCycle();
    const failure = new Error('gênes illisibles');
    vi.spyOn(db.data.repos, 'injuries').mockRejectedValue(failure);
    open('cycle');
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    await waitFor(() => expect(logFailure).toHaveBeenCalledWith('training', failure));
    expect(within(region).queryByRole('button', { name: LAUNCH })).toBeNull();
    expect(within(region).getByRole('heading', { name: /Bilan/ })).toBeInTheDocument();
  });

  it('récupération illisible (D-1415) : aucun bouton, le bilan dit pourquoi', async () => {
    await finishedCycle();
    await db.driver.execute('DROP TABLE recovery_day');
    open('cycle');
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    expect(await within(region).findByText('Séance effort maximal non proposée : récupération illisible')).toBeInTheDocument();
    expect(within(region).queryByRole('button', { name: LAUNCH })).toBeNull();
  });

  it('refusée ailleurs pendant que le bilan est ouvert : rien ne démarre, le bouton s’efface et c’est dit', async () => {
    await finishedCycle();
    open('cycle');
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    const launch = await within(region).findByRole('button', { name: LAUNCH });
    await db.driver.execute('UPDATE mesocycle SET max_effort_ignored_block = 0');
    fireEvent.click(launch);
    await waitFor(() => expect(within(region).queryByRole('button', { name: LAUNCH })).toBeNull());
    expect(within(region).getByText('La séance effort maximal n’est plus proposée : rien n’a été lancé.')).toBeInTheDocument();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
    expect(within(region).getByRole('button', { name: 'Répéter le cycle' })).toBeEnabled();
  });

  it('séance déjà ouverte : rien ne démarre, la raison dite est la séance ouverte, le bouton reste', async () => {
    await finishedCycle();
    const other = await (await db.data.repos.workouts()).start({ source: 'empty', name: 'Libre' });
    open('cycle');
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    fireEvent.click(await within(region).findByRole('button', { name: LAUNCH }));
    expect(await within(region).findByText('Une séance est déjà ouverte : termine-la ou abandonne-la d’abord. Rien n’a été lancé.')).toBeInTheDocument();
    expect(within(region).queryByRole('alert')).toBeNull();
    expect((await (await db.data.repos.workouts()).getOpen())?.id).toBe(other.id);
    expect(await within(region).findByRole('button', { name: LAUNCH })).toBeEnabled();
  });
});

/** Relecture à froid de 5fce350b0 : la séance effort maximal ne retient qu'un exercice par mouvement ; jamais un écart de routine. */
describe('routine intacte après la séance effort maximal', () => {
  const routineNow = async () => (await (await db.data.repos.trainingRoutines()).get(u(1)))?.days[0]?.exercises.map((e) => `${e.exerciseName} × ${String(e.sets)}`);
  const WHOLE = [`${BENCH} × 3`, 'Curl × 2'];
  beforeEach(async () => {
    await db.data.transaction(async (r) => (await r.trainingRoutines()).addExercise(u(2), { id: u(4), exerciseId: 'biceps-curl-dumbbell', exerciseName: 'Curl', sets: 2, repMin: 8, repMax: 12, rir: null, restSec: 90, position: 1 }));
  });

  it('clôture : aucun écart, aucune question en attente, rien à « Oui »', async () => {
    const closed = await closeMax(6);
    expect(closed.routineDiff).toEqual({ added: [], removed: [], setsChanged: [], hasChanges: false });
    expect(await db.data.repos.settings.get('training.routineUpdateAsk')).toBeNull();
    render(<WorkoutSummary access={db.data} closed={closed} onClose={vi.fn()} onJournal={vi.fn()} />);
    await screen.findByText('1RM recalé : 100 → 102 kg');
    expect(screen.queryByRole('button', { name: 'Oui' })).toBeNull();
  });

  it('applyRoutineUpdate appelé quand même : aucune écriture, la routine garde ses exercices', async () => {
    const closed = await closeMax(6);
    const diff = await (await db.data.repos.workouts()).applyRoutineUpdate(closed.workout.id);
    expect(diff.hasChanges).toBe(false);
    expect(await routineNow()).toEqual(WHOLE);
  });

  it('question restée en attente (version d’avant) : effacée à l’ouverture de la séance, jamais posée', async () => {
    const closed = await closeMax(6);
    await db.data.repos.settings.set('training.routineUpdateAsk', closed.workout.id);
    open('session');
    await waitFor(async () => expect(await db.data.repos.settings.get('training.routineUpdateAsk')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Oui' })).toBeNull();
    expect(await routineNow()).toEqual(WHOLE);
  });
});

describe('en séance et au journal', () => {
  it('journée rouge (D-1249 : séance commencée jamais modifiée) : ni allègement ni fatigue déclarée, sans effet ici ; une séance ordinaire les garde', async () => {
    const FATIGUE = 'Fatigue déclarée (facultatif)';
    await (await db.data.repos.recovery()).saveDay({
      summary: {
        day: '2026-11-12', level: 'C', recovery: 20, abstainReason: null, quality: 'good', exertion: 2, exertionPrevDay: 3, sleepMinutes: 450, sleepNeedMinutes: 450, sleepScore: null,
        bedtimeSigmaMinutes: null, targetZone: null, hrvMs: 50, restingHr: 50, learningNights: 14, contributors: [], explanationKeys: [], computedAt: new Date(db.clock.nowMs()).toISOString(),
      },
      muscles: [],
    });
    const redDay = vi.spyOn(redDayState, 'loadRedDay');
    const plain = await (await db.data.repos.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(2) });
    const { unmount } = open('session');
    expect(await screen.findByRole('region', { name: 'Journée rouge' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: FATIGUE })).toBeInTheDocument();
    unmount();
    await (await db.data.repos.workouts()).discard(plain.id);
    redDay.mockClear();
    await startMax();
    open('session');
    await screen.findByRole('group', { name: 'Ressenti de l’exercice' });
    await waitFor(() => expect(redDay).toHaveBeenCalled());
    await act(async () => void (await redDay.mock.results[0]?.value));
    expect(screen.queryByRole('region', { name: 'Journée rouge' })).toBeNull();
    expect(screen.queryByRole('group', { name: FATIGUE })).toBeNull();
  });

  it('séance marquée : aucune proposition ordinaire à côté de la cible (ni « Accepter » ni deload) ; le ressenti reste', async () => {
    await startMax();
    open('session');
    expect(await screen.findByRole('group', { name: 'Ressenti de l’exercice' })).toBeInTheDocument();
    expect(screen.getByText('Cible : 85 kg')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Proposition' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accepter' })).toBeNull();
  });


  it('séance ouverte : marque sous le titre ; consigne sur la ligne de la série au maximum, jamais en tête ni à l’échauffement (Q-230 B, D-1417)', async () => {
    const AMRAP = 'Max de répétitions : arrête-toi à la dernière répétition propre';
    const plan = (setKind: 'warmup' | 'work', kg: number) => ({ exerciseId: 'bench-press-barbell', exerciseName: BENCH, setKind, targetRepsMin: setKind === 'work' ? 1 : 5, targetRepsMax: setKind === 'work' ? null : 5, targetLoadKg: kg, targetRestSec: null });
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2), maxEffortPlan: [plan('warmup', 50), plan('work', 85)] });
    const { unmount } = open('session');
    expect(await screen.findByText('Effort maximal')).toBeInTheDocument();
    const hints = screen.getAllByText(AMRAP);
    expect(hints).toHaveLength(1);
    expect(within(screen.getByRole('group', { name: 'Série 1' })).getByText(AMRAP)).toBe(hints[0]);
    unmount();
    // Série ajoutée à la main : pas une série au maximum, aucune consigne sur elle.
    await repo.addSet(w.id, 'bench-press-barbell', { setKind: 'work' });
    open('session');
    await screen.findByRole('group', { name: 'Série 2' });
    expect(screen.getAllByText(AMRAP)).toHaveLength(1);
  });

  it('exercice ajouté à la main (D-1435) : proposition ordinaire, aucune consigne de maximum ; l’exercice prévu garde la sienne', async () => {
    const AMRAP = 'Max de répétitions : arrête-toi à la dernière répétition propre';
    const w = await startMax();
    await (await db.data.repos.workouts()).addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat barre', sets: 1, targetRepsMin: 6, targetRepsMax: 10 });
    open('session');
    const added = await screen.findByRole('region', { name: 'Squat barre', hidden: true });
    expect(await within(added).findByRole('group', { name: 'Proposition', hidden: true })).toBeInTheDocument();
    expect(within(added).queryByText(AMRAP)).toBeNull();
    const planned = screen.getByRole('region', { name: BENCH });
    expect(within(planned).getByText(AMRAP)).toBeInTheDocument();
    expect(within(planned).queryByRole('group', { name: 'Proposition' })).toBeNull();
  });

  it('journal : « Effort maximal » sur la ligne et dans le détail, jamais sur la séance ordinaire', async () => {
    await closeMax(6);
    open('history');
    const items = within(await screen.findByRole('list', { name: 'Séances terminées' })).getAllByRole('listitem');
    expect(items.map((i) => /Effort maximal/.test(i.textContent ?? ''))).toEqual([true, false]);
    fireEvent.click(within(items[0] as HTMLElement).getByRole('button', { name: /Haut A/ }));
    expect(await within(await screen.findByRole('region', { name: 'Détail de la séance' })).findByText('Effort maximal')).toBeInTheDocument();
  });
});

describe('résumé de séance : 1RM recalé (Q-115 A, D-1250)', () => {
  const summary = (closed: Awaited<ReturnType<typeof closeMax>>) => render(<WorkoutSummary access={db.data} closed={closed} onClose={vi.fn()} onJournal={vi.fn()} />);

  it('85 × 6 : « 1RM recalé : 100 → 102 kg », sans mention de borne', async () => {
    summary(await closeMax(6));
    expect(await screen.findByText('1RM recalé : 100 → 102 kg')).toBeInTheDocument();
    expect(screen.queryByText(/hausse limitée à 10 %/)).toBeNull();
  });

  it('85 × 12 (Epley 119) : borné à 110, « hausse limitée à 10 % »', async () => {
    summary(await closeMax(12));
    expect(await screen.findByText('1RM recalé : 100 → 110 kg')).toBeInTheDocument();
    expect(screen.getByText('hausse limitée à 10 %')).toBeInTheDocument();
  });

  it('nombres à la française : 86 × 6 → 103,2 kg', async () => {
    summary(await closeMax(6, 86));
    expect(await screen.findByText('1RM recalé : 100 → 103,2 kg')).toBeInTheDocument();
  });

  it('séance ordinaire : aucune ligne, aucune lecture de recalage', async () => {
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
    for (const s of w.sets) await repo.validateSet(s.id, { reps: 10, loadKg: 75 });
    summary(await closeWorkout(db.data, w.id));
    await screen.findByRole('region', { name: /./ });
    expect(screen.queryByText(/1RM recalé/)).toBeNull();
  });

  it('lecture impossible : résumé intact, échec journalisé', async () => {
    const closed = await closeMax(6);
    const failure = new Error('historique illisible');
    const repo = await db.data.repos.progression();
    vi.spyOn(db.data.repos, 'progression').mockResolvedValue({ ...repo, history: () => Promise.reject(failure) });
    summary(closed);
    await waitFor(() => expect(logFailure).toHaveBeenCalledWith('training', failure));
    expect(screen.queryByText(/1RM recalé/)).toBeNull();
  });

  describe('mouvement lesté : total et lest équivalent, comme la fiche (D-1408)', () => {
    const PULL = 'Tractions lestées';
    const weigh = async () => void (await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-11-12' as LocalDate, kg: 80, timezone: 'Europe/Paris' }, '2026-11-12' as LocalDate));
    /** 1RM d'avant : corps 80 + lest 20, 10 répétitions ; test : lest 32, 6 répétitions. */
    const closePullUps = async () => {
      await db.data.transaction(async (r) => (await r.trainingRoutines()).addExercise(u(2), { id: u(5), exerciseId: 'pull-up-weighted', exerciseName: PULL, sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 1 }));
      const repo = await db.data.repos.workouts();
      const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
      for (const s of w.sets) await repo.validateSet(s.id, { reps: 10, loadKg: s.exerciseId === 'pull-up-weighted' ? 20 : 75 });
      await closeWorkout(db.data, w.id);
      db.clock.advance(3_600_000);
      const max = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2), maxEffortPlan: [{ exerciseId: 'pull-up-weighted', exerciseName: PULL, setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 32, targetRestSec: 180 }] });
      for (const s of max.sets) await repo.validateSet(s.id, { reps: 6, loadKg: 32 });
      return closeWorkout(db.data, max.id);
    };

    it('corps 80 kg : « 133,3 → 134,4 kg au total, soit 54,4 kg de lest »', async () => {
      await weigh();
      summary(await closePullUps());
      expect(await screen.findByText('1RM recalé : 133,3 → 134,4 kg au total, soit 54,4 kg de lest')).toBeInTheDocument();
    });

    it('sans pesée : aucun 1RM, et la raison de la fiche', async () => {
      summary(await closePullUps());
      expect(await screen.findByText('Pas de 1RM : sans pesée, la charge totale (corps + lest) est inconnue.')).toBeInTheDocument();
      expect(screen.queryByText(/1RM recalé/)).toBeNull();
    });

    it('poids illisible : aucun 1RM, dit comme tel et journalisé, jamais « sans pesée »', async () => {
      await weigh();
      const closed = await closePullUps();
      const failure = new Error('poids illisible');
      vi.spyOn(db.data.repos, 'bodyWeights').mockRejectedValue(failure);
      summary(closed);
      expect(await screen.findByText('Pas de 1RM : ton poids est illisible pour l’instant.')).toBeInTheDocument();
      expect(logFailure).toHaveBeenCalledWith('training', failure);
      expect(screen.queryByText(/1RM recalé/)).toBeNull();
    });
  });
});

