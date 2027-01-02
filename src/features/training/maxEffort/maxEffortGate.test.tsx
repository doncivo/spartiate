import { cleanup, render, screen, waitFor } from '@testing-library/react';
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
import { TodaySessionCard } from '../session/TodaySessionCard';
import { warmTraining } from '../warmTraining';

/**
 * MAX-0340 (relecture à froid) : la carte « Séance du jour » ne charge le module de la séance effort maximal (et le moteur) que si l'état du cycle
 * peut l'ouvrir ; lecture en échec : la carte d'avant, échec journalisé. Valeurs inventées.
 */
const loadMaxEffortProposal = vi.hoisted(() => vi.fn());
vi.mock('./MaxEffortCard', () => ({ MaxEffortCard: () => null, loadMaxEffortProposal }));
vi.mock('../../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

const DEVICE = '60000000-0000-4000-8000-000000000345' as DeviceId;
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 390).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
let db: TestDb;
beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);
beforeEach(async () => {
  loadMaxEffortProposal.mockReset().mockResolvedValue(null);
  vi.mocked(logFailure).mockClear();
  db = await openBaseDb(DEVICE, new Date(2026, 10, 12, 9, 0, 0).getTime());
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
});
afterEach(async () => {
  cleanup();
  await db.close();
});
async function cardWith(startDate: string, weeks: 4 | 'unlimited' = 4): Promise<void> {
  const spec = createMesocycleSpec({ routineId: u(1), startDate: startDate as LocalDate, weeks }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: '2026-11-12' as LocalDate }));
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
}

describe('module de la séance effort maximal sur la carte « Séance du jour »', () => {
  it('cycle actif, semaine 1 du premier bloc : jamais chargé', async () => {
    await cardWith('2026-11-09');
    expect(await screen.findByRole('button', { name: 'Saisir la séance ici' })).toBeInTheDocument();
    expect(loadMaxEffortProposal).not.toHaveBeenCalled();
  });

  it('cycle fini : chargé ; proposition illisible : la carte d’avant et l’échec journalisé', async () => {
    const failure = new Error('gênes illisibles');
    loadMaxEffortProposal.mockRejectedValue(failure);
    await cardWith('2026-10-12');
    expect(await screen.findByRole('button', { name: 'Commencer une séance' })).toBeInTheDocument();
    await waitFor(() => expect(logFailure).toHaveBeenCalledWith('training', failure));
  });
});
