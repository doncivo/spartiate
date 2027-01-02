import { afterEach, describe, expect, it } from 'vitest';
import { buildExportArchive, canonicalHash, EXPORT_SV, IPHONE_WRITTEN_TABLES, parseExportArchive, TABLE_SINCE_SV, TRAINING_EXPORT_TABLES, type ExportData } from '../../../domain/exportImport/archive';
import { FULL_EXPORT_TABLES } from '../../../domain/exportImport/fullExport';
import { planImport } from '../../../domain/exportImport/plan';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * VIDEO-0340 (BL-222, D-1195, schéma 29) : l'archive porte les LIENS VIDÉO choisis par Ali (`exercise_video_link`) ; l'export complet aussi. Une archive de
 * la 0.33.x (schéma 28, sans la table) s'importe sans rien supprimer, même en « remplacer » ; une ligne incohérente n'est jamais écrite.
 */
const A = '60000000-0000-4000-8000-0000000000e7' as DeviceId;
const B = '60000000-0000-4000-8000-0000000000e8' as DeviceId;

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
const apply = async (db: TestDb, incoming: ExportData, mode: 'merge' | 'replace', sv: number) => {
  const archive = await buildExportArchive(incoming, { date: '2026-12-15T10:00:00.000Z', sv });
  const parsed = await parseExportArchive(archive.bytes, { currentSv: EXPORT_SV, currentYear: 2026 });
  return db.data.transaction(async (repos) => {
    const repo = await repos.exportImport();
    const plan = planImport(await repo.readExportData(), parsed.data, mode);
    await repo.applyImport(plan, 2026);
    return plan;
  });
};
const live = async (db: TestDb) => [...(await (await db.data.repos.exerciseVideoLinks()).list())];
const seed = async (db: TestDb): Promise<void> => {
  await (await db.data.repos.exerciseVideoLinks()).set('bench-press-barbell', 'https://youtu.be/abc');
  db.clock.advance(1_000);
  await (await db.data.repos.exerciseVideoLinks()).set('squat-barbell', 'https://example.com/squat');
};

describe('export / import des liens vidéo (VIDEO-0340)', () => {
  it('table exportée depuis le schéma 29, écrite par les deux appareils, présente dans l’export complet', () => {
    expect(EXPORT_SV).toBe(31); // MAX-0340 : schéma 31 (séance effort maximal). MYO-0340 : schéma 30 (myo-reps, rest-pause, gauche/droite) ; la table reste exportée depuis le 29.
    expect(TRAINING_EXPORT_TABLES).toContain('exercise_video_link');
    expect(TABLE_SINCE_SV.exercise_video_link).toBe(29);
    expect((IPHONE_WRITTEN_TABLES as readonly string[]).includes('exercise_video_link')).toBe(false);
    expect(FULL_EXPORT_TABLES).toContain('exercise_video_link');
  });

  it('aller-retour : liens identiques (hash canonique), publiés comme toute écriture ; un lien rendu au lien proposé n’est pas exporté', async () => {
    const source = await open(A);
    await seed(source);
    await (await source.data.repos.exerciseVideoLinks()).set('plank', 'https://youtu.be/plank');
    await (await source.data.repos.exerciseVideoLinks()).clear('plank');
    const data = await read(source);
    expect(data.training?.exercise_video_link?.map((r) => r.id).sort()).toEqual(['video|bench-press-barbell', 'video|squat-barbell']);
    const target = await open(B);
    await apply(target, data, 'merge', 29);
    expect(await canonicalHash(await read(target))).toBe(await canonicalHash(data));
    expect(await live(target)).toEqual([
      ['bench-press-barbell', 'https://youtu.be/abc'],
      ['squat-barbell', 'https://example.com/squat'],
    ]);
    expect(await target.driver.select('SELECT table_name FROM sync_outbox GROUP BY table_name ORDER BY table_name')).toEqual([{ table_name: 'exercise_video_link' }]);
  });

  it('archive 0.33.x (schéma 28, sans la table) : importée sans perte, « remplacer » ne supprime aucun lien ; archive 29 sans lien : liens retirés', async () => {
    const db = await open(A);
    await seed(db);
    const old = await read(db);
    const training = { ...old.training };
    delete (training as Record<string, unknown>)['exercise_video_link'];
    const target = await open(B);
    await seed(target);
    await apply(target, { ...old, training }, 'replace', 28);
    expect(await live(target)).toHaveLength(2);
    const empty = await read(await open(B));
    await apply(target, { ...empty, training: { ...empty.training, exercise_video_link: [] } }, 'replace', 29);
    expect(await live(target)).toEqual([]);
  });

  it('ligne incohérente (identifiant ≠ video|<exercice>, adresse non https ou avec identifiant) : refusée à l’import, rien n’est écrit', async () => {
    const good = await open(A);
    await seed(good);
    const base = await read(good);
    const patched = (patch: (row: { id: string; values: Record<string, string | number | null> }) => void): ExportData => {
      const rows = (base.training?.exercise_video_link ?? []).map((r) => ({ id: r.id, values: { ...r.values } }));
      for (const row of rows) patch(row);
      return { ...base, training: { ...base.training, exercise_video_link: rows } } as ExportData;
    };
    const cases: [string, ExportData][] = [
      ['id sans préfixe', patched((r) => (r.id = String(r.values['exercise_id'])))],
      ['id d’un autre exercice', patched((r) => (r.id = 'video|autre'))],
      ['http', patched((r) => (r.values['url'] = 'http://youtu.be/abc'))],
      ['identifiant dans l’adresse', patched((r) => (r.values['url'] = 'https://u:p@example.com/v'))],
      ['adresse vide', patched((r) => (r.values['url'] = ''))],
    ];
    // Une seule base cible : un refus n'écrit rien, elle reste vide d'un cas à l'autre (vérifié après chaque cas).
    const target = await open(B);
    for (const [label, bad] of cases) {
      let refused = false;
      try {
        await apply(target, bad, 'merge', 29);
      } catch {
        refused = true;
      }
      expect(refused, label).toBe(true);
      expect(await live(target), label).toEqual([]);
    }
  });
});
