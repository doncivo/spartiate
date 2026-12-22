import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../domain/clock';
import { asEntityId, type DeviceId, type LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { ShortcutFileRead } from '../../../platform/shortcutFiles';
import { createShortcutImportService } from './service';

/**
 * RECUP-1812 (D-1334, D-1361) : une nuit entre dans la moyenne sur 7 jours des 6 jours suivants, puis dans leur base. Une mesure arrivée après coup
 * recalcule donc aussi les jours suivants déjà calculés, comme une clôture tardive (FIX-1812). Nuits synthétiques.
 */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-000000018122');
const NOW = '2026-11-08T10:00:00.000Z';
const LATER = '2026-11-08T11:00:00.000Z';
const dayAt = (k: number): string => new Date(Date.parse('2026-11-08T12:00:00Z') - k * 86_400_000).toISOString().slice(0, 10);
const DAYS = Array.from({ length: 35 }, (_, k) => dayAt(k));
const LATE = 5;
const SLEEP = DAYS.map((day, k) => `${dayAt(k + 1)}T23:00:00+01:00;${day}T07:00:00+01:00;Endormi`).join('\n') + '\n';
const RHR = DAYS.map((day, k) => `${day}T07:30:00+01:00;${String(52 + (k % 2))};bpm`).join('\n') + '\n';
const hrv = (withLate: boolean): string =>
  DAYS.flatMap((day, k) => (k === LATE && !withLate ? [] : [`${day}T04:00:00+01:00;${k === LATE ? '45' : String(60 + (k % 3) * 2)};ms`])).join('\n') + '\n';
const ok = (name: ShortcutFileRead['name'], text: string): ShortcutFileRead => ({ name, state: 'ok', text });

describe('RECUP-1812 : mesure de nuit arrivée après coup', () => {
  let db: TestDb;
  let reference: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE);
    reference = await openBaseDb(DEVICE);
  });
  afterEach(async () => {
    await db.close();
    await reference.close();
  });

  const run = (target: TestDb, at: string, withLate: boolean) =>
    createShortcutImportService({
      reader: { kind: 'picker', automatic: true, read: async () => [ok('hrv.csv', hrv(withLate)), ok('fc-repos.csv', RHR), ok('sommeil.csv', SLEEP)] },
      samples: () => target.data.repos.recoverySamples(),
      recovery: () => target.data.repos.recovery(),
      workouts: async () => [],
      clock: createManualClock(at),
      timeZone: 'Europe/Paris',
      log: () => undefined,
    }).run('manual');
  const scores = async (target: TestDb): Promise<(number | null | undefined)[]> => {
    const repo = await target.data.repos.recovery();
    return Promise.all(Array.from({ length: 10 }, async (_, k) => (await repo.getDay(dayAt(k) as LocalDate))?.summary.recovery));
  };

  it('HRV d’il y a 5 jours importée après coup : les jours suivants donnent le même score que si elle était arrivée à temps ; les jours d’avant ne sont pas recalculés', async () => {
    await run(db, NOW, false);
    const before = await scores(db);
    expect(before[LATE]).toBeNull();
    await run(reference, NOW, true);
    const expected = await scores(reference);
    // Sinon le test ne prouve rien : la nuit tardive change les scores des jours suivants.
    expect(before[LATE - 1]).not.toBe(expected[LATE - 1]);
    const result = await run(db, LATER, true);
    expect(await scores(db)).toEqual(expected);
    // Jours 5, 4, 3, 2, veille et aujourd'hui.
    expect(result.recomputedDays).toBe(6);
    // Import suivant, rien de nouveau : aujourd'hui et la veille seulement.
    expect((await run(db, '2026-11-08T12:00:00.000Z', true)).recomputedDays).toBe(2);
  });
});
