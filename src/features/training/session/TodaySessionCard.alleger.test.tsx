import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecoveryDayOutput } from '../../../domain/recovery';
import { createHlcClock } from '../../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { localDayOf } from '../cycle/currentCycle';
import { TodaySessionCard } from './TodaySessionCard';

/**
 * ALLEGER-0330 (BL-207, D-1027, D-1032 seuil 33, D-1105) : la carte « Séance du jour » propose « Alléger la séance » quand la Recovery du
 * jour est finie et ≤ 33 ; rien ne change sans ce geste ; « Lancer la séance » (iPhone) ou « Saisir la séance ici » (PC, mise en page des tests) est le refus ; la raison (score, seuil) derrière ⓘ. Le choix
 * est local à la séance (réglage `training.redDay`, non publié), écrit dans la même transaction que le démarrage. Valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003b1' as DeviceId;
const START = new Date(2026, 10, 12, 9, 0, 0).getTime();
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const LIGHTEN = 'Alléger la séance';
let db: TestDb;
const mountCard = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
async function follow(): Promise<void> {
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-09' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
}
async function seedRecovery(recovery: number | null): Promise<void> {
  const day = localDayOf(db.clock.nowMs());
  const now = new Date(db.clock.nowMs()).toISOString();
  const output: RecoveryDayOutput = {
    summary: {
      day, level: recovery === null ? 'A' : 'C', recovery, abstainReason: recovery === null ? 'baseline_incomplete' : null, quality: recovery === null ? 'insufficient' : 'good',
      exertion: 2, exertionPrevDay: 3, sleepMinutes: null, sleepNeedMinutes: 450, sleepScore: null, bedtimeSigmaMinutes: null, targetZone: null, hrvMs: null, restingHr: null,
      learningNights: recovery === null ? 3 : 14, contributors: [], explanationKeys: [], computedAt: now,
    },
    muscles: [],
  };
  await (await db.data.repos.recovery()).saveDay(output);
}
const launchButton = () => screen.findByRole('button', { name: 'Saisir la séance ici' });

// Aperçu de la carte (moteur, à la demande) préchargé : aucun import froid dans un test.
beforeAll(async () => {
  await import('./todaySessionPreview');
}, 60_000);

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, START);
  await follow();
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('« Alléger la séance » sur la carte Séance du jour', () => {
  it.each([0, 20, 33])('Recovery %s : bouton secondaire « Alléger la séance » et ⓘ avec le score et le seuil ; rien n’est démarré sans geste', async (score) => {
    await seedRecovery(score);
    mountCard();
    await launchButton();
    const lighten = await screen.findByRole('button', { name: LIGHTEN });
    expect(lighten).toBeInTheDocument();
    // L'explication n'est rendue qu'à l'ouverture de ⓘ (Aujourd'hui reste minimal).
    expect(screen.queryByText(/Recovery du jour/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Explication : ${LIGHTEN}` }));
    expect(await screen.findByText(new RegExp(`Recovery du jour : ${score} sur 100, seuil 33`))).toBeInTheDocument();
    // ALLEGER-0330b (D-1105 (3), Ali le 15/12) : l'effet dit est celui de la règle : série en moins sur les secondaires seulement.
    expect(screen.getByText(/une série de moins sur les exercices secondaires \(isolation\), jamais moins d’une, les principaux gardent leurs séries ; charges −5 % sur tous/)).toBeInTheDocument();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
  });

  it.each([
    ['Recovery 34', async () => seedRecovery(34)],
    ['Recovery nulle (abstention)', async () => seedRecovery(null)],
    ['aucun résumé du jour', async () => undefined],
  ])('%s : aucune proposition', async (_label, seed) => {
    await seed();
    mountCard();
    await launchButton();
    expect(screen.queryByRole('button', { name: LIGHTEN })).toBeNull();
    expect(screen.queryByRole('button', { name: `Explication : ${LIGHTEN}` })).toBeNull();
  });

  it('Recovery illisible (lecture en échec) : aucune proposition, la carte reste lisible', async () => {
    await seedRecovery(20);
    vi.spyOn(db.data.repos, 'recovery').mockRejectedValue(new Error('base illisible'));
    mountCard();
    await launchButton();
    expect(screen.queryByRole('button', { name: LIGHTEN })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('accord : la séance démarre, choix local de CETTE séance (journée rouge acceptée et allégée), navigation vers la séance', async () => {
    await seedRecovery(20);
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: LIGHTEN }));
    await vi.waitFor(() => expect(useNavigationStore.getState().route).toMatchObject({ tab: 'training', screen: 'session' }));
    const open = await (await db.data.repos.workouts()).getOpen();
    expect(open).not.toBeNull();
    expect(open?.routineDayId).toBe(u(2));
    expect(await db.data.repos.settings.get('training.redDay')).toEqual({ v: 1, workoutId: open?.id, choice: 'accepted', recovery: 20, lightened: true });
  });

  it('refus : « Saisir la séance ici » démarre sans allègement ni choix enregistré (la journée rouge reste proposée dans la séance)', async () => {
    await seedRecovery(20);
    mountCard();
    fireEvent.click(await launchButton());
    await vi.waitFor(() => expect(useNavigationStore.getState().route).toMatchObject({ tab: 'training', screen: 'session' }));
    expect(await (await db.data.repos.workouts()).getOpen()).not.toBeNull();
    expect(await db.data.repos.settings.get('training.redDay')).toBeNull();
  });

  it('écriture du choix en échec : rien n’est démarré (même transaction), l’échec est dit', async () => {
    await seedRecovery(20);
    const real = db.data.transaction.bind(db.data);
    vi.spyOn(db.data, 'transaction').mockImplementation((work) =>
      real(async (repos) => work({ ...repos, settings: { ...repos.settings, set: () => Promise.reject(new Error('écriture refusée')) } })),
    );
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: LIGHTEN }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    vi.restoreAllMocks();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
    expect(useNavigationStore.getState().route).toEqual(INITIAL_NAVIGATION.route);
  });

  it('séance déjà ouverte : aucune proposition (carte « Reprendre »)', async () => {
    await seedRecovery(20);
    await db.data.transaction(async (r) => (await r.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(2) }));
    mountCard();
    expect(await screen.findByRole('button', { name: 'Reprendre la séance' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: LIGHTEN })).toBeNull();
    expect(screen.queryByRole('button', { name: `Explication : ${LIGHTEN}` })).toBeNull();
  });
});
