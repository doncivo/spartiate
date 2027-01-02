import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { CURVE_SESSIONS_LOADED } from '../../../domain/training/exerciseCurve';
import type { Exercise, ExerciseSession } from '../../../domain/training/types';
import type { DeviceId, IsoDateTime, LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { ExerciseCurve } from './ExerciseCurve';
import { reportRead } from '../historyReport';

/**
 * COURBE-0330 (BL-209, D-1025) : courbe par exercice dans la fiche (onglet Historique sur l'iPhone, colonne de droite sur le PC) : trois
 * courbes (1RM estimé, meilleure série, volume), records marqués, périodes, tableau des séances sous la courbe ; états illisible, limite
 * de lecture et exercice sans courbe. Base de test et données SYNTHÉTIQUES.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;
const BENCH = 'Développé couché à la barre';
const DAY_MS = 86_400_000;
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
let db: TestDb;

async function closeBench(sets: readonly (readonly [number, number])[], afterDays = 7): Promise<void> {
  await db.data.transaction(async (r) => {
    const repo = await r.workouts();
    const w = await repo.start({ source: 'empty', name: 'Haut' });
    const next = await repo.addExercise(w.id, { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: sets.length, targetRepsMin: 6, targetRepsMax: 10 });
    for (const [i, [loadKg, reps]] of sets.entries()) {
      const set = next.sets[i];
      if (!set) throw new Error('série absente');
      await repo.validateSet(set.id, { loadKg, reps, durationSec: null, rir: null });
    }
    await repo.close(w.id);
  });
  db.clock.advance(afterDays * DAY_MS);
}

function stubLayout(pc: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: pc, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

async function openSheet(): Promise<HTMLElement> {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'library' } as Route));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <TrainingScreen />
    </AppContainerProvider>,
  );
  fireEvent.change(await screen.findByLabelText('Rechercher un exercice'), { target: { value: BENCH } });
  fireEvent.click(screen.getAllByRole('button', { name: BENCH })[0] as HTMLElement);
  return screen.findByRole('article', { name: BENCH });
}

const chartName = (sheet: HTMLElement): string => norm(within(within(sheet).getByRole('region', { name: 'Courbe de l’exercice' })).getByRole('img').getAttribute('aria-label'));

beforeAll(async () => {
  await import('../media/ExerciseMedia');
  await import('./ExerciseCurve');
});
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-10-20T17:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await db.close();
});

describe('fiche de l’exercice : courbe, records, périodes, tableau (iPhone, onglet Historique)', () => {
  it('trois courbes au choix, records marqués, tableau des séances de la plus récente à la plus ancienne', async () => {
    stubLayout(false);
    await closeBench([[60, 8], [60, 8]]); // 1RM 76 · série 480 · volume 960
    await closeBench([[62.5, 8], [62.5, 8]]); // 79 · 500 · 1000 : record des trois
    await closeBench([[60, 10]]); // 80 · 600 · 600 : record 1RM et série
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Historique' }));
    const region = await within(sheet).findByRole('region', { name: 'Courbe de l’exercice' });
    expect(within(region).getByRole('radio', { name: '3 mois' })).toHaveAttribute('aria-checked', 'true');
    expect(within(region).getByRole('radio', { name: '1RM estimé' })).toHaveAttribute('aria-checked', 'true');
    expect(chartName(sheet)).toMatch(/^1RM estimé sur les 3 derniers mois : de 76 kg \(.+\) à 80 kg \(.+\), 3 séances, 2 records\.$/);
    const chart = within(region).getByRole('img');
    expect(chart.querySelectorAll('.ct-curve__record')).toHaveLength(2);
    expect(chart.querySelectorAll('.ct-curve__dot')).toHaveLength(1);
    expect(within(region).getByText('Point cerclé : record, au-dessus de toutes les séances d’avant.')).toBeInTheDocument();

    fireEvent.click(within(region).getByRole('radio', { name: 'Meilleure série' }));
    expect(chartName(sheet)).toMatch(/^Meilleure série sur les 3 derniers mois : de 480 kg \(.+\) à 600 kg \(.+\), 3 séances, 2 records\.$/);
    fireEvent.click(within(region).getByRole('radio', { name: 'Volume' }));
    expect(chartName(sheet)).toMatch(/^Volume sur les 3 derniers mois : de 960 kg \(.+\) à 600 kg \(.+\), 3 séances, 1 record\.$/);

    const table = within(region).getByRole('table', { name: 'Séances de l’exercice sur la période' });
    const rows = within(table).getAllByRole('row');
    expect(within(rows[0] as HTMLElement).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Séance', '1RM estimé', 'Meilleure série', 'Volume', 'Record']);
    expect(rows).toHaveLength(4);
    const cells = (i: number) => within(rows[i] as HTMLElement).getAllByRole('cell').map((c) => norm(c.textContent));
    expect(cells(1).slice(1)).toEqual(['80 kg', '60 kg × 10', '600 kg', '1RM, série']);
    expect(cells(2).slice(1)).toEqual(['79 kg', '62,5 kg × 8', '1 000 kg', '1RM, série, volume']);
    expect(cells(3).slice(1)).toEqual(['76 kg', '60 kg × 8', '960 kg', '']);
  });

  it('périodes : 3 mois ne trace que les séances récentes, Tout reprend tout l’historique ; un record ancien n’est pas battu', async () => {
    stubLayout(false);
    await closeBench([[100, 5]], 150); // 117 · 500 · 500, cinq mois plus tôt
    await closeBench([[60, 8]]);
    await closeBench([[62.5, 8]]);
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Historique' }));
    const region = await within(sheet).findByRole('region', { name: 'Courbe de l’exercice' });
    expect(chartName(sheet)).toMatch(/^1RM estimé sur les 3 derniers mois : de 76 kg \(.+\) à 79 kg \(.+\), 2 séances, aucun record\.$/);
    expect(within(within(region).getByRole('table')).getAllByRole('row')).toHaveLength(3);
    fireEvent.click(within(region).getByRole('radio', { name: 'Tout' }));
    expect(chartName(sheet)).toMatch(/^1RM estimé sur tout l’historique : de 117 kg \(.+\) à 79 kg \(.+\), 3 séances, aucun record\.$/);
    expect(within(within(region).getByRole('table')).getAllByRole('row')).toHaveLength(4);
  });

  it('une seule séance sur la période : pas de tracé, la valeur est dite', async () => {
    stubLayout(false);
    await closeBench([[60, 8], [60, 8]]);
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Historique' }));
    const region = await within(sheet).findByRole('region', { name: 'Courbe de l’exercice' });
    expect(within(region).queryByRole('img')).toBeNull();
    expect(norm(within(region).getByText(/^Une seule séance sur la période/).textContent)).toMatch(/^Une seule séance sur la période : 76 kg \(.+\)\.$/);
  });
});

describe('fiche sur le PC : courbe dans la colonne de droite, sans onglet', () => {
  it('la courbe est visible à l’ouverture de la fiche', async () => {
    stubLayout(true);
    await closeBench([[60, 8]]);
    await closeBench([[62.5, 8]]);
    const sheet = await openSheet();
    await within(sheet).findByRole('region', { name: 'Courbe de l’exercice' });
    expect(chartName(sheet)).toMatch(/^1RM estimé sur les 3 derniers mois : de 76 kg .+, 2 séances, 1 record\.$/);
  });
});

describe('bloc seul : lecture, limite, exercice sans courbe', () => {
  const EXERCISE = { id: 'bench-press-barbell', nameFr: BENCH, metric: 'load-reps', equipment: ['barbell'], muscles: [] } as unknown as Exercise;
  const TODAY = '2026-12-15' as LocalDate;
  const accessWith = (history: () => Promise<ExerciseSession[]>): { access: DataAccess; calls: unknown[][] } => {
    const calls: unknown[][] = [];
    const access = { repos: { progression: async () => ({ history: async (...args: unknown[]) => (calls.push(args), history()) }) } } as unknown as DataAccess;
    return { access, calls };
  };
  /** Même accès, avec des pesées (exercice lesté, D-1408). */
  const withWeights = (access: DataAccess, listRecent: () => Promise<readonly { date: string; kg: number }[]>): DataAccess =>
    ({ repos: { ...access.repos, bodyWeights: async () => ({ listRecent }) } }) as unknown as DataAccess;

  it('lit toute la lecture de la courbe (pas les 12 séances de la fiche)', async () => {
    const { access, calls } = accessWith(async () => []);
    render(<ExerciseCurve access={access} exercise={EXERCISE} held={1} today={TODAY} />);
    expect(await screen.findByText('Aucune séance close de cet exercice.')).toBeInTheDocument();
    expect(calls).toEqual([['bench-press-barbell', CURVE_SESSIONS_LOADED, reportRead]]);
  });

  it('lecture en échec : dit, jamais une courbe vide présentée comme vraie', async () => {
    const { access } = accessWith(async () => {
      throw new Error('base illisible');
    });
    render(<ExerciseCurve access={access} exercise={EXERCISE} held={1} today={TODAY} />);
    expect(await screen.findByText('Historique illisible : aucune courbe affichée.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('lecture pleine : la limite est dite, jamais une coupe silencieuse', async () => {
    const full = Array.from({ length: CURVE_SESSIONS_LOADED }, (_, i): ExerciseSession => ({
      workoutId: `w${String(i)}`,
      endedAt: new Date(Date.parse('2026-12-14T18:00:00.000Z') - i * 2 * 86_400_000).toISOString() as IsoDateTime,
      difficulty: null,
      sets: [{ position: 1, setKind: 'work', done: true, reps: 8, loadKg: 60, rir: null }],
    }));
    const { access } = accessWith(async () => full);
    render(<ExerciseCurve access={access} exercise={EXERCISE} held={1} today={TODAY} />);
    expect(await screen.findByText(`Les ${String(CURVE_SESSIONS_LOADED)} dernières séances seulement.`)).toBeInTheDocument();
  });

  it('exercice au poids du corps, assisté ou sans charge : pas de courbe, raison dite', async () => {
    const { access } = accessWith(async () => []);
    const weighed = withWeights(access, async () => []);
    const { unmount } = render(<ExerciseCurve access={weighed} exercise={{ ...EXERCISE, bodyweightFraction: 1 } as Exercise} held={null} today={TODAY} />);
    expect(await screen.findByText('Pas de courbe : sans pesée, la charge totale (corps + lest) est inconnue.')).toBeInTheDocument();
    unmount();
    render(<ExerciseCurve access={access} exercise={{ ...EXERCISE, metric: 'time' } as Exercise} held={1} today={TODAY} />);
    expect(await screen.findByText('Pas de courbe : exercice sans charge (chrono ou distance).')).toBeInTheDocument();
  });

  it('exercice lesté (Q-222 B, D-1408) : 1RM en charge totale avec le lest équivalent, une seule courbe ; poids illisible : dit', async () => {
    const history = async (): Promise<ExerciseSession[]> => [
      { workoutId: 'a', endedAt: '2026-12-01T18:00:00.000Z' as IsoDateTime, difficulty: null, sets: [{ position: 1, setKind: 'work', done: true, reps: 10, loadKg: 20, rir: null }] },
    ];
    const exercise = { ...EXERCISE, bodyweightFraction: 1, equipment: ['pull-up-bar'] } as Exercise;
    const { access } = accessWith(history);
    const { unmount } = render(<ExerciseCurve access={withWeights(access, async () => [{ date: '2026-12-01', kg: 80 }])} exercise={exercise} held={null} today={TODAY} />);
    const table = await screen.findByRole('table', { name: 'Séances de l’exercice sur la période' });
    expect(within(table).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Séance', '1RM estimé', 'Record']);
    expect(norm(within(table).getAllByRole('cell')[1]?.textContent ?? '')).toBe('133,3 kg au total, soit 53,3 kg de lest');
    expect(screen.queryByText('Meilleure série')).toBeNull();
    unmount();
    render(<ExerciseCurve access={withWeights(access, () => Promise.reject(new Error('illisible')))} exercise={exercise} held={null} today={TODAY} />);
    expect(await screen.findByText('Pas de courbe : ton poids est illisible pour l’instant.')).toBeInTheDocument();
  });

  it('paire d’haltères : 1RM et charge de la meilleure série en « 2 × … »', async () => {
    const { access } = accessWith(async () => [
      { workoutId: 'a', endedAt: '2026-12-01T18:00:00.000Z' as IsoDateTime, difficulty: null, sets: [{ position: 1, setKind: 'work', done: true, reps: 8, loadKg: 24, rir: null }] },
    ]);
    render(<ExerciseCurve access={access} exercise={EXERCISE} held={2} today={TODAY} />);
    const table = await screen.findByRole('table', { name: 'Séances de l’exercice sur la période' });
    const cells = within(within(table).getAllByRole('row')[1] as HTMLElement).getAllByRole('cell').map((c) => norm(c.textContent));
    expect(cells.slice(1, 3)).toEqual(['2 × 30 kg', '2 × 24 kg × 8']);
  });
});
