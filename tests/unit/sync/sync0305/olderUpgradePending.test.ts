import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import type { EquipmentProfileInput } from '../../../../src/domain/training';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { SyncColumn, SyncTable } from '../../../../src/domain/sync/syncTables';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { HOME_PROFILE } from '../../../fixtures/training';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * SYNC-0305 (BL-189, trou 1 ; D-816, ADR 0011 avenant 40) : une modification d'inventaire faite sur l'appareil au schéma 24, encore en file quand il
 * se met à jour, partait au `sv` 25 et s'appliquait par hlc chez l'appareil à jour sans rien inscrire : liste longue perdue en silence. Désormais
 * l'appareil qui se met à jour efface la base de cette écriture (faite sans avoir vu la liste longue, lue vide par l'ancienne app) : l'appareil à
 * jour inscrit l'écart (liste longue gardée dans `conflict_log`, restaurable) au lieu de l'écraser en silence. Une écriture faite après la mise à
 * jour garde sa base (aucun écart de plus). Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbc305';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaac305';
const P = '5c1d0e2f-0000-4000-8000-00000000c305';
const catalogue = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../../content/exercises/equipment.json'), 'utf8')) as { equipment: { id: string }[] }).equipment.map((e) => e.id);
const LONG = catalogue.slice(0, 70);
const profile = (available: readonly string[]): EquipmentProfileInput => ({ id: P, name: 'Salle', kind: 'salle', inventory: { ...HOME_PROFILE.inventory, available }, increments: {} });

let devices: SimDevice[] = [];
afterEach(async () => {
  setSnapshotTestHooks({});
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
async function roundTrip(times = 2): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    for (const d of devices) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(devices);
  }
}
const repo = (d: SimDevice) => d.data.repos.equipmentProfiles();
const available = async (d: SimDevice): Promise<string[]> => {
  const rows = await d.driver.select<{ inventory: string }>('SELECT inventory FROM equipment_profile WHERE id = ?', [P]);
  return rows[0] ? (JSON.parse(rows[0].inventory) as { available: string[] }).available : [];
};
const logged = (d: SimDevice) =>
  d.driver.select<{ id: number; field: string; kept_value: string; discarded_value: string }>("SELECT id, field, kept_value, discarded_value FROM conflict_log WHERE table_name = 'equipment_profile'");
const decoded = (text: string | undefined): string[] => (JSON.parse(JSON.parse(text ?? '"{}"') as string) as { available?: string[] }).available ?? [];

/** Profil de 70 enregistré sur A (à jour) ; B (schéma 24) associé, l'a reçu. */
async function twoDevices(): Promise<{ a: SimDevice; b: SimDevice }> {
  const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
  devices = [a];
  await setupFirst(a);
  await (await repo(a)).create(profile(LONG));
  expect((await a.cycle()).phase).toBe('idle');
  const b = await createSimDevice(B_ID, { name: 'iPhone', schema: 'v24', clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await pair(a, b);
  await b.cycle();
  syncFolders(devices);
  await roundTrip();
  expect(await available(b)).toEqual(LONG);
  return { a, b };
}

describe('SYNC-0305 : appareil ancien mis à jour avec une écriture d’inventaire encore en file', () => {
  it('écriture du 24 publiée après la mise à jour : écart inscrit chez l’appareil à jour, liste longue gardée au journal et restaurable', async () => {
    const { a, b } = await twoDevices();
    // Éditeur de l'app antérieure : inventaire reconstruit depuis le vide lu (écriture au schéma 24), jamais publiée avant la mise à jour.
    await (await repo(b)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: ['weighted-vest'] } });
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    await roundTrip(3);

    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    // Rien n'est perdu : la liste longue est la valeur écartée, gardée au journal des conflits de l'appareil à jour.
    expect(decoded(onA[0]?.discarded_value)).toEqual(LONG);
    expect(decoded(onA[0]?.kept_value)).toEqual(['weighted-vest']);
    expect(b.logger.entries.filter((e) => e.event === 'older-inventory-unbased')).toEqual([{ event: 'older-inventory-unbased', detail: { rows: 1 } }]);
    expect(JSON.stringify(b.logger.entries)).not.toContain(P);

    // « Restaurer » depuis Plus → Appareils et synchro : la liste longue revient des deux côtés, sans aller-retour.
    const t = SYNC_CATALOGUE.table('equipment_profile') as SyncTable;
    const column = SYNC_CATALOGUE.column('equipment_profile', 'inventory') as SyncColumn;
    await a.data.repos.syncConflicts.writeField(t, column, P, JSON.parse(onA[0]?.discarded_value ?? 'null') as string);
    await roundTrip(3);
    expect(await available(a)).toEqual(LONG);
    expect(await available(b)).toEqual(LONG);
    expect((await logged(a)).length).toBe(1);
    expect(await logged(b)).toEqual([]);
  });

  it('B1 : écriture du 24 en file, mise à jour, nouvelle écriture au 25 avant tout cycle : écart inscrit chez l’appareil à jour, liste gardée au journal', async () => {
    const { a, b } = await twoDevices();
    await (await repo(b)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: ['weighted-vest'] } });
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    // Aucun cycle n'a encore atteint la republication (sortie anticipée) : l'app à jour réécrit l'inventaire, le champ attend toujours en file
    // et le déclencheur garde la base de la première écriture (celle du 24).
    b.clock.advance(1_000);
    await (await repo(b)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: ['weighted-vest', LONG[0] as string] } });
    await roundTrip(3);
    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    expect(decoded(onA[0]?.discarded_value)).toEqual(LONG);
    expect(decoded(onA[0]?.kept_value)).toEqual(['weighted-vest', LONG[0]]);
  });

  it('écriture faite après la mise à jour (avant tout cycle) : base gardée, appliquée sans écart', async () => {
    const { a, b } = await twoDevices();
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    b.clock.advance(1_000);
    await (await repo(b)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: LONG.slice(0, 69) } });
    await roundTrip(3);
    expect(await available(a)).toEqual(LONG.slice(0, 69));
    expect(await logged(a)).toEqual([]);
    expect(b.logger.entries.some((e) => e.event === 'older-inventory-unbased')).toBe(false);
  });

  it('écriture du 24 déjà publiée avant la mise à jour : garde de SYNC-0304 inchangée, rien effacé à la mise à jour', async () => {
    const { a, b } = await twoDevices();
    await (await repo(b)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: ['weighted-vest'] } });
    await roundTrip(3);
    expect(await available(a)).toEqual(LONG);
    expect(await available(b)).toEqual(LONG);
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await available(a)).toEqual(LONG);
    expect(await available(b)).toEqual(LONG);
    expect((await logged(a)).length).toBe(1);
    expect(b.logger.entries.some((e) => e.event === 'older-inventory-unbased')).toBe(false);
  });
});
