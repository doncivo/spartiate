import { afterEach, describe, expect, it } from 'vitest';
import { buildExportArchive, EXPORT_SV, parseExportArchive, type ExportData } from '../../../domain/exportImport/archive';
import { planImport } from '../../../domain/exportImport/plan';
import { sha256Hex } from '../../../domain/exportImport/sha256';
import { buildZip, readZip } from '../../../domain/exportImport/zip';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * MAX-0340 (D-1435, D-1250) : export et import de `workout.max_effort` et `workout.max_effort_exercises` (migration 0031). Archive du schéma 30 (sans
 * ces clés) : lues nulles, valeur locale gardée par « Fusionner » ; texte hors bornes : archive refusée à la lecture. Données synthétiques.
 */
const A = '60000000-0000-4000-8000-0000000340a1' as DeviceId;
const B = '60000000-0000-4000-8000-0000000340b1' as DeviceId;
const AT = '2026-12-27T10:00:00.000Z';
const END = '2026-12-27T11:00:00.000Z';
const W = '6b5a4c3d-0000-4000-8000-000000000340';
const LIST = '["squat-barbell","bench-press-barbell"]';
const opened: TestDb[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (device: DeviceId): Promise<TestDb> => {
  const db = await openBaseDb(device, AT);
  opened.push(db);
  return db;
};
const seed = (db: TestDb) =>
  db.driver.execute("INSERT INTO workout (id, name, started_at, ended_at, source, notes, created_at, updated_at, device_id, hlc, max_effort, max_effort_exercises) VALUES (?, 'Séance', ?, ?, 'empty', '', ?, ?, ?, ?, 1, ?)", [W, AT, END, AT, AT, A, `000000000000001-0000-${A}`, LIST]);
const importInto = (db: TestDb, data: ExportData, mode: 'merge' | 'replace') =>
  db.data.transaction(async (r) => {
    const repo = await r.exportImport();
    await repo.applyImport(planImport(await repo.readExportData(), data, mode), 2026);
  });
/** Archive de `db` au schéma `sv`, lignes de séance réécrites par `edit`. */
async function archive(db: TestDb, sv: number, edit: (row: Record<string, unknown>) => Record<string, unknown> = (r) => r): Promise<ExportData> {
  const built = await buildExportArchive(await (await db.data.repos.exportImport()).readExportData(), { date: AT, sv });
  const json = JSON.parse(new TextDecoder().decode(readZip(built.bytes).find((e) => e.name === 'data.json')?.data)) as { training: Record<string, Record<string, unknown>[]> };
  json.training['workout'] = (json.training['workout'] ?? []).map(edit);
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const zip = buildZip([
    { name: 'data.json', data: bytes },
    { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ app: 'spartiate', sv, date: AT, sha256: sha256Hex(bytes) })) },
  ]);
  return (await parseExportArchive(zip, { currentSv: EXPORT_SV, currentYear: 2026 })).data;
}
const without = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith('max_effort')));
const stored = (db: TestDb) => db.driver.select('SELECT max_effort, max_effort_exercises FROM workout');

describe('MAX-0340 (D-1435) : export et import des exercices prévus', () => {
  it('aller-retour : la séance marquée et sa liste reviennent telles quelles', async () => {
    const a = await open(A);
    await seed(a);
    const b = await open(B);
    await importInto(b, await archive(a, EXPORT_SV), 'replace');
    expect(await stored(b)).toEqual([{ max_effort: 1, max_effort_exercises: LIST }]);
  });

  it('plus aucun mouvement testé (« [] ») : revient telle quelle, lue comme une liste vide, pas comme illisible', async () => {
    const a = await open(A);
    await seed(a);
    await a.driver.execute("UPDATE workout SET max_effort_exercises = '[]'");
    const b = await open(B);
    await importInto(b, await archive(a, EXPORT_SV), 'replace');
    expect(await stored(b)).toEqual([{ max_effort: 1, max_effort_exercises: '[]' }]);
    expect((await (await b.data.repos.workouts()).getClosed(W))?.maxEffortExercises).toEqual([]);
  });

  it('archive du schéma 30 (sans ces clés) : nulles sur une base vide, liste locale gardée par « Fusionner »', async () => {
    const a = await open(A);
    await seed(a);
    const data = await archive(a, 30, without);
    const b = await open(B);
    await importInto(b, data, 'replace');
    expect(await stored(b)).toEqual([{ max_effort: null, max_effort_exercises: null }]);
    await importInto(a, data, 'merge');
    expect(await stored(a)).toEqual([{ max_effort: 1, max_effort_exercises: LIST }]);
  });

  it('liste illisible dans l’archive : gardée telle quelle (lue comme inconnue) ; vide ou trop longue : refusée à la lecture, jamais par un échec SQL', async () => {
    const a = await open(A);
    await seed(a);
    const b = await open(B);
    await importInto(b, await archive(a, EXPORT_SV, (r) => ({ ...r, max_effort_exercises: '["squat' })), 'replace');
    expect(await stored(b)).toEqual([{ max_effort: 1, max_effort_exercises: '["squat' }]);
    expect((await (await b.data.repos.workouts()).getClosed(W))?.maxEffortExercises).toBeUndefined();
    for (const bad of ['', 'x'.repeat(4097)]) await expect(archive(a, EXPORT_SV, (r) => ({ ...r, max_effort_exercises: bad }))).rejects.toMatchObject({ code: 'invalid-data' });
  });
});
