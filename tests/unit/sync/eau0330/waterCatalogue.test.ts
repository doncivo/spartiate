import { describe, expect, it } from 'vitest';
import { CAPTURE_TABLES_V28 } from '../../../../src/db/migrations/0028_water_intake';
import { SYNC_TABLE_ORDER } from '../../../../src/domain/sync/format';
import { publishedColumns, SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import { carryKindText } from '../../../../src/features/sync/carryReportText';
import { failureKinds } from '../../../../src/features/sync/failureKinds';
import { syncFieldFr } from '../../../../src/i18n/fr.syncField';

/**
 * EAU-0330 (D-26, BL-208, D-1026) : catalogue de synchro de `water_intake`, verres d'eau écrits par les DEUX appareils, identifiant UUID (deux verres
 * bus au même instant sur deux appareils restent deux lignes). Périmètre : (a) ordre et forme ; (b) copie figée de la 0028 = catalogue vivant ;
 * (c) journal des conflits ; (d) libellés de synchro.
 */
const table = () => {
  const t = SYNC_CATALOGUE.table('water_intake');
  if (!t) throw new Error('water_intake absente du catalogue');
  return t;
};

describe('catalogue de production : water_intake (EAU-0330)', () => {
  it('après injury (rangs des 31 tables existantes inchangés), suivie d’exercise_video_link (VIDEO-0340), UUID, aucun parent ni colonne locale ni règle de publication', () => {
    expect(SYNC_TABLE_ORDER.indexOf('injury')).toBe(30);
    expect(SYNC_TABLE_ORDER[31]).toBe('water_intake');
    expect(SYNC_TABLE_ORDER[32]).toBe('exercise_video_link'); // VIDEO-0340 : la suit, en fin.
    expect(SYNC_TABLE_ORDER).toHaveLength(33);
    expect(SYNC_CATALOGUE.tables.map((t) => t.name)).toEqual([...SYNC_TABLE_ORDER]);
    expect(table().idKind).toBe('uuid');
    expect(table().parents).toEqual([]);
    expect(table().local).toEqual([]);
    expect(table().publishWhen).toBeUndefined();
    expect(table().purgeable).toBe(true);
    expect(SYNC_CATALOGUE.isValidRowId(table(), '20000000-0000-4000-8000-000000000001')).toBe(true);
    expect(SYNC_CATALOGUE.isValidRowId(table(), 'water|2026-12-15')).toBe(false);
  });

  it('copie figée de la migration 0028 = catalogue vivant (colonnes et ordre)', () => {
    const frozen = CAPTURE_TABLES_V28.find(([name]) => name === 'water_intake');
    expect([...publishedColumns(table())]).toEqual([...(frozen?.[1] ?? [])]);
  });

  it('types et bornes : date locale, heure, millilitres entiers de 1 à 5 000', () => {
    const col = (name: string) => {
      const found = SYNC_CATALOGUE.column('water_intake', name);
      if (!found) throw new Error(name);
      return found;
    };
    expect(col('date').type).toBe('date');
    expect(col('time').type).toBe('time');
    expect(col('ml').type).toBe('int');
    expect(SYNC_CATALOGUE.isValidValue(col('ml'), 250)).toBe(true);
    expect(SYNC_CATALOGUE.isValidValue(col('ml'), 250.5)).toBe(false);
    expect(SYNC_CATALOGUE.isValidValue(col('date'), '2026-12-15')).toBe(true);
    expect(SYNC_CATALOGUE.isValidValue(col('date'), '15/12/2026')).toBe(false);
  });

  it('journal des conflits : seule l’annulation (annulé d’un côté, rétabli de l’autre) y est visible', () => {
    expect(table().columns.filter((c) => c.conflictVisible).map((c) => c.name)).toEqual(['deleted_at']);
  });

  it('libellés de synchro : report d’époque, version, champs', () => {
    expect(carryKindText('water_intake')).toBe('Verre d’eau');
    expect(failureKinds(['water_intake'])).toBe('verres d’eau');
    expect(syncFieldFr.water_intake).toEqual({ deleted_at: 'annulation' });
  });
});
