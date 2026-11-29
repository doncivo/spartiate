import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, type TestDb } from '../../../src/db/repositories/sql/testSetup';
import type { DeviceId, IsoDateTime } from '../../../src/domain/types';

// CLEAN-0311 (D-915, BL-133, C-133, BL-042) : `Repositories` ne porte plus les dépôts hérités dont aucun scénario vivant ne se sert. Ceux qui restent sont
// la liste fermée ci-dessous, chacun avec sa raison ; un dépôt hérité nouveau (ou un retiré qui revient) est refusé.
const root = resolve(__dirname, '..', '..', '..');
const SELF = '60000000-0000-4000-8000-0000000000c1' as DeviceId;
const AT = '2026-10-05T08:00:00.000Z' as IsoDateTime;

/** Dépôts hérités gardés : scénarios de synchro, de purge, de reprise ou de mise à jour sans équivalent Spartiate (docs/CLEAN-0311.md). */
const KEPT_LEGACY = ['tasks', 'projects', 'recurrences', 'routines', 'routineLogs', 'reminders', 'checklists', 'checklistItems'];
const REMOVED_LEGACY = ['goals', 'spaces'];

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(SELF, AT);
});
afterEach(() => db.close());

describe('dépôts hérités de CircleTasks (CLEAN-0311)', () => {
  it('`Repositories` ne contient plus ni `goals` ni `spaces`', () => {
    const keys = Object.keys(db.data.repos);
    for (const name of REMOVED_LEGACY) expect(keys, name).not.toContain(name);
  });

  it('les dépôts hérités restants sont exactement la liste gardée', () => {
    const legacy = ['spaces', 'projects', 'tasks', 'recurrences', 'routines', 'routineLogs', 'reminders', 'goals', 'checklists', 'checklistItems'];
    expect(Object.keys(db.data.repos).filter((k) => legacy.includes(k)).sort()).toEqual([...KEPT_LEGACY].sort());
  });

  it('les modules des dépôts et règles retirés n’existent plus', () => {
    for (const path of [
      'src/db/repositories/goalRepository.ts',
      'src/db/repositories/sql/goalRepository.ts',
      'src/db/repositories/sql/goalRepository.test.ts',
      'src/domain/taskTrash.ts',
      'src/domain/taskTrash.test.ts',
      'src/domain/notificationStatus.ts',
    ]) {
      expect(existsSync(join(root, path)), path).toBe(false);
    }
  });
});
