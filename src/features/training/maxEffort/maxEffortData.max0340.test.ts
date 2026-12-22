import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import type { MesocycleRecord } from '../../../db/repositories/mesocycleRepository';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/** MAX-0340 (relecture à froid) : séance faite jamais reproposée après une pause ; gênes illisibles : aucune proposition. Valeurs inventées. */
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 360).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const day = (d: string): LocalDate => d as LocalDate;
const noon = (month: number, d: number): number => new Date(2026, month - 1, d, 12, 0, 0).getTime();
let db: TestDb;
let cycle: MesocycleRecord;
beforeAll(async () => {
  await (await import('../content')).loadTrainingContent();
}, 60_000);
beforeEach(async () => {
  // Cycle de 4 semaines commencé le 12/10 : décharge finie le 8/11, fenêtre ouverte le 9/11.
  db = await openBaseDb('60000000-0000-4000-8000-000000000343' as DeviceId, noon(10, 20));
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const repo = await db.data.repos.workouts();
  const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 75 });
  await repo.close(w.id);
  const spec = createMesocycleSpec({ routineId: u(1), startDate: day('2026-10-12'), weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  cycle = await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: day('2026-10-20') }));
});
afterEach(async () => {
  await db.close();
});

describe('proposition de la séance effort maximal', () => {
  it('faite le 10/11, pause du 11 au 25/11 : jamais reproposée le 30/11 (fenêtre et séance faite dans la même unité, jours effectifs)', async () => {
    db.clock.set(noon(11, 10));
    const offer = await loadMaxEffortProposal(db.data, cycle, day('2026-11-10'));
    if (offer === null) throw new Error('proposition');
    await startMaxEffort(db.data, offer);
    const repo = await db.data.repos.workouts();
    const open = await repo.getOpen();
    if (open === null) throw new Error('séance');
    for (const s of open.sets) await repo.validateSet(s.id, { reps: 6, loadKg: s.targetLoadKg ?? 20 });
    await repo.close(open.id);
    db.clock.set(noon(11, 30));
    const paused = { ...cycle, pauses: [{ from: day('2026-11-11'), to: day('2026-11-25'), lightWeek: false }] };
    expect(await loadMaxEffortProposal(db.data, paused, day('2026-11-30'))).toBeNull();
  });

  it('non faite, même pause : encore proposée le 30/11 (7 jours effectifs)', async () => {
    db.clock.set(noon(11, 30));
    const paused = { ...cycle, pauses: [{ from: day('2026-11-11'), to: day('2026-11-25'), lightWeek: false }] };
    expect((await loadMaxEffortProposal(db.data, paused, day('2026-11-30')))?.kind).toBe('offer');
  });

  it('gênes illisibles : aucune proposition, l’erreur remonte à l’écran qui la journalise', async () => {
    db.clock.set(noon(11, 10));
    await db.driver.execute('DROP TABLE injury');
    await expect(loadMaxEffortProposal(db.data, cycle, day('2026-11-10'))).rejects.toThrow();
  });
});
