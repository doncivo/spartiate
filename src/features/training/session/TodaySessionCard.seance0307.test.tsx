import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { TodaySessionCard } from './TodaySessionCard';

/**
 * SEANCE-0307 : carte Séance (Aujourd'hui et accueil de l'Entraînement) et section Cycle. C-075 : un échec de lecture est dit, avec
 * « Réessayer ». C-074 : le jour local est relu au retour au premier plan (et à minuit, même crochet que Aujourd'hui, D-607) : la semaine du
 * cycle change sans rouvrir l'écran. Dimanche 15 novembre 2026, 23:59:30 (heure locale) ; cycle commencé le lundi 9 : dernière minute de la semaine 1.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003a7' as DeviceId;
const START = new Date(2026, 10, 15, 23, 59, 30).getTime();
const u = (n: number): string => `3a700000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
let db: TestDb;
const container = () => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
const mountCard = () =>
  render(
    <AppContainerProvider container={container()}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
async function follow(): Promise<void> {
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-09' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
}
/** Retour au premier plan après minuit (veille de l'appareil). */
function wakeAfterMidnight(): void {
  act(() => {
    db.clock.advance(60_000);
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, START);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('C-075 : carte Séance en échec de lecture', () => {
  it('l’échec est dit (role alert) avec « Réessayer » ; la relecture réussie rend la carte', async () => {
    const real = await db.data.repos.workouts();
    const spy = vi.spyOn(db.data.repos, 'workouts').mockResolvedValue({ ...real, getOpen: () => Promise.reject(new Error('base illisible')) });
    mountCard();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('La séance du jour n’a pas pu être lue.');
    spy.mockRestore();
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: 'Commencer une séance' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('C-074 : jour relu sans rouvrir l’écran', () => {
  it('carte Séance : « Semaine 1 sur 4 » puis « Semaine 2 sur 4 » au retour après minuit', async () => {
    await follow();
    mountCard();
    expect(await screen.findByText('Semaine 1 sur 4')).toBeInTheDocument();
    wakeAfterMidnight();
    expect(await screen.findByText('Semaine 2 sur 4')).toBeInTheDocument();
  });

  it('section Cycle : la semaine courante suit le jour relu', async () => {
    await follow();
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'cycle' } as Route));
    render(
      <AppContainerProvider container={container()}>
        <TrainingScreen session={{ os: 'other' }} />
      </AppContainerProvider>,
    );
    const region = await screen.findByRole('region', { name: 'Cycle d’entraînement' });
    expect(await within(region).findByText(/^Semaine 1 sur 4/)).toBeInTheDocument();
    wakeAfterMidnight();
    expect(await within(region).findByText(/^Semaine 2 sur 4/)).toBeInTheDocument();
  });
});
