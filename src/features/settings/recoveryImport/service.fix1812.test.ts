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

  it('séance close trois jours plus tard : les jours suivants déjà calculés sont recalculés (Exertion de la veille, besoin de sommeil, muscles)', async () => {
    // Séance lourde (synthétique) : 5 × 10 × 300 kg = 15 t, Exertion > 5, besoin de sommeil du lendemain > 7 h 30.
    const repo = await db.data.repos.workouts();
    const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Jambes' }));
    await repo.addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 5, targetRepsMin: 10, targetRepsMax: 10, targetRestSec: null });
    const open = await repo.getOpen();
    db.clock.set(LAST_ACTIVITY);
    for (const set of open?.sets ?? []) await repo.validateSet(set.id, { reps: 10, loadKg: 300 });
    // RECUP-1812 (D-1336) : séries en « Dur », 48 h × 5/6 × 1,5 = 60 h pour les quadriceps ; à la fin du 10/12 (51 h après la séance), ils sont donc
    // encore à 85 %. Sans « Dur », la durée est de 40 h (80 h avant D-1336) : 100 % le 10/12, à raison, et la ligne ne prouverait plus rien.
    await repo.setDifficulty(w.id, 'squat-barbell', 'hard');
    // 09/12 et 10/12 : le 08/12 et le 09/12 sont calculés sans la séance, encore ouverte.
    await run('2026-12-09T08:00:00.000Z');
    await run('2026-12-10T08:00:00.000Z');
    const recovery = async () => db.data.repos.recovery();
    const before = await (await recovery()).getDay('2026-12-09' as LocalDate);
    expect(before?.summary.exertionPrevDay).toBe(0);
    expect(before?.summary.sleepNeedMinutes).toBe(450);
    // 11/12, 10 h (Paris) : « Terminer » ; ended_at = dernière activité (08/12).
    db.clock.set('2026-12-11T09:00:00.000Z');
    await repo.close(w.id, { endedAt: LAST_ACTIVITY });
    const after = await run('2026-12-11T09:05:00.000Z');
    // Aujourd'hui (11), la veille (10), le jour de la séance (08) et le jour suivant déjà calculé (09).
    expect(after.recomputedDays).toBe(4);
    const exertion = (await (await recovery()).getDay('2026-12-08' as LocalDate))?.summary.exertion ?? 0;
    expect(exertion).toBeGreaterThan(5);
    const next = await (await recovery()).getDay('2026-12-09' as LocalDate);
    expect(next?.summary.exertionPrevDay).toBe(exertion);
    expect(next?.summary.sleepNeedMinutes).toBeGreaterThan(450);
    for (const day of ['2026-12-09', '2026-12-10']) {
      const muscles = await (await recovery()).listMuscles(day as LocalDate);
      expect(muscles.some((m) => m.lastWorkedAt === LAST_ACTIVITY && m.percent < 100), day).toBe(true);
    }
    // Import suivant : plus rien de périmé.
    const again = await run('2026-12-11T10:00:00.000Z');
    expect(again.recomputedDays).toBe(2);
  });

  it('jour de la séance jamais calculé, lendemain calculé, clôture à J+3 : le lendemain est recalculé avec la séance de la veille', async () => {
    const repo = await db.data.repos.workouts();
    const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Jambes' }));
    await repo.addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 5, targetRepsMin: 10, targetRepsMax: 10, targetRestSec: null });
    const open = await repo.getOpen();
    db.clock.set(LAST_ACTIVITY);
    for (const set of open?.sets ?? []) await repo.validateSet(set.id, { reps: 10, loadKg: 300 });
    // Aucun import le 08/12 ni le 09/12 : premier import le 10/12 (calcule le 10 et le 09 ; le 08, sans nuit ni séance close, ne l'est pas).
    await run('2026-12-10T08:00:00.000Z');
    const recovery = async () => db.data.repos.recovery();
    expect(await (await recovery()).getDay('2026-12-08' as LocalDate)).toBeNull();
    expect((await (await recovery()).getDay('2026-12-09' as LocalDate))?.summary.exertionPrevDay).toBe(0);
    db.clock.set('2026-12-11T09:00:00.000Z');
    await repo.close(w.id, { endedAt: LAST_ACTIVITY });
    const after = await run('2026-12-11T09:05:00.000Z');
    // Aujourd'hui (11), la veille (10), le jour de la séance (08, nouveau) et le lendemain déjà calculé (09).
    expect(after.recomputedDays).toBe(4);
    const exertion = (await (await recovery()).getDay('2026-12-08' as LocalDate))?.summary.exertion ?? 0;
    expect(exertion).toBeGreaterThan(5);
    const next = await (await recovery()).getDay('2026-12-09' as LocalDate);
    expect(next?.summary.exertionPrevDay).toBe(exertion);
    expect(next?.summary.sleepNeedMinutes).toBeGreaterThan(450);
    const muscles = await (await recovery()).listMuscles('2026-12-09' as LocalDate);
    expect(muscles.some((m) => m.lastWorkedAt === LAST_ACTIVITY && m.percent < 100)).toBe(true);
    const again = await run('2026-12-11T10:00:00.000Z');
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
