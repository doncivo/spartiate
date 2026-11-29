import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import type { EquipmentProfileInput } from '../../../../src/domain/training';
import { journalRecordToText, parseJournalRecord } from '../../../../src/domain/sync/parse';
import { OLDER_INVENTORY_WRITES_META } from '../../../../src/domain/sync/merge';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { DeviceAck, SyncField } from '../../../../src/domain/sync/format';
import type { Hlc, IsoDateTime } from '../../../../src/domain/types';
import { migrate } from '../../../../src/db/migrator';
import { migrations } from '../../../../src/db/migrations';
import { META, readJson, writeJson } from '../../../../src/sync/meta';
import { buildRecords } from '../../../../src/sync/publisher';
import type { AppendJournalRequest } from '../../../../src/platform/sync/types';
import { SyncPlatformError } from '../../../../src/platform/sync/types';
import { HOME_PROFILE } from '../../../fixtures/training';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * SYNC-0312 (BL-189 trou 1 ; ADR 0011 avenant 41 et arbitrage, D-999, D-1000) : une écriture d'inventaire faite au schéma 24 et encore en file à
 * la mise à jour est publiée au `sv` 24 (schéma de l'écriture) : l'appareil à jour garde la liste longue (garde de D-805), écart inscrit, au lieu
 * de la remplacer de façon restaurable (D-816). Marque posée une fois au crochet de démarrage (`sync_meta`), retirée après publication.
 * Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbc312';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaac312';
const P = '5c1d0e2f-0000-4000-8000-00000000c312';
const CURRENT_SV = (migrations.at(-1) as { version: number }).version;
const catalogue = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../../content/exercises/equipment.json'), 'utf8')) as { equipment: { id: string }[] }).equipment.map((e) => e.id);
const LONG = catalogue.slice(0, 70);
const VEST = ['weighted-vest'];
const SHORT = catalogue.slice(0, 10);
const profile = (available: readonly string[]): EquipmentProfileInput => ({ id: P, name: 'Salle', kind: 'salle', inventory: { ...HOME_PROFILE.inventory, available }, increments: {} });

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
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
const logged = (d: SimDevice) => d.driver.select<{ field: string; kept_value: string; discarded_value: string }>("SELECT field, kept_value, discarded_value FROM conflict_log WHERE table_name = 'equipment_profile'");
const decoded = (text: string | undefined): string[] => (JSON.parse(JSON.parse(text ?? '"{}"') as string) as { available?: string[] }).available ?? [];
const inventoryClock = async (d: SimDevice): Promise<{ hlc: string; base_hlc: string | null } | undefined> =>
  (await d.driver.select<{ hlc: string; base_hlc: string | null }>("SELECT hlc, base_hlc FROM sync_field_clock WHERE table_name = 'equipment_profile' AND row_id = ? AND field = 'inventory'", [P]))[0];
const marker = async (d: SimDevice): Promise<unknown> => {
  const rows = await d.driver.select<{ value: string }>('SELECT value FROM sync_meta WHERE key = ?', [OLDER_INVENTORY_WRITES_META]);
  return rows[0] ? (JSON.parse(rows[0].value) as unknown) : null;
};

async function twoDevices(initial: readonly string[] = LONG): Promise<{ a: SimDevice; b: SimDevice }> {
  const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
  devices = [a];
  await setupFirst(a);
  await (await repo(a)).create(profile(initial));
  await a.cycle();
  const b = await createSimDevice(B_ID, { name: 'iPhone', schema: 'v24', clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await pair(a, b);
  await b.cycle();
  expect(await available(b)).toEqual(initial);
  return { a, b };
}

/** Écriture du 24 jamais publiée, puis mise à jour de B ; hlc de l'écriture rendu. */
async function olderWriteThenUpgrade(): Promise<{ a: SimDevice; b: SimDevice; written: string }> {
  const { a, b } = await twoDevices();
  await writeInventory(b, VEST);
  const written = (await inventoryClock(b))?.hlc as string;
  b.clock.advance(60_000);
  await b.upgradeSchema('i0');
  return { a, b, written };
}

/** Enregistre chaque appel d'ajout de `d` (sv et opérations) ; `fail(n)` : comportement du n-ième appel (1 = premier). */
function recordAppends(d: SimDevice, fail: (call: number, request: AppendJournalRequest, real: (r: AppendJournalRequest) => ReturnType<SimDevice['platform']['appendJournal']>) => ReturnType<SimDevice['platform']['appendJournal']> | null = () => null) {
  const calls: { sv: number; ops: { t: string; fields: string[] }[][] }[] = [];
  const real = d.platform.appendJournal.bind(d.platform);
  let n = 0;
  d.platform.appendJournal = async (request) => {
    n += 1;
    const custom = fail(n, request, real);
    if (custom !== null) return custom;
    const result = await real(request);
    calls.push({ sv: request.sv, ops: request.records.map((text) => (parseJournalRecord(text)?.ops ?? []).map((op) => ({ t: op.t, fields: [...op.f.keys()] }))) });
    return result;
  };
  return calls;
}

describe('SYNC-0312 : écriture d’inventaire du 24 publiée au `sv` 24 après la mise à jour', () => {
  it('deux bases : l’appareil à jour GARDE la liste longue, écart inscrit (gardée : 70, écartée : la liste de B) ; B converge sans écart', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    await send(b, a);
    expect(await available(a)).toEqual(LONG);
    const onA = await logged(a);
    expect(onA.map((r) => r.field)).toEqual(['inventory']);
    expect(decoded(onA[0]?.kept_value)).toEqual(LONG);
    expect(decoded(onA[0]?.discarded_value)).toEqual(VEST);
    expect(a.logger.entries.filter((e) => e.event === 'apply-older-kept')).toHaveLength(1);
    await send(a, b);
    expect(await available(b)).toEqual(LONG);
    expect(await logged(a)).toHaveLength(1);
    expect(await logged(b)).toEqual([]);
  });

  it('publication : un appel au `sv` 24 portant l’inventaire seul, avant les appels au `sv` courant (ligne entière de la republication comprise)', async () => {
    const { b } = await olderWriteThenUpgrade();
    const calls = recordAppends(b);
    b.clock.advance(1_000);
    await b.cycle();
    expect(calls[0]?.sv).toBe(24);
    expect(calls[0]?.ops).toEqual([[{ t: 'equipment_profile', fields: ['inventory'] }]]);
    expect(calls.slice(1).every((c) => c.sv === CURRENT_SV)).toBe(true);
    const whole = calls.slice(1).flatMap((c) => c.ops.flat()).find((op) => op.t === 'equipment_profile');
    expect(whole?.fields).toContain('vest_kg');
    expect(whole?.fields).toContain('inventory');
  });

  it('réécriture au 25 avant tout cycle : publiée au `sv` courant (règle ordinaire avec écart, B1 inchangé)', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    b.clock.advance(1_000);
    await writeInventory(b, [...VEST, LONG[0] as string]);
    const calls = recordAppends(b);
    await send(b, a);
    expect(calls.every((c) => c.sv === CURRENT_SV)).toBe(true);
    expect(await available(a)).toEqual([...VEST, LONG[0] as string]);
    expect(decoded((await logged(a))[0]?.discarded_value)).toEqual(LONG);
  });

  it('reprise : arrêt avant le second appel d’ajout, cycle suivant : aucun doublon du `sv` 24, liste gardée, un seul écart', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    const calls = recordAppends(b, (call) => (call === 2 ? Promise.reject(new SyncPlatformError('io')) : null));
    b.clock.advance(1_000);
    await b.cycle();
    expect(calls.map((c) => c.sv)).toEqual([24]);
    await send(b, a);
    expect(calls.filter((c) => c.sv === 24)).toHaveLength(1);
    expect(calls.slice(1).every((c) => c.sv === CURRENT_SV)).toBe(true);
    expect(await available(a)).toEqual(LONG);
    expect(await logged(a)).toHaveLength(1);
  });

  it('reprise : ajout du second appel réussi puis arrêt avant le retrait de la file : intention résolue, aucun doublon', async () => {
    const { a, b } = await olderWriteThenUpgrade();
    const calls = recordAppends(b, (call, request, real) =>
      call === 2
        ? real(request).then(() => {
            calls.push({ sv: request.sv, ops: [] });
            throw new SyncPlatformError('io');
          })
        : null,
    );
    b.clock.advance(1_000);
    await b.cycle();
    await send(b, a);
    expect(calls.filter((c) => c.sv === 24)).toHaveLength(1);
    expect(await available(a)).toEqual(LONG);
    expect(await logged(a)).toHaveLength(1);
  });
});

describe('SYNC-0312 : marque des écritures du 24 (`sync_meta`, sans migration)', () => {
  it('posée au crochet : la ligne et le hlc de l’écriture en file ; idempotente au redémarrage', async () => {
    const { b, written } = await olderWriteThenUpgrade();
    expect(await marker(b)).toEqual({ sv: 24, rows: { [P]: written } });
    await b.upgradeSchema('i0');
    expect(await marker(b)).toEqual({ sv: 24, rows: { [P]: written } });
  });

  it('posée une seule fois : une réécriture au 25 puis un redémarrage ne la change pas (le nouveau hlc n’est jamais marqué)', async () => {
    const { b, written } = await olderWriteThenUpgrade();
    b.clock.advance(1_000);
    await writeInventory(b, [...VEST, LONG[0] as string]);
    await b.upgradeSchema('i0');
    expect(await marker(b)).toEqual({ sv: 24, rows: { [P]: written } });
  });

  it('écriture déjà débasée (version précédente, base nulle) : non marquée', async () => {
    const { b } = await twoDevices();
    await writeInventory(b, VEST);
    await b.driver.execute("UPDATE sync_field_clock SET base_hlc = NULL WHERE table_name = 'equipment_profile' AND field = 'inventory'");
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    expect(await marker(b)).toEqual({ sv: 24, rows: {} });
  });

  it('effacée après la publication (et la republication du 25 faite)', async () => {
    const { b } = await olderWriteThenUpgrade();
    // Relecture de code : sans cette ligne, le test passait d'office (marque jamais posée).
    expect(await marker(b)).not.toBeNull();
    b.clock.advance(1_000);
    await b.cycle();
    expect(await marker(b)).toBeNull();
  });

  // Relecture de code (AGENTS.md, aucune défaillance silencieuse) : une marque illisible est signalée (événement sans contenu) et effacée ; rien
  // n'est perdu : repli D-816 (base effacée, écart inscrit chez l'appareil à jour, restaurable).
  for (const [label, text] of [
    ['texte illisible', '{'],
    ['hlc mal formé', JSON.stringify({ sv: 24, rows: { [P]: 'pas-un-hlc' } })],
  ] as const) {
    it(`marque mal formée (${label}) : événement older-inventory-mark-invalid sans contenu, clé effacée, repli D-816 (écart inscrit)`, async () => {
      const { a, b } = await olderWriteThenUpgrade();
      await b.driver.execute('UPDATE sync_meta SET value = ? WHERE key = ?', [text, OLDER_INVENTORY_WRITES_META]);
      await send(b, a);
      expect(b.logger.entries.filter((e) => e.event === 'older-inventory-mark-invalid')).toEqual([{ event: 'older-inventory-mark-invalid', detail: {} }]);
      expect(await marker(b)).toBeNull();
      expect(await available(a)).toEqual(VEST);
      expect(decoded((await logged(a))[0]?.discarded_value)).toEqual(LONG);
    });
  }
});

describe('SYNC-0312 : lecture d’un segment dont le `sv` baisse', () => {
  it('un enregistrement au `sv` 24 après un au `sv` courant, même segment : lu, garde jouée, curseur au bout', async () => {
    const { a, b } = await twoDevices();
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    await send(b, a);
    await (await repo(b)).update(P, { name: 'Salle 2' });
    b.clock.advance(1_000);
    await b.cycle();
    const head = (await readJson<DeviceAck>(b.data.repos, META.head)) as DeviceAck;
    const hlc = b.hlc.now() as Hlc;
    const field: SyncField = [JSON.stringify({ ...HOME_PROFILE.inventory, available: VEST }), hlc, null];
    const text = journalRecordToText({ k: 'ops', sv: 24, ops: [{ t: 'equipment_profile', id: P, at: new Date(b.clock.nowMs()).toISOString() as IsoDateTime, f: new Map([['inventory', field]]) }] });
    const appended = await b.platform.appendJournal({ epoch: head.epoch, segment: head.segment, expectRecords: head.record, sv: 24, maxHlc: hlc, records: [text] });
    // Tête locale avancée comme après un ajout du publieur ; le cycle suivant de B publie son état (lecture jamais au-delà de la tête publiée).
    await writeJson(b.data.repos, META.head, { ...head, segment: appended.head.segment, record: appended.head.record, hlc });
    expect(appended.head.segment).toBe(head.segment);
    b.clock.advance(1_000);
    await b.cycle();
    syncFolders(devices);
    a.clock.advance(1_000);
    const status = await a.cycle();
    expect(status.phase).toBe('idle');
    expect(await available(a)).toEqual(LONG);
    expect((await a.driver.select<{ name: string }>('SELECT name FROM equipment_profile WHERE id = ?', [P]))[0]?.name).toBe('Salle 2');
    expect((await logged(a)).map((r) => r.field)).toEqual(['inventory']);
  });
});

describe('SYNC-0312 réserve 2 : les migrations 25 et suivantes ne réécrivent pas l’inventaire en file', () => {
  it('valeur, horloge du champ et entrée de file inchangées du 24 au dernier schéma (crochet non joué)', async () => {
    const { b } = await twoDevices();
    await writeInventory(b, VEST);
    const read = async () => ({
      value: await b.driver.select('SELECT inventory, hlc FROM equipment_profile WHERE id = ?', [P]),
      clock: await b.driver.select("SELECT hlc, base_hlc FROM sync_field_clock WHERE table_name = 'equipment_profile' AND row_id = ? AND field = 'inventory'", [P]),
      outbox: await b.driver.select("SELECT seq, field FROM sync_outbox WHERE table_name = 'equipment_profile' AND row_id = ?", [P]),
    });
    const before = await read();
    expect(before.outbox).toHaveLength(1);
    await migrate(b.driver, migrations, { clock: b.clock });
    expect(await read()).toEqual(before);
  });
});

describe('SYNC-0312 : vecteur chiffré d’une écriture du 24 publiée par un appareil à jour', () => {
  it('journal-ops-older-inventory : `sv` 24 (ligne et enregistrement), inventaire seul, texte identique à celui du publieur', () => {
    const vectors = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../fixtures/sync/vectors.json'), 'utf8')) as { records: { name: string; sv: number; line: string; plaintext: { json?: string } }[] };
    const record = vectors.records.find((r) => r.name === 'journal-ops-older-inventory');
    if (!record?.plaintext.json) throw new Error('vecteur journal-ops-older-inventory absent');
    expect(record.sv).toBe(24);
    expect(record.line.startsWith('1.24.')).toBe(true);
    const parsed = parseJournalRecord(record.plaintext.json);
    if (!parsed) throw new Error('vecteur illisible');
    expect(parsed.sv).toBe(24);
    expect(parsed.ops.map((op) => [op.t, [...op.f.keys()]])).toEqual([['equipment_profile', ['inventory']]]);
    const op = parsed.ops[0];
    if (!op) throw new Error('opération absente');
    const column = SYNC_CATALOGUE.column('equipment_profile', 'inventory');
    expect(column && SYNC_CATALOGUE.isValidValue(column, (op.f.get('inventory') as SyncField)[0])).toBe(true);
    const built = buildRecords([{ op, hlc: (op.f.get('inventory') as SyncField)[1], rank: 0 }], 24, () => undefined);
    expect(built.map((r) => r.text)).toEqual([record.plaintext.json]);
  });
});

describe('SYNC-0312 : relecture sync-icloud (R1 à R3)', () => {
  it('R1 : marque restée après un arrêt (retrait sauté), file vide au cycle suivant : retirée quand même', async () => {
    const { b, written } = await olderWriteThenUpgrade();
    b.clock.advance(1_000);
    await b.cycle();
    expect(await marker(b)).toBeNull();
    // Arrêt brutal simulé entre l'ajout au `sv` 24 et le retrait de la marque : la marque est encore là, la file est vide.
    await b.driver.execute('INSERT INTO sync_meta (key, value) VALUES (?, ?)', [OLDER_INVENTORY_WRITES_META, JSON.stringify({ sv: 24, rows: { [P]: written } })]);
    expect((await b.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox'))[0]?.n).toBe(0);
    b.clock.advance(1_000);
    await b.cycle();
    expect(await marker(b)).toBeNull();
  });

  it('R2 : échec du retrait de la marque après des ajouts réussis : cycle réussi, événement sans contenu, retenté au cycle suivant', async () => {
    const { b } = await olderWriteThenUpgrade();
    const sync = b.data.repos.sync;
    const real = sync.setMeta.bind(sync);
    let failures = 0;
    sync.setMeta = async (key, value) => {
      if (key === OLDER_INVENTORY_WRITES_META && failures === 0) {
        failures += 1;
        throw new Error('écriture refusée');
      }
      return real(key, value);
    };
    b.clock.advance(1_000);
    const status = await b.cycle();
    expect(failures).toBe(1);
    expect(status.phase).toBe('idle');
    expect(b.logger.entries.filter((e) => e.event === 'older-inventory-mark-prune-failed')).toEqual([{ event: 'older-inventory-mark-prune-failed', detail: {} }]);
    expect(await marker(b)).not.toBeNull();
    b.clock.advance(1_000);
    await b.cycle();
    expect(await marker(b)).toBeNull();
  });

  // Liste courte : le banc fait tourner le code actuel au schéma 24 (garde comprise) ; une app 24 réelle n'a pas de garde et applique par hlc.
  it('R3 : un lecteur resté au 24 applique l’enregistrement au `sv` 24 d’un écrivain mis à jour ; aucun « older-device » chez l’écrivain ni chez l’appareil à jour', async () => {
    const { a, b } = await twoDevices(SHORT);
    const c = await createSimDevice('cccccccc-cccc-4ccc-8ccc-cccccccc0312', { name: 'Tablette', schema: 'v24', clock: createManualClock(a.clock.nowMs()) });
    devices = [a, b, c];
    await pair(a, c);
    await c.cycle();
    await writeInventory(b, VEST);
    b.clock.advance(60_000);
    await b.upgradeSchema('i0');
    const calls = recordAppends(b);
    await send(b, c);
    expect(calls[0]?.sv).toBe(24);
    expect(await available(c)).toEqual(VEST);
    expect(b.service.status().warnings ?? []).not.toContain('older-device');
    syncFolders(devices);
    a.clock.advance(1_000);
    await a.cycle();
    expect(a.service.status().warnings ?? []).not.toContain('older-device');
    expect(await available(a)).toEqual(VEST);
    b.clock.advance(1_000);
    await b.cycle();
    expect(b.service.status().warnings ?? []).not.toContain('older-device');
  });

  it('R3 : appareil installé directement au dernier schéma, marque vide posée : aucun effet (appels au `sv` courant, sans écart), marque effacée', async () => {
    const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
    devices = [a];
    await setupFirst(a);
    await (await repo(a)).create(profile(LONG));
    await a.cycle();
    const b = await createSimDevice(B_ID, { name: 'iPhone', schema: 'i0', clock: createManualClock(a.clock.nowMs()) });
    devices = [a, b];
    await pair(a, b);
    await b.cycle();
    await b.driver.execute('DELETE FROM sync_meta WHERE key = ?', [OLDER_INVENTORY_WRITES_META]);
    await b.driver.execute('INSERT INTO sync_meta (key, value) VALUES (?, ?)', [OLDER_INVENTORY_WRITES_META, JSON.stringify({ sv: 24, rows: {} })]);
    b.clock.advance(1_000);
    await writeInventory(b, LONG.slice(0, 69));
    const calls = recordAppends(b);
    await send(b, a);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((c) => c.sv === CURRENT_SV)).toBe(true);
    expect(await available(a)).toEqual(LONG.slice(0, 69));
    expect(await logged(a)).toEqual([]);
    expect(await marker(b)).toBeNull();
  });
});
