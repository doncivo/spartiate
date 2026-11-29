import { describe, expect, it } from 'vitest';
import { OLDER_INVENTORY_WRITES_META, OLDER_INVENTORY_WRITE_SV, parseOlderInventoryWrites } from '../../../../src/domain/sync/merge';
import type { Hlc } from '../../../../src/domain/types';
import { soleOlderOps, splitBySv, type PendingOp } from '../../../../src/sync/publisher';

/** SYNC-0312 (D-999) : règles pures de la marque et du découpage des appels par `sv`. Données synthétiques. */
const H = (n: number): Hlc => `00179500000000${String(n)}-0000-3f2b8c1e-5a7d-4e9b-9c2a-1b2c3d4e5f60` as Hlc;
const op = (n: number, sv?: number): PendingOp => ({ op: { t: 'equipment_profile', id: `r${String(n)}`, at: '2026-11-29T08:00:00.000Z' as PendingOp['op']['at'], f: new Map() }, hlc: H(n), rank: 0, ...(sv !== undefined ? { sv } : {}) });

describe('SYNC-0312 : marque `sync_meta.olderInventoryWrites`', () => {
  it('clé et schéma figés (texte stocké sur les appareils)', () => {
    expect(OLDER_INVENTORY_WRITES_META).toBe('olderInventoryWrites');
    expect(OLDER_INVENTORY_WRITE_SV).toBe(24);
  });

  it('lecture : valide, hlc mal formés écartés ; absente ou mal formée : null (repli D-816)', () => {
    expect(parseOlderInventoryWrites(JSON.stringify({ sv: 24, rows: { a: H(1), b: 'x' } }))).toEqual({ sv: 24, rows: { a: H(1) } });
    expect(parseOlderInventoryWrites(null)).toBeNull();
    expect(parseOlderInventoryWrites('{')).toBeNull();
    expect(parseOlderInventoryWrites('null')).toBeNull();
    expect(parseOlderInventoryWrites(JSON.stringify({ sv: 25, rows: {} }))).toBeNull();
    expect(parseOlderInventoryWrites(JSON.stringify({ sv: 0, rows: {} }))).toBeNull();
    expect(parseOlderInventoryWrites(JSON.stringify({ sv: 24, rows: [] }))).toBeNull();
  });
});

describe('SYNC-0312 : un appel d’ajout par suite de même `sv`, ordre des hlc gardé', () => {
  it('24 puis courant puis 24 : trois suites, aucune opération déplacée', () => {
    const runs = splitBySv([op(1, 24), op(2), op(3), op(4, 24)], 27);
    expect(runs.map((r) => [r.sv, r.ops.map((p) => p.op.id)])).toEqual([
      [24, ['r1']],
      [27, ['r2', 'r3']],
      [24, ['r4']],
    ]);
  });

  it('sans marque : une seule suite au schéma courant', () => {
    expect(splitBySv([op(1), op(2)], 27).map((r) => r.sv)).toEqual([27]);
    expect(splitBySv([], 27)).toEqual([]);
  });
});

describe('SYNC-0312 : opération au `sv` de l’écriture qui partage son hlc', () => {
  it('repart au schéma courant (un groupe de même hlc ne se partage jamais entre deux appels) ; seule : gardée', () => {
    const shared = { ...op(5), op: { ...op(5).op, id: 'autre' } };
    expect(soleOlderOps([op(4), op(5, 24), shared]).map((p) => p.sv)).toEqual([undefined, undefined, undefined]);
    expect(soleOlderOps([op(4), op(5, 24), op(6)]).map((p) => p.sv)).toEqual([undefined, 24, undefined]);
  });
});
