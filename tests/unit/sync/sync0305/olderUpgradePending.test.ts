import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import type { EquipmentProfileInput } from '../../../../src/domain/training';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { SyncColumn, SyncTable } from '../../../../src/domain/sync/syncTables';
import { migrate } from '../../../../src/db/migrator';
import { migrations } from '../../../../src/db/migrations';
import { SCHEMA_REPUBLISHED_KEY } from '../../../../src/db/repositories/sql/syncUnknown';
import { SCHEMA_REPUBLISHED_META } from '../../../../src/sync/olderWriter';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { HOME_PROFILE } from '../../../fixtures/training';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * SYNC-0305 (BL-189, trou 1 ; D-816, ADR 0011 avenant 40 point 5) : une modification d'inventaire faite sur l'appareil au schéma 24, encore en file
 * quand il se met à jour, partait au `sv` 25 et s'appliquait par hlc chez l'appareil à jour sans rien inscrire : liste longue perdue en silence.
 * Désormais l'appareil mis à jour efface la base de ses écritures d'inventaire en file à chaque démarrage tant que sa republication du 25 n'est pas
 * faite : l'appareil à jour inscrit l'écart (liste longue gardée dans `conflict_log`, restaurable) au lieu de l'écraser en silence ; une réécriture
 * au 25 tant que le champ attend en file garde la base nulle (B1) ; un arrêt entre la migration et le crochet ne l'empêche pas (B2). Tests courts
 * (cycles comptés au plus juste). Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbc305';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaac305';
const P = '5c1d0e2f-0000-4000-8000-00000000c305';
const catalogue = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../../content/exercises/equipment.json'), 'utf8')) as { equipment: { id: string }[] }).equipment.map((e) => e.id);
const LONG = catalogue.slice(0, 70);
const VEST = ['weighted-vest'];
const profile = (available: readonly string[]): EquipmentProfileInput => ({ id: P, name: 'Salle', kind: 'salle', inventory: { ...HOME_PROFILE.inventory, available }, increments: {} });

let devices: SimDevice[] = [];
afterEach(async () => {
  setSnapshotTestHooks({});
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
/** Un cycle de `from`, recopie des dossiers, un cycle de `to`. */
async function send(from: SimDevice, to: SimDevice): Promise<void> {
  from.clock.advance(1_000);
  await from.cycle();
  syncFolders(devices);
  to.clock.advance(1_000);
  await to.cycle();
}
const repo = (d: SimDevice) => d.data.repos.equipmentProfiles();
const writeInventory = async (d: SimDevice, available: readonly string[]) => (await repo(d)).update(P, { inventory: { ...HOME_PROFILE.inventory, available: [...available] } });
const available = async (d: SimDevice): Promise<string[]> => {
  const rows = await d.driver.select<{ inventory: string }>('SELECT inventory FROM equipment_profile WHERE id = ?', [P]);
  return rows[0] ? (JSON.parse(rows[0].inventory) as { available: string[] }).available : [];
};
const logged = (d: SimDevice) =>
  d.driver.select<{ id: number; field: string; kept_value: string; discarded_value: string }>("SELECT id, field, kept_value, discarded_value FROM conflict_log WHERE table_name = 'equipment_profile'");
const decoded = (text: string | undefined): string[] => (JSON.parse(JSON.parse(text ?? '"{}"') as string) as { available?: string[] }).available ?? [];
const unbasedEvents = (d: SimDevice) => d.logger.entries.filter((e) => e.event === 'older-inventory-unbased');

/** Profil de 70 enregistré sur A (à jour) ; B (schéma 24) associé, l'a reçu. */
async function twoDevices(): Promise<{ a: SimDevice; b: SimDevice }> {
  const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
  devices = [a];
  await setupFirst(a);
  await (await repo(a)).create(profile(LONG));
  await a.cycle();
  const b = await createSimDevice(B_ID, { name: 'iPhone', schema: 'v24', clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await pair(a, b);
  await b.cycle();
  expect(await available(b)).toEqual(LONG);
  return { a, b };
}

/** Écriture du 24 jamais publiée, puis mise à jour de B. */
async function olderWriteThenUpgrade(): Promise<{ a: SimDevice; b: SimDevice }> {
  const { a, b } = await twoDevices();
  await writeInventory(b, VEST);
  b.clock.advance(60_000);
  await b.upgradeSchema('i0');
  return { a, b };
}

describe('SYNC-0305 : appareil ancien mis à jour avec une écriture d’inventaire encore en file', () => {
  it('clé de la republication faite : même texte des deux côtés (crochet de démarrage et cycle)', () => {
    expect(SCHEMA_REPUBLISHED_KEY).toBe(SCHEMA_REPUBLISHED_META);
  });

  // SYNC-0312 (D-999) : test qui figeait la limite D-819 (liste longue remplacée puis restaurable) réécrit : publiée au `sv` 24, elle est gardée.
  it('écriture du 24 publiée après la mise à jour : liste longue GARDÉE chez l’appareil à jour, écart inscrit ; journal « nombre seulement »', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    expect(unbasedEvents(b)).toEqual([{ event: 'older-inventory-unbased', detail: { rows: 1, at: 'startup' } }]);
    expect(JSON.stringify(b.logger.entries)).not.toContain(P);
    await send(b, a);
    expect(await available(a)).toEqual(LONG);
    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    expect(decoded(onA[0]?.kept_value)).toEqual(LONG);
    expect(decoded(onA[0]?.discarded_value)).toEqual(VEST);
  });

  // SYNC-0312 (D-999) : réécrit avec le précédent (la valeur écartée est désormais celle de l’appareil mis à jour).
  it('« Restaurer » sur l’appareil à jour : la liste écartée revient des deux côtés, sans écart de plus', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    await send(b, a);
    const onA = await logged(a);
    const t = SYNC_CATALOGUE.table('equipment_profile') as SyncTable;
    const column = SYNC_CATALOGUE.column('equipment_profile', 'inventory') as SyncColumn;
    await a.data.repos.syncConflicts.writeField(t, column, P, JSON.parse(onA[0]?.discarded_value ?? 'null') as string);
    await send(a, b);
    expect(await available(a)).toEqual(VEST);
    expect(await available(b)).toEqual(VEST);
    expect((await logged(a)).length).toBe(1);
    expect(await logged(b)).toEqual([]);
  });

  it('B1 : nouvelle écriture au 25 avant tout cycle, le champ encore en file : écart inscrit, liste gardée au journal', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    b.clock.advance(1_000);
    await writeInventory(b, [...VEST, LONG[0] as string]);
    await send(b, a);
    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    expect(decoded(onA[0]?.discarded_value)).toEqual(LONG);
  });

  it('B2 : arrêt après la migration 25, avant le crochet ; redémarrage puis réécriture au 25 : écart inscrit, liste gardée au journal', async () => {
    const { a, b } = await twoDevices();
    await writeInventory(b, VEST);
    b.clock.advance(60_000);
    // Migrations validées une à une, arrêt brutal avant `afterApply` : le crochet n'a pas joué.
    await migrate(b.driver, migrations, { clock: b.clock });
    // Redémarrage : plus aucune migration en attente ; le crochet de fin de `migrate()` repasse.
    await b.upgradeSchema('i0');
    b.clock.advance(1_000);
    await writeInventory(b, [...VEST, LONG[0] as string]);
    await send(b, a);
    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    expect(decoded(onA[0]?.discarded_value)).toEqual(LONG);
  });

  it('écriture faite après la mise à jour (avant tout cycle) : base gardée, appliquée sans écart', async () => {
    const { a, b } = await twoDevices();
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    expect(unbasedEvents(b)).toEqual([]);
    b.clock.advance(1_000);
    await writeInventory(b, LONG.slice(0, 69));
    await send(b, a);
    expect(await available(a)).toEqual(LONG.slice(0, 69));
    expect(await logged(a)).toEqual([]);
  });

  it('écriture du 24 déjà publiée avant la mise à jour : garde de SYNC-0304 inchangée, rien effacé à la mise à jour', async () => {
    const { a, b } = await twoDevices();
    await writeInventory(b, VEST);
    await send(b, a);
    expect(await available(a)).toEqual(LONG);
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    expect(unbasedEvents(b)).toEqual([]);
    await send(b, a);
    await send(a, b);
    expect(await available(a)).toEqual(LONG);
    expect(await available(b)).toEqual(LONG);
    expect((await logged(a)).length).toBe(1);
  });
});
