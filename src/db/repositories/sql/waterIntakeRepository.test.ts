import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * EAU-0330 (BL-208, D-1026) : `WaterIntakeRepository` (table publiée `water_intake`, migration 0028). Un verre = une ligne UUID ; annuler = suppression
 * logique (publiée), rétablir = annulation de l'annulation ; la relecture ne rend que les lignes vivantes. Chaque écriture prend son tampon HLC juste
 * avant son `db.execute` et lève le signal de synchro.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000fd' as DeviceId;
const day = (s: string) => s as LocalDate;
let db: TestDb;
afterEach(async () => db.close());
const repo = async () => db.data.repos.waterIntakes();
const outbox = () => db.driver.select<{ row_id: string; field: string }>("SELECT row_id, field FROM sync_outbox WHERE table_name = 'water_intake' ORDER BY seq");

describe('WaterIntakeRepository', () => {
  it('add : une ligne UUID publiée en ligne entière, rendue avec son identifiant ; relue par plage de jours, triée', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    const a = await (await repo()).add({ date: day('2026-12-15'), time: '09:30', ml: 250 });
    db.clock.advance(1_000);
    const b = await (await repo()).add({ date: day('2026-12-14'), time: '21:00', ml: 330 });
    db.clock.advance(1_000);
    const c = await (await repo()).add({ date: day('2026-12-15'), time: '08:15', ml: 500 });
    expect(a).toMatchObject({ date: '2026-12-15', time: '09:30', ml: 250 });
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await (await repo()).listBetween(day('2026-12-14'), day('2026-12-15'))).toEqual([b, c, a]);
    expect(await (await repo()).listBetween(day('2026-12-15'), day('2026-12-15'))).toEqual([c, a]);
    expect(await (await repo()).listBetween(day('2026-12-01'), day('2026-12-13'))).toEqual([]);
    expect(await outbox()).toEqual([a, b, c].map((g) => ({ row_id: g.id, field: '*' })));
  });

  it('valeur invalide refusée sans écriture : millilitres hors 1 à 5 000, non entiers, heure ou date illisibles', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    for (const ml of [0, -1, 5001, 250.5, Number.NaN]) await expect((await repo()).add({ date: day('2026-12-15'), time: '09:30', ml }), String(ml)).rejects.toThrow();
    await expect((await repo()).add({ date: day('2026-12-15'), time: '24:00', ml: 250 })).rejects.toThrow();
    await expect((await repo()).add({ date: day('15/12/2026'), time: '09:30', ml: 250 })).rejects.toThrow();
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM water_intake')).toEqual([{ n: 0 }]);
    expect(await outbox()).toEqual([]);
  });

  it('remove : suppression logique (deleted_at publié), le verre disparaît de la lecture, la ligne reste ; deuxième annulation et identifiant inconnu : faux, sans écriture', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    const a = await (await repo()).add({ date: day('2026-12-15'), time: '09:30', ml: 250 });
    const b = await (await repo()).add({ date: day('2026-12-15'), time: '10:30', ml: 250 });
    await db.driver.execute('DELETE FROM sync_outbox');
    db.clock.advance(1_000);
    expect(await (await repo()).remove(a.id)).toBe(true);
    expect(await (await repo()).listBetween(day('2026-12-15'), day('2026-12-15'))).toEqual([b]);
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM water_intake')).toEqual([{ n: 2 }]);
    expect(await outbox()).toEqual([{ row_id: a.id, field: 'deleted_at' }]);
    expect(await (await repo()).remove(a.id)).toBe(false);
    expect(await (await repo()).remove('20000000-0000-4000-8000-0000000000ff')).toBe(false);
    expect(await outbox()).toEqual([{ row_id: a.id, field: 'deleted_at' }]);
  });

  it('restore : rétablit un verre annulé (deleted_at remis à nul), faux sur un verre vivant ou inconnu', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    const a = await (await repo()).add({ date: day('2026-12-15'), time: '09:30', ml: 250 });
    expect(await (await repo()).restore(a.id)).toBe(false);
    db.clock.advance(1_000);
    await (await repo()).remove(a.id);
    db.clock.advance(1_000);
    expect(await (await repo()).restore(a.id)).toBe(true);
    expect(await (await repo()).listBetween(day('2026-12-15'), day('2026-12-15'))).toEqual([a]);
    expect(await (await repo()).restore('20000000-0000-4000-8000-0000000000ff')).toBe(false);
  });
});
