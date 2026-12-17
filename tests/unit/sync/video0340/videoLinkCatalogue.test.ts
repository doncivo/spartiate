import { describe, expect, it } from 'vitest';
import { CAPTURE_TABLES_V29 } from '../../../../src/db/migrations/0029_exercise_video_link';
import { SYNC_TABLE_ORDER } from '../../../../src/domain/sync/format';
import { publishedColumns, SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import { carryKindText } from '../../../../src/features/sync/carryReportText';
import { failureKinds } from '../../../../src/features/sync/failureKinds';
import { syncFieldFr } from '../../../../src/i18n/fr.syncField';

/**
 * VIDEO-0340 (D-26, BL-222, D-1195) : catalogue de synchro de `exercise_video_link`, liens vidéo choisis par Ali, écrits par les DEUX appareils,
 * identifiant naturel `video|<exercice>` (le même exercice changé des deux côtés donne UNE ligne). Périmètre : (a) ordre et forme ; (b) copie figée de la
 * 0029 = catalogue vivant ; (c) valeurs admises (https seulement) ; (d) journal des conflits ; (e) libellés de synchro.
 */
const table = () => {
  const t = SYNC_CATALOGUE.table('exercise_video_link');
  if (!t) throw new Error('exercise_video_link absente du catalogue');
  return t;
};

describe('catalogue de production : exercise_video_link (VIDEO-0340)', () => {
  it('après water_intake (rangs des 32 tables existantes inchangés), identifiant naturel, aucun parent ni colonne locale ni règle de publication', () => {
    expect(SYNC_TABLE_ORDER.indexOf('water_intake')).toBe(31);
    expect(SYNC_TABLE_ORDER[32]).toBe('exercise_video_link');
    expect(SYNC_TABLE_ORDER).toHaveLength(33);
    expect(SYNC_CATALOGUE.tables.map((t) => t.name)).toEqual([...SYNC_TABLE_ORDER]);
    expect(table().idKind).toBe('natural');
    expect(table().parents).toEqual([]);
    expect(table().local).toEqual([]);
    expect(table().publishWhen).toBeUndefined();
    expect(SYNC_CATALOGUE.isValidRowId(table(), 'video|bench-press-barbell')).toBe(true);
    expect(SYNC_CATALOGUE.isValidRowId(table(), 'video|20000000-0000-4000-8000-000000000001')).toBe(true);
    expect(SYNC_CATALOGUE.isValidRowId(table(), 'bench-press-barbell')).toBe(false);
    expect(SYNC_CATALOGUE.isValidRowId(table(), 'video|a|b')).toBe(false);
  });

  it('copie figée de la migration 0029 = catalogue vivant (colonnes et ordre)', () => {
    const frozen = CAPTURE_TABLES_V29.find(([name]) => name === 'exercise_video_link');
    expect([...publishedColumns(table())]).toEqual([...(frozen?.[1] ?? [])]);
  });

  it('url : texte de 2 048 caractères au plus', () => {
    const url = SYNC_CATALOGUE.column('exercise_video_link', 'url');
    if (!url) throw new Error('url');
    expect(url.type).toBe('text');
    expect(url.max).toBe(2048);
    expect(SYNC_CATALOGUE.isValidValue(url, 'https://youtu.be/abc')).toBe(true);
    expect(SYNC_CATALOGUE.isValidValue(url, `https://example.com/${'a'.repeat(2048)}`)).toBe(false);
  });

  it('journal des conflits : lien changé des deux côtés, ou changé d’un côté et rendu au lien proposé de l’autre', () => {
    expect(table().columns.filter((c) => c.conflictVisible).map((c) => c.name)).toEqual(['url', 'deleted_at']);
  });

  it('libellés de synchro : report d’époque, version, champs', () => {
    expect(carryKindText('exercise_video_link')).toBe('Lien vidéo');
    expect(failureKinds(['exercise_video_link'])).toBe('liens vidéo');
    expect(syncFieldFr.exercise_video_link).toEqual({ url: 'lien', deleted_at: 'retour au lien proposé' });
  });
});
