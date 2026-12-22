import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dayExertion, muscleRecovery, type RecoveryWorkout } from '../../../domain/recovery';
import type { SetTechnique } from '../../../domain/training';
import { asEntityId, type DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { AppContainer } from '../../app/container';
import { loadRecoveryWorkouts } from './index';

/**
 * SI-1 (audit 0.34) : en myo-reps et en rest-pause, une série compte 1 + ⅔ par mini-série validée, 3 au plus (`volumeUnits`, D-1353, D-1354), dans la
 * récupération par muscle comme dans Progrès. Durée = 48 h × séries / 6 (bornée à 24 à 48 h) × « Dur » (D-1336, D-1360). Données synthétiques.
 */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000051a1');
const START = '2026-12-08T17:00:00.000Z';
const NOW = '2026-12-08T19:00:00.000Z';

describe('SI-1 : volume des mini-séries dans la récupération par muscle', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, START);
  });
  afterEach(async () => {
    await db.close();
  });

  /** Développé couché : `normal` séries ordinaires puis, avec une technique, une activation et `minis` mini-séries (les `undone` dernières non cochées). */
  async function session(normal: number, group: { technique: SetTechnique; minis: number; undone?: number; leadDone?: boolean } | null, hard = false): Promise<RecoveryWorkout> {
    const repo = await db.data.repos.workouts();
    const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Pecs' }));
    const { sets } = await repo.addExercise(w.id, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: normal + (group === null ? 0 : 1), targetRepsMin: 8, targetRepsMax: 12, targetRestSec: null });
    for (const s of sets.slice(0, normal)) await repo.validateSet(s.id, { reps: 10, loadKg: 60 });
    const lead = sets[normal];
    if (group !== null && lead !== undefined) {
      await repo.updateSet(lead.id, { setKind: 'work', technique: group.technique });
      if (group.leadDone !== false) await repo.validateSet(lead.id, { reps: 12, loadKg: 60 });
      for (let i = 0; i < group.minis; i += 1) {
        const mini = await db.data.transaction(async (repos) => (await repos.workouts()).addMiniSet(lead.id));
        if (i < group.minis - (group.undone ?? 0)) await repo.validateSet(mini.id, { reps: 4, loadKg: 60 });
      }
    }
    if (hard) await repo.setDifficulty(w.id, 'bench-press-barbell', 'hard');
    await repo.close(w.id);
    const loaded = await loadRecoveryWorkouts({ data: db.data } as unknown as AppContainer, '2026-12-01T00:00:00.000Z');
    expect(loaded).toHaveLength(1);
    return loaded[0] as RecoveryWorkout;
  }
  const chestHours = (w: RecoveryWorkout): number | undefined => muscleRecovery({ workouts: [w], now: NOW }).find((m) => m.muscleId === 'chest')?.hours;

  it.each(['myo', 'rest_pause'] as const)('%s : 2 séries et une activation à 5 mini-séries = 5 séries → 40 h (8 lignes donnaient 48 h)', async (technique) => {
    expect(chestHours(await session(2, { technique, minis: 5 }))).toBeCloseTo(40, 6);
  });

  it('« Dur » s’applique toujours : la même séance → 60 h', async () => {
    expect(chestHours(await session(2, { technique: 'myo', minis: 5 }, true))).toBeCloseTo(60, 6);
  });

  it('mini-série non cochée hors du compte : 3 séries, activation et 1 mini-série validée sur 3 = 4 séries ⅔ → 37 h 20', async () => {
    expect(chestHours(await session(3, { technique: 'myo', minis: 3, undone: 2 }))).toBeCloseTo((48 * (3 + 5 / 3)) / 6, 6);
  });

  it('activation non cochée : ses mini-séries ne comptent pas (comme Progrès), 4 séries → 32 h', async () => {
    expect(chestHours(await session(4, { technique: 'myo', minis: 3, leadDone: false }))).toBeCloseTo(32, 6);
  });

  it('séries normales inchangées : 5 séries → 40 h', async () => {
    const five = await session(5, null);
    expect(chestHours(five)).toBeCloseTo(40, 6);
    expect(five.sets.every((s) => s.volumeSets === undefined)).toBe(true);
  });

  it('Exertion inchangée : toutes les lignes comptent par leurs kg et répétitions, mini-séries comprises', async () => {
    const w = await session(2, { technique: 'myo', minis: 5 });
    const tonnes = (60 * (10 + 10 + 12 + 5 * 4)) / 1000;
    expect(dayExertion([w], '2026-12-08', 'Europe/Paris').muscuLoad).toBeCloseTo(tonnes * 20, 6);
  });
});
