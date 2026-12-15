import { afterEach, describe, expect, it } from 'vitest';
import { buildExportArchive, canonicalHash, EXPORT_SV, IPHONE_WRITTEN_TABLES, parseExportArchive, TABLE_SINCE_SV, TRAINING_EXPORT_TABLES, type ExportData } from '../../../domain/exportImport/archive';
import { FULL_EXPORT_TABLES } from '../../../domain/exportImport/fullExport';
import { planImport } from '../../../domain/exportImport/plan';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * EAU-0330 (BL-208, D-1026, schéma 28) : l'archive porte les VERRES D'EAU (`water_intake`) ; l'export complet aussi. Une archive de la 0.32.x (schéma 27,
 * sans la table) s'importe sans rien supprimer, même en « remplacer » ; une ligne incohérente n'est jamais écrite. Données synthétiques.
 */
const A = '60000000-0000-4000-8000-0000000000e5' as DeviceId;
const B = '60000000-0000-4000-8000-0000000000e6' as DeviceId;
const DAY = '2026-12-15' as LocalDate;

const opened: TestDb[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (device: DeviceId): Promise<TestDb> => {
  const db = await openBaseDb(device, '2026-12-15T08:00:00.000Z');
  opened.push(db);
  return db;
};
const read = async (db: TestDb): Promise<ExportData> => (await db.data.repos.exportImport()).readExportData();
const parse = async (data: ExportData, sv: number) => {
  const archive = await buildExportArchive(data, { date: '2026-12-15T10:00:00.000Z', sv });
  return parseExportArchive(archive.bytes, { currentSv: EXPORT_SV, currentYear: 2026 });
};
const apply = async (db: TestDb, incoming: ExportData, mode: 'merge' | 'replace', sv: number) => {
  const parsed = await parse(incoming, sv);
  return db.data.transaction(async (repos) => {
    const repo = await repos.exportImport();
    const plan = planImport(await repo.readExportData(), parsed.data, mode);
    await repo.applyImport(plan, 2026);
    return plan;
  });
};
const live = async (db: TestDb) => (await (await db.data.repos.waterIntakes()).listBetween('2026-01-01' as LocalDate, '2026-12-31' as LocalDate)).map((g) => [g.date, g.time, g.ml]);
const seed = async (db: TestDb): Promise<void> => {
  await (await db.data.repos.waterIntakes()).add({ date: DAY, time: '09:30', ml: 250 });
  db.clock.advance(1_000);
  await (await db.data.repos.waterIntakes()).add({ date: DAY, time: '12:00', ml: 330 });
};

describe('export / import des verres d’eau (EAU-0330)', () => {
  it('table exportée, depuis le schéma 28, écrite par les deux appareils, présente dans l’export complet', () => {
    expect(EXPORT_SV).toBeGreaterThanOrEqual(28);
    expect(TRAINING_EXPORT_TABLES).toContain('water_intake');
    expect(TABLE_SINCE_SV.water_intake).toBe(28);
    expect((IPHONE_WRITTEN_TABLES as readonly string[]).includes('water_intake')).toBe(false);
    expect(FULL_EXPORT_TABLES).toContain('water_intake');
  });

  it('aller-retour : verres identiques (hash canonique), publiés comme toute écriture ; un verre annulé n’est pas exporté', async () => {
    const source = await open(A);
    await seed(source);
    const gone = await (await source.data.repos.waterIntakes()).add({ date: DAY, time: '15:00', ml: 500 });
    await (await source.data.repos.waterIntakes()).remove(gone.id);
    const data = await read(source);
    expect(data.training?.water_intake?.map((r) => Number(r.values['ml'])).sort((x, y) => x - y)).toEqual([250, 330]);
    const target = await open(B);
    await apply(target, data, 'merge', 28);
    expect(await canonicalHash(await read(target))).toBe(await canonicalHash(data));
    expect(await live(target)).toEqual([[DAY, '09:30', 250], [DAY, '12:00', 330]]);
    expect(await target.driver.select('SELECT table_name FROM sync_outbox GROUP BY table_name ORDER BY table_name')).toEqual([{ table_name: 'water_intake' }]);
  });

  it('archive 0.32.x (schéma 27, sans la table) : importée sans perte, « remplacer » ne supprime aucun verre ; archive 28 sans verre : verres supprimés', async () => {
    const db = await open(A);
    await seed(db);
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-12-14' as never, kg: 80, timezone: 'Europe/Paris' }, '2026-12-15' as never);
    const old = await read(db);
    const training = { ...old.training };
    delete (training as Record<string, unknown>)['water_intake'];
    const target = await open(B);
    await seed(target);
    await apply(target, { ...old, training }, 'replace', 27);
    expect(await live(target)).toHaveLength(2);
    expect(await target.driver.select('SELECT kg FROM body_weight WHERE deleted_at IS NULL')).toEqual([{ kg: 80 }]);
    const empty = await read(await open(B));
    await apply(target, { ...empty, training: { ...empty.training, water_intake: [] } }, 'replace', 28);
    expect(await live(target)).toEqual([]);
  });

  it('ligne incohérente (identifiant non UUID, millilitres hors bornes, heure illisible) : refusée à l’import, rien n’est écrit', async () => {
    const good = await open(A);
    await seed(good);
    const base = await read(good);
    const patched = (patch: (row: { id: string; values: Record<string, string | number | null> }) => void): ExportData => {
      const rows = (base.training?.water_intake ?? []).map((r) => ({ id: r.id, values: { ...r.values } }));
      for (const row of rows) patch(row);
      return { ...base, training: { ...base.training, water_intake: rows } } as ExportData;
    };
    const cases: [string, ExportData][] = [
      ['id non UUID', patched((r) => (r.id = 'water|1'))],
      ['ml nul', patched((r) => (r.values['ml'] = 0))],
      ['ml trop grand', patched((r) => (r.values['ml'] = 5001))],
      ['ml décimal', patched((r) => (r.values['ml'] = 250.5))],
      ['heure illisible', patched((r) => (r.values['time'] = '9h30'))],
    ];
    for (const [label, bad] of cases) {
      const target = await open(B);
      let refused = false;
      try {
        await apply(target, bad, 'merge', 28);
      } catch {
        refused = true;
      }
      expect(refused, label).toBe(true);
      expect(await live(target), label).toEqual([]);
    }
  });
});
