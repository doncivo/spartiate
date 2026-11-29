import { afterEach, describe, expect, it } from 'vitest';
import { buildExportArchive, EXPORT_SV, parseExportArchive, type ExportData } from '../../../domain/exportImport/archive';
import { planImport } from '../../../domain/exportImport/plan';
import { sha256Hex } from '../../../domain/exportImport/sha256';
import { buildZip, readZip } from '../../../domain/exportImport/zip';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * RECUP-0311 (relecture, CP-7 B, D-951) : le rythme de l'objectif (`profile.goal_rate_kg`, schéma 26) voyage avec l'archive. Une archive du schéma 26
 * le rend tel quel ; une archive plus ancienne (sans la clé) ne l'efface JAMAIS (restauration et fusion gardent la valeur actuelle) ; une valeur hors
 * bornes est refusée à la lecture. Données synthétiques.
 */
const A = '60000000-0000-4000-8000-0000000311a1' as DeviceId;
const B = '60000000-0000-4000-8000-0000000311b1' as DeviceId;
const AT = '2026-11-29T10:00:00.000Z';
const opened: TestDb[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (device: DeviceId): Promise<TestDb> => {
  const db = await openBaseDb(device, AT);
  opened.push(db);
  return db;
};
const withProfile = async (db: TestDb, rate: number | null) => (await db.data.repos.profile()).save({ goal: 'loss', sex: 'male', ...(rate === null ? {} : { goalRateKg: rate }) }, 2026);
const rateOf = (db: TestDb) => db.driver.select('SELECT goal, goal_rate_kg FROM profile');
async function importInto(db: TestDb, incoming: ExportData, mode: 'merge' | 'replace'): Promise<void> {
  await db.data.transaction(async (repos) => {
    const repo = await repos.exportImport();
    await repo.applyImport(planImport(await repo.readExportData(), incoming, mode), 2026);
  });
}
/** Archive du schéma `sv` relue ; avant le 26, sans la clé `goal_rate_kg` ; `patch` modifie le profil exporté. */
async function archive(db: TestDb, sv: number, patch: Record<string, unknown> = {}): Promise<ExportData> {
  const data = await (await db.data.repos.exportImport()).readExportData();
  const built = await buildExportArchive(sv >= 26 ? data : { ...data, profile: data.profile === null ? null : (Object.fromEntries(Object.entries(data.profile).filter(([k]) => k !== 'goalRateKg')) as unknown as NonNullable<ExportData['profile']>) }, { date: AT, sv });
  const json = JSON.parse(new TextDecoder().decode(readZip(built.bytes).find((e) => e.name === 'data.json')?.data)) as { profile: Record<string, unknown> | null };
  if (json.profile !== null) json.profile = { ...(sv >= 26 ? json.profile : Object.fromEntries(Object.entries(json.profile).filter(([k]) => k !== 'goal_rate_kg'))), ...patch };
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const zip = buildZip([
    { name: 'data.json', data: bytes },
    { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ app: 'spartiate', sv, date: AT, sha256: sha256Hex(bytes) })) },
  ]);
  return (await parseExportArchive(zip, { currentSv: EXPORT_SV, currentYear: 2026 })).data;
}

describe('RECUP-0311 : export et import du rythme de l’objectif', () => {
  it('archive du schéma 26 : le rythme est exporté et rendu tel quel par une restauration', async () => {
    const a = await open(A);
    await withProfile(a, 0.4);
    expect((await (await a.data.repos.exportImport()).readExportData()).profile?.goalRateKg).toBe(0.4);
    const b = await open(B);
    await withProfile(b, 0.6);
    b.clock.advance(1_000);
    await importInto(b, await archive(a, EXPORT_SV), 'replace');
    expect(await rateOf(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.4 }]);
  });

  it('archive du schéma 25 (sans la clé), « Remplacer » : le rythme actuel n’est pas effacé, ni publié nul', async () => {
    const a = await open(A);
    await withProfile(a, 0.4);
    const old = await archive(a, 25);
    expect(old.profile?.goalRateKg).toBeUndefined();
    const b = await open(B);
    await withProfile(b, 0.6);
    await b.driver.execute('DELETE FROM sync_outbox');
    b.clock.advance(1_000);
    await importInto(b, old, 'replace');
    expect(await rateOf(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.6 }]);
    expect(await b.driver.select("SELECT field FROM sync_outbox WHERE table_name = 'profile' AND field = 'goal_rate_kg'")).toEqual([]);
  });

  it('archive du schéma 25, « Fusionner » : le rythme actuel est gardé', async () => {
    const a = await open(A);
    await withProfile(a, 0.4);
    const old = await archive(a, 25);
    const b = await open(B);
    await withProfile(b, 0.6);
    b.clock.advance(1_000);
    await importInto(b, old, 'merge');
    expect(await rateOf(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.6 }]);
  });

  it('archive du schéma 26 sans rythme (null) : rendu nul ; hors bornes : refusée à la lecture', async () => {
    const a = await open(A);
    await withProfile(a, null);
    const b = await open(B);
    await withProfile(b, 0.6);
    b.clock.advance(1_000);
    await importInto(b, await archive(a, EXPORT_SV), 'replace');
    expect(await rateOf(b)).toEqual([{ goal: 'loss', goal_rate_kg: null }]);
    for (const bad of [0, 1.5, 'x']) await expect(archive(a, EXPORT_SV, { goal_rate_kg: bad })).rejects.toMatchObject({ code: 'invalid-data' });
  });
});

describe('RECUP-0311 (relecture) : le rythme suit l’objectif à l’import', () => {
  const gainArchive = async (sv: number, rate: number | null | 'absent'): Promise<ExportData> => {
    const a = await open(A);
    await (await a.data.repos.profile()).save({ goal: 'gain', sex: 'male', ...(typeof rate === 'number' ? { goalRateKg: rate } : {}) }, 2026);
    return archive(a, sv);
  };
  const lossAt = async (rate: number) => {
    const b = await open(B);
    await withProfile(b, rate);
    b.clock.advance(1_000);
    return b;
  };

  it.each([['Remplacer', 'replace'], ['Fusionner', 'merge']] as const)('archive 25 en prise contre un profil en perte à 0,6 (%s) : le rythme de la perte est effacé', async (_l, mode) => {
    const old = await gainArchive(25, 'absent');
    const b = await lossAt(0.6);
    await importInto(b, old, mode);
    expect(await rateOf(b)).toEqual([{ goal: 'gain', goal_rate_kg: null }]);
  });

  it.each([['Remplacer', 'replace'], ['Fusionner', 'merge']] as const)('archive 26 en prise sans rythme contre un profil en perte à 0,6 (%s) : rythme nul', async (_l, mode) => {
    const b = await lossAt(0.6);
    await importInto(b, await gainArchive(EXPORT_SV, null), mode);
    expect(await rateOf(b)).toEqual([{ goal: 'gain', goal_rate_kg: null }]);
  });

  it.each([['Remplacer', 'replace'], ['Fusionner', 'merge']] as const)('archive 26 en prise avec son rythme (%s) : celui de l’archive avec son objectif', async (_l, mode) => {
    const b = await lossAt(0.6);
    await importInto(b, await gainArchive(EXPORT_SV, 0.2), mode);
    expect(await rateOf(b)).toEqual([{ goal: 'gain', goal_rate_kg: 0.2 }]);
  });

  it('même objectif, archive 25 : le rythme actuel est gardé (déjà testé) ; archive 25 en maintien : aucun rythme', async () => {
    const a = await open(A);
    await (await a.data.repos.profile()).save({ goal: 'maintain', sex: 'male' }, 2026);
    const old = await archive(a, 25);
    const b = await lossAt(0.6);
    await importInto(b, old, 'replace');
    expect(await rateOf(b)).toEqual([{ goal: 'maintain', goal_rate_kg: null }]);
  });
});
