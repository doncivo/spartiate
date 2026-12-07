import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import { DEFAULT_GENERATION_CONFIG as CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { readTrainingData } from '../trainingState';

/**
 * FIX-0320c (BL-194, D-1016, D-1010) : plusieurs cycles actifs (commencés sur deux appareils). La notice pose une question fermée : A garde
 * le cycle suivi (début le plus récent) et clôt l'autre à cette date, B garde l'autre, « Plus tard » ne change rien. Le choix est confirmé
 * explicitement avant toute écriture (clôture définitive). Base SQLite réelle (wasm), lundi 9 novembre 2026.
 */

const DEVICE = '60000000-0000-4000-8000-0000000003cd' as DeviceId;
const u = (n: number): string => `5e7f9a0b-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OTHER = '6d3c2b1a-0000-4000-8000-0000000003cf';
const THIRD = '6d3c2b1a-0000-4000-8000-0000000003ce';
const routine = (n: number, name: string): RoutineInput => ({
  id: u(n),
  name,
  mode: 'programme',
  days: [{ id: u(n + 1), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(n + 2), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
});

let db: TestDb;
const open = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'cycle' } as Route));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  return render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
};
const region = () => screen.findByRole('region', { name: 'Cycle d’entraînement' });
const rows = () => db.driver.select<{ routine_id: string; start_date: string; status: string; outcome: string | null; ended_on: string | null }>(
  'SELECT routine_id, start_date, status, outcome, ended_on FROM mesocycle ORDER BY start_date, id',
);

/** Cycle « Haut / Bas » commencé ici le 9 novembre, puis cycle actif reçu de l'autre appareil (Full Body, début `otherStart`). */
async function twoDevices(otherStart: string, third?: string): Promise<HTMLElement> {
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-09' as LocalDate, weeks: 5 }, CONFIG);
  if (spec === null) throw new Error('spec');
  const first = await db.data.transaction(async (repos) => (await repos.mesocycles()).start(spec, { today: '2026-11-09' as LocalDate }));
  const copy = async (id: string, start: string) =>
    db.driver.execute(
      `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc)
       SELECT ?, ?, ?, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc FROM mesocycle WHERE id = ?`,
      [id, u(10), start, first.id],
    );
  await copy(OTHER, otherStart);
  if (third !== undefined) await copy(THIRD, third);
  await db.driver.execute('DELETE FROM sync_outbox');
  open();
  const r = await region();
  await within(r).findByText(/^Plusieurs cycles sont actifs/);
  return r;
}

// Bloc, contenu d'entraînement et dépôts compilés et lus une fois avant les tests (dans l'app, déjà chargés au premier affichage).
beforeAll(async () => {
  await import('./CycleView');
  const warm = await openBaseDb(DEVICE);
  await Promise.all([readTrainingData(warm.data), warm.data.repos.workouts(), warm.data.repos.mesocycles()]);
  await warm.close();
});
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(routine(1, 'Haut / Bas'));
  await (await db.data.repos.trainingRoutines()).create(routine(10, 'Full Body'));
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('cycles actifs en double (FIX-0320c, D-1016)', () => {
  it('question fermée : A, B et « Plus tard » ; « Plus tard » ne change rien et la question peut être rouverte', async () => {
    const r = await twoDevices('2026-11-05');
    expect(within(r).getByText('Plusieurs cycles sont actifs (commencés sur deux appareils). Lequel garder ?')).toBeInTheDocument();
    expect(within(r).getByRole('button', { name: 'Garder le cycle commencé le 9 novembre (Haut / Bas) et clore l’autre à cette date' })).toBeInTheDocument();
    expect(within(r).getByRole('button', { name: 'Garder l’autre, commencé le 5 novembre (Full Body)' })).toBeInTheDocument();
    const before = await rows();
    fireEvent.click(within(r).getByRole('button', { name: 'Plus tard' }));
    expect(within(r).queryByRole('button', { name: /^Garder/ })).toBeNull();
    expect(within(r).getByText('Plusieurs cycles sont actifs (commencés sur deux appareils). Lequel garder ?')).toBeInTheDocument();
    expect(await rows()).toEqual(before);
    expect(await db.driver.select('SELECT * FROM sync_outbox')).toEqual([]);
    fireEvent.click(within(r).getByRole('button', { name: 'Choisir le cycle à garder' }));
    expect(within(r).getByRole('button', { name: 'Garder l’autre, commencé le 5 novembre (Full Body)' })).toBeInTheDocument();
  });

  it('A : confirmation explicite avant écriture (« Annuler » n’écrit rien), puis l’autre cycle est clos au 9 novembre et publié', async () => {
    const r = await twoDevices('2026-11-05');
    const before = await rows();
    fireEvent.click(within(r).getByRole('button', { name: 'Garder le cycle commencé le 9 novembre (Haut / Bas) et clore l’autre à cette date' }));
    let dialog = screen.getByRole('alertdialog', { name: 'Garder le cycle commencé le 9 novembre (Haut / Bas) ?' });
    expect(within(dialog).getByText('L’autre cycle est clos au 9 novembre. La clôture est définitive.')).toBeInTheDocument();
    expect(await rows()).toEqual(before);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await rows()).toEqual(before);
    fireEvent.click(within(r).getByRole('button', { name: 'Garder le cycle commencé le 9 novembre (Haut / Bas) et clore l’autre à cette date' }));
    dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Garder ce cycle' }));
    await within(r).findByText('Semaine 1 sur 5 · Haut / Bas');
    expect(within(r).queryByText(/^Plusieurs cycles sont actifs/)).toBeNull();
    expect(await rows()).toEqual([
      { routine_id: u(10), start_date: '2026-11-05', status: 'completed', outcome: 'stopped', ended_on: '2026-11-09' },
      { routine_id: u(1), start_date: '2026-11-09', status: 'active', outcome: null, ended_on: null },
    ]);
    // Cycle écarté clos, cycle gardé réaffirmé (relecture sync-icloud : deux choix croisés ne closent jamais les deux).
    const queued = await db.driver.select<{ row_id: string }>("SELECT DISTINCT row_id FROM sync_outbox WHERE table_name = 'mesocycle' ORDER BY row_id");
    expect(queued.map((r) => r.row_id).sort()).toEqual([OTHER, (await db.driver.select<{ id: string }>("SELECT id FROM mesocycle WHERE status = 'active'"))[0]?.id].sort());
  });

  it('B : garder l’autre ; le cycle le plus récent est clos au début du cycle gardé (5 novembre), l’autre devient suivi', async () => {
    const r = await twoDevices('2026-11-05');
    fireEvent.click(within(r).getByRole('button', { name: 'Garder l’autre, commencé le 5 novembre (Full Body)' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Garder le cycle commencé le 5 novembre (Full Body) ?' });
    expect(within(dialog).getByText('L’autre cycle est clos au 5 novembre. La clôture est définitive.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Garder ce cycle' }));
    await within(r).findByText('Semaine 1 sur 5 · Full Body');
    expect(await rows()).toEqual([
      { routine_id: u(10), start_date: '2026-11-05', status: 'active', outcome: null, ended_on: null },
      { routine_id: u(1), start_date: '2026-11-09', status: 'completed', outcome: 'stopped', ended_on: '2026-11-05' },
    ]);
  });

  it('D-1010 : cycle gardé qui commence lundi prochain : l’autre est clos aujourd’hui, dit comme tel', async () => {
    const r = await twoDevices('2026-11-16');
    fireEvent.click(within(r).getByRole('button', { name: 'Garder le cycle qui commence le 16 novembre (Full Body) et clore l’autre aujourd’hui' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('L’autre cycle est clos au 9 novembre. La clôture est définitive.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Garder ce cycle' }));
    await within(r).findByText('Le cycle commence le 16 novembre.');
    expect((await rows()).find((row) => row.routine_id === u(1))).toMatchObject({ status: 'completed', ended_on: '2026-11-09' });
  });

  it('trois cycles : « clore les autres », un seul reste actif', async () => {
    const r = await twoDevices('2026-11-05', '2026-11-03');
    fireEvent.click(within(r).getByRole('button', { name: 'Garder le cycle commencé le 9 novembre (Haut / Bas) et clore les autres à cette date' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Les autres cycles sont clos au 9 novembre. La clôture est définitive.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Garder ce cycle' }));
    await within(r).findByText('Semaine 1 sur 5 · Haut / Bas');
    expect((await rows()).filter((row) => row.status === 'active')).toHaveLength(1);
  });
});
