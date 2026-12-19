import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeviceId, LocalDate } from '../../domain/types';
import { addDays } from '../../domain/localDate';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { readAchievements } from './achievementsData';

/** SUCCES-0340 (relecture de #360) : le Strength Score rejoué lit toutes les pesées, pas les 400 dernières. Valeurs SYNTHÉTIQUES. */
const DEVICE = '60000000-0000-4000-8000-0000000003b3' as DeviceId;
let db: TestDb;

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-12-01T08:00:00.000Z');
});
afterEach(async () => {
  await db.close();
});

describe('lecture des succès : pesées', () => {
  it('historique long (450 pesées) : toutes lues, la plus ancienne comprise', async () => {
    const repo = await db.data.repos.bodyWeights();
    const first = '2025-08-01' as LocalDate;
    for (let i = 0; i < 450; i += 1) await repo.saveManual({ date: addDays(first, i), kg: 80, timezone: 'Europe/Paris' }, '2026-12-01' as LocalDate);
    const data = await readAchievements(db.data, '2026-12-01' as LocalDate, 'monday');
    expect(data.input.strength?.weighIns).toHaveLength(450);
    expect(data.input.strength?.weighIns.some((w) => w.date === first)).toBe(true);
  });
});
