import type { WriteStamper } from '../../../domain/hlc';
import { isExclusionExerciseId, videoLinkId } from '../../../domain/sync/naturalIds';
import { normalizeVideoLink } from '../../../domain/training/videoLink';
import type { SqlExecutor, SqlRow } from '../../driver';
import { RepositoryError } from '../common';
import type { ExerciseVideoLinkRepository } from '../exerciseVideoLinkRepository';

interface VideoLinkRow extends SqlRow {
  readonly id: string;
  readonly exercise_id: string;
  readonly url: string;
  readonly deleted_at: string | null;
}

/**
 * Liens vidéo choisis publiés (VIDEO-0340, D-1195). Toute écriture prend son tampon HLC juste avant son `db.execute`. Validation par le domaine
 * (`normalizeVideoLink`, `isExclusionExerciseId`) avant toute écriture ; les CHECK de la migration 0029 restent le dernier recours.
 */
export function createExerciseVideoLinkRepository(db: SqlExecutor, stamper: WriteStamper): ExerciseVideoLinkRepository {
  const read = async (id: string): Promise<VideoLinkRow | undefined> => (await db.select<VideoLinkRow>('SELECT id, exercise_id, url, deleted_at FROM exercise_video_link WHERE id = ?', [id]))[0];

  return {
    async list() {
      const rows = await db.select<VideoLinkRow>('SELECT id, exercise_id, url, deleted_at FROM exercise_video_link WHERE deleted_at IS NULL ORDER BY exercise_id');
      const out = new Map<string, string>();
      for (const row of rows) {
        const url = normalizeVideoLink(row.url);
        if (url !== null && isExclusionExerciseId(row.exercise_id) && row.id === videoLinkId(row.exercise_id)) out.set(row.exercise_id, url);
      }
      return out;
    },

    async set(exerciseId, raw) {
      const url = normalizeVideoLink(raw);
      if (!isExclusionExerciseId(exerciseId) || url === null) throw new RepositoryError('invalid', 'exercise_video_link', exerciseId.slice(0, 32));
      const id = videoLinkId(exerciseId);
      const row = await read(id);
      if (!row) {
        const stamp = stamper.next();
        await db.execute('INSERT INTO exercise_video_link (id, exercise_id, url, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, exerciseId, url, stamp.at, stamp.at, stamp.deviceId, stamp.hlc]);
        return;
      }
      if (row.deleted_at === null && row.url === url) return;
      const stamp = stamper.next();
      await db.execute('UPDATE exercise_video_link SET url = ?, deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [url, stamp.at, stamp.deviceId, stamp.hlc, id]);
    },

    async clear(exerciseId) {
      if (!isExclusionExerciseId(exerciseId)) return;
      const row = await read(videoLinkId(exerciseId));
      if (!row || row.deleted_at !== null) return;
      const stamp = stamper.next();
      await db.execute('UPDATE exercise_video_link SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, row.id]);
    },
  };
}
