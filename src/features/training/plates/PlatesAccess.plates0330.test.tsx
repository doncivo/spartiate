import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tPlates } from '../../../i18n/trainingPlatesText';
import { tSession } from '../../../i18n/trainingSessionText';
import type { LiveActivity } from '../../../platform/liveActivity';
import type { TimerNotifier } from '../../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';

/**
 * PLATES-0330 (D-1024) : accès au calculateur depuis la charge de la série en cours (séance), la proposition de charge et la fiche d'exercice
 * (Bibliothèque). Base SQLite réelle (wasm), contenu embarqué (profil de salle actif : disques 1,25 à 30 kg, un de chaque, à vérifier).
 */

const DEVICE = '60000000-0000-4000-8000-0000000330a1' as DeviceId;
const u = (n: number): string => `9a7e0330-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const notifier: TimerNotifier = { permission: async () => 'granted', requestPermission: async () => 'granted', isPending: async () => false, schedule: async () => true, cancel: async () => undefined };
const liveActivity: LiveActivity = { isAvailable: async () => ({ available: false }) as never, start: async () => ({ started: false }) as never, end: async () => ({ ended: true, count: 0 }) };
const sideText = (kgs: readonly string[]): string => tPlates('side', { plates: kgs.map((kg) => tPlates('item', { kg })).join(tPlates('join')) });

beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);

let db: TestDb;
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-04T17:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.close();
});

const mount = (route: Route) => {
  act(() => useNavigationStore.getState().navigate(route));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
    </AppContainerProvider>,
  );
};
async function seedPast(): Promise<void> {
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: u(1), name: 'Haut A' });
  const w = await r.addExercise(u(1), { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, targetRepsMin: 8, targetRepsMax: 10 });
  for (const s of w.sets) await r.validateSet(s.id, { reps: 10, loadKg: 60 });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(u(1)));
  db.clock.advance(3 * 86_400_000);
}
async function seedCurrent(): Promise<void> {
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: u(2), name: 'Haut B' });
  await r.addExercise(u(2), { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, targetRepsMin: 8, targetRepsMax: 10 });
}

describe('PLATES-0330 : accès au calculateur', () => {
  it('séance : toucher la charge de la série en cours ouvre le calculateur sur cette charge', async () => {
    await seedCurrent();
    mount({ tab: 'training', screen: 'session' } as Route);
    const block = await screen.findByRole('region', { name: BENCH });
    const current = block.querySelector('[aria-current="step"]') as HTMLElement;
    expect(current).not.toBeNull();
    // Aucune charge saisie : rien à calculer, pas de bouton.
    expect(within(current).queryByRole('button', { name: /^Disques pour/ })).toBeNull();
    fireEvent.change(within(current).getByLabelText('Charge (kg)'), { target: { value: '82,5' } });
    fireEvent.click(within(current).getByRole('button', { name: tSession('platesFromLoad', { load: '82,5' }) }));
    const calc = await within(block).findByRole('group', { name: tPlates('title') });
    expect(within(calc).getByLabelText(tPlates('total'))).toHaveValue('82,5');
    // Profil de salle embarqué : un disque de chaque masse par côté (30 + 1,25), disques à vérifier en salle.
    expect(within(calc).getByText(sideText(['30', '1,25']))).toBeInTheDocument();
    expect(within(calc).getByText(tPlates('toVerify'))).toBeInTheDocument();
    // Une série qui n'est pas en cours n'a pas d'accès.
    const others = within(block).getAllByRole('group', { name: /^Série \d+$/ }).filter((g) => g !== current);
    for (const g of others) expect(within(g).queryByRole('button', { name: /^Disques pour/ })).toBeNull();
  });

  it('proposition : « Disques » ouvre le calculateur sur la charge proposée', async () => {
    await seedPast();
    await seedCurrent();
    mount({ tab: 'training', screen: 'session' } as Route);
    const block = await screen.findByRole('region', { name: BENCH });
    const proposal = await within(block).findByRole('group', { name: 'Proposition' });
    await within(proposal).findByText('62,5 kg × 8 · 8 · 8');
    fireEvent.click(await within(proposal).findByRole('button', { name: tPlates('open') }));
    const calc = await within(proposal).findByRole('group', { name: tPlates('title') });
    expect(within(calc).getByLabelText(tPlates('total'))).toHaveValue('62,5');
    expect(within(calc).getByText(sideText(['20', '1,25']))).toBeInTheDocument();
  });

  it('fiche d’exercice (Bibliothèque) : « Disques » ouvre le calculateur', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    mount({ tab: 'training', screen: 'library' } as Route);
    fireEvent.change(await screen.findByLabelText('Rechercher un exercice'), { target: { value: BENCH } });
    fireEvent.click(screen.getAllByRole('button', { name: BENCH })[0] as HTMLElement);
    const sheet = await screen.findByRole('article', { name: BENCH });
    const tab = within(sheet).queryByRole('radio', { name: 'Instructions' });
    if (tab) fireEvent.click(tab);
    fireEvent.click(await within(sheet).findByRole('button', { name: tPlates('open') }));
    const calc = await within(sheet).findByRole('group', { name: tPlates('title') });
    fireEvent.change(within(calc).getByLabelText(tPlates('total')), { target: { value: '100' } });
    expect(within(calc).getByText(sideText(['30', '10']))).toBeInTheDocument();
  });
});
