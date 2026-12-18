import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asEntityId, type DeviceId, type LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { ShortcutFileRead } from '../../../platform/shortcutFiles';
import type { AppContainer } from '../../app/container';
import { loadRecoveryWorkouts } from './index';
import { createShortcutImportService } from './service';

/**
 * FIX-1812 (BL-216) : une séance restée ouverte, close plus tard à l'heure de sa dernière activité (FIX-0320a, D-1014), tombe sur un jour passé.
 * La CLÔTURE (instant du geste, `updated_at` de la séance) rend ce jour périmé ; un jour qu'aucune clôture ni mesure n'a touché n'est pas recalculé.
 */

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-000000001812');
const H = 3_600_000;
// 08/12, 20 h (Paris) : séance ouverte ; dernière série à 21 h (Paris).
const OPENED = '2026-12-08T19:00:00.000Z';
const LAST_ACTIVITY = '2026-12-08T20:00:00.000Z';
const FC = '2026-12-08T07:00:00+01:00;55;bpm\n';
const files = (): ShortcutFileRead[] => [{ name: 'fc-repos.csv', state: 'ok', text: FC }];

describe('FIX-1812 : jour d’une séance close plus tard à l’heure de sa dernière activité', () => {
  let db: TestDb;

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, OPENED);
  });
  afterEach(async () => {
    await db.close();
  });

  const run = async (at: string) => {
    db.clock.set(at);
    const service = createShortcutImportService({
      reader: { kind: 'picker', automatic: true, read: async () => files() },
      samples: () => db.data.repos.recoverySamples(),
      recovery: () => db.data.repos.recovery(),
      workouts: (since) => loadRecoveryWorkouts({ data: db.data } as unknown as AppContainer, since),
      clock: db.clock,
      timeZone: 'Europe/Paris',
      log: () => undefined,
    });
    return service.run('manual');
  };

  async function openWithOneSet(): Promise<string> {
    const repo = await db.data.repos.workouts();
    const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Jambes' }));
    await repo.addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 1, targetRepsMin: 5, targetRepsMax: 5, targetRestSec: null });
    const open = await repo.getOpen();
    db.clock.set(LAST_ACTIVITY);
    await repo.validateSet(open?.sets[0]?.id ?? '', { reps: 5, loadKg: 100 });
    return w.id;
  }

  const exertionOf = async (day: string) => (await (await db.data.repos.recovery()).getDay(day as LocalDate))?.summary.exertion;

  it('séance ouverte la veille au soir, jour calculé ensuite, clôture deux jours plus tard : le jour de la séance est recalculé avec elle, une seule fois', async () => {
    const id = await openWithOneSet();
    // 09/12, 9 h (Paris) : le 08/12 (veille) est calculé sans la séance, encore ouverte.
    await run('2026-12-09T08:00:00.000Z');
    expect(await exertionOf('2026-12-08')).toBe(0);
    // 10/12, 10 h (Paris) : « Terminer » du bandeau ; ended_at = dernière activité (08/12), updated_at = geste.
    db.clock.set('2026-12-10T09:00:00.000Z');
    await (await db.data.repos.workouts()).close(id, { endedAt: LAST_ACTIVITY });
    const after = await run('2026-12-10T09:05:00.000Z');
    expect(after.recomputedDays).toBe(3);
    expect(await exertionOf('2026-12-08')).toBeGreaterThan(0);
    expect((await (await db.data.repos.recovery()).listMuscles('2026-12-08' as LocalDate)).length).toBeGreaterThan(0);
    // Import suivant : la clôture est déjà prise en compte, le 08/12 n'est plus recalculé.
    const again = await run('2026-12-10T10:00:00.000Z');
    expect(again.recomputedDays).toBe(2);
  });

  it('séance close le soir même : le jour passé, non touché depuis son calcul, n’est pas recalculé', async () => {
    const id = await openWithOneSet();
    db.clock.set('2026-12-08T20:30:00.000Z');
    await (await db.data.repos.workouts()).close(id);
    await run('2026-12-09T08:00:00.000Z');
    const exertion = await exertionOf('2026-12-08');
    expect(exertion).toBeGreaterThan(0);
    const later = await run('2026-12-10T09:05:00.000Z');
    expect(later.recomputedDays).toBe(2);
    expect(await exertionOf('2026-12-08')).toBe(exertion);
  });
});
