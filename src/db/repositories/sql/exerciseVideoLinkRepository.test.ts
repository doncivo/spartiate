import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * VIDEO-0340 (BL-222, D-1195, D-1198) : `ExerciseVideoLinkRepository` (table publiée `exercise_video_link`, migration 0029). Un lien par exercice (du
 * contenu ou personnel), identifiant naturel `video|<exercice>` ; changer = ligne vivante (insertion, mise à jour ou rétablissement), revenir au lien
 * proposé = suppression logique publiée. Adresse https validée par le domaine avant toute écriture. Chaque écriture lève le signal de synchro.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000fc' as DeviceId;
let db: TestDb;
afterEach(async () => db.close());
const repo = async () => db.data.repos.exerciseVideoLinks();
const outbox = () => db.driver.select<{ row_id: string; field: string }>("SELECT row_id, field FROM sync_outbox WHERE table_name = 'exercise_video_link' ORDER BY seq");

describe('ExerciseVideoLinkRepository', () => {
  it('set : une ligne video|<exercice> publiée en entier ; relue par list (exercice → lien) ; même lien : aucune écriture', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    const custom = '20000000-0000-4000-8000-000000000001';
    await (await repo()).set('bench-press-barbell', ' https://youtu.be/abc ');
    db.clock.advance(1_000);
    await (await repo()).set(custom, 'https://example.com/video');
    expect([...(await (await repo()).list())]).toEqual([
      [custom, 'https://example.com/video'],
      ['bench-press-barbell', 'https://youtu.be/abc'],
    ]);
    expect(await outbox()).toEqual([
      { row_id: 'video|bench-press-barbell', field: '*' },
      { row_id: `video|${custom}`, field: '*' },
    ]);
    await db.driver.execute('DELETE FROM sync_outbox');
    await (await repo()).set('bench-press-barbell', 'https://youtu.be/abc');
    expect(await outbox()).toEqual([]);
  });

  it('changer puis revenir au lien proposé (clear) puis rechoisir : url, deleted_at, puis rétablissement', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    await (await repo()).set('squat', 'https://youtu.be/a');
    await db.driver.execute('DELETE FROM sync_outbox');
    db.clock.advance(1_000);
    await (await repo()).set('squat', 'https://youtu.be/b');
    expect(await outbox()).toEqual([{ row_id: 'video|squat', field: 'url' }]);
    await db.driver.execute('DELETE FROM sync_outbox');
    db.clock.advance(1_000);
    await (await repo()).clear('squat');
    expect(await outbox()).toEqual([{ row_id: 'video|squat', field: 'deleted_at' }]);
    expect((await (await repo()).list()).has('squat')).toBe(false);
    await db.driver.execute('DELETE FROM sync_outbox');
    await (await repo()).clear('squat');
    await (await repo()).clear('jamais-choisi');
    expect(await outbox()).toEqual([]);
    db.clock.advance(1_000);
    await (await repo()).set('squat', 'https://youtu.be/c');
    expect((await outbox()).map((r) => r.field).sort()).toEqual(['+', 'deleted_at', 'url']);
    expect((await (await repo()).list()).get('squat')).toBe('https://youtu.be/c');
  });

  it('refus sans écriture : adresse non https, avec identifiant, trop longue ; exercice vide ou avec « | »', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    for (const url of ['http://youtu.be/a', 'javascript:alert(1)', 'https://u:p@example.com/v', `https://example.com/${'a'.repeat(2048)}`, '']) {
      await expect((await repo()).set('squat', url), url.slice(0, 40)).rejects.toThrow();
    }
    for (const id of ['', 'a|b', 'x'.repeat(119)]) await expect((await repo()).set(id, 'https://youtu.be/a'), id.slice(0, 20)).rejects.toThrow();
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM exercise_video_link')).toEqual([{ n: 0 }]);
    expect(await outbox()).toEqual([]);
  });

  it('ligne illisible en base (reçue d’un appareil plus récent) : ignorée à la lecture, jamais effacée', async () => {
    db = await openBaseDb(DEVICE, '2026-12-15T08:00:00.000Z');
    await db.driver.execute("INSERT OR IGNORE INTO sync_guard (id) VALUES (1)");
    await db.driver.execute("INSERT INTO exercise_video_link (id, exercise_id, url, created_at, updated_at, device_id, hlc) VALUES ('video|squat', 'squat', 'https://u:p@example.com/v', ?, ?, ?, ?)", ['2026-12-15T08:00:00.000Z', '2026-12-15T08:00:00.000Z', DEVICE, `${'1'.padStart(15, '0')}-0000-${DEVICE}`]);
    await db.driver.execute('DELETE FROM sync_guard');
    expect((await (await repo()).list()).size).toBe(0);
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM exercise_video_link')).toEqual([{ n: 1 }]);
  });
});
