import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSimDevice, liveTitles, pair, setupFirst, syncFolders, warmSimDevices, type SimDevice, selectSimSchema } from '../../sim/syncDevice';

// SYNC-0321 (BL-218 ; ADR 0011 avenant 42, D-1039) : le PC attend `short` à 1:68 depuis le 27/11 ; l'iPhone a clos son segment 1 à c > 68
// alors que le fichier n'a plus que 68 lignes complètes (lignes perdues après coup, hors du code). Le lecteur comble l'arrêt par l'instantané
// éligible qui couvre l'auteur au-delà ; l'iPhone qui détecte la perte à la rotation force un instantané. Aucune réinitialisation, aucun oubli.
selectSimSchema('i0');

const PC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const IPHONE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const WEEK = 8 * 24 * 3600 * 1000;

let devices: SimDevice[] = [];
beforeAll(async () => {
  await warmSimDevices();
});
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});

async function pairedDevices(): Promise<{ pc: SimDevice; iphone: SimDevice }> {
  const pc = await createSimDevice(PC_ID, { name: 'PC' });
  const iphone = await createSimDevice(IPHONE_ID, { name: 'iPhone', clock: pc.clock, devicePlatform: 'ios' });
  devices = [pc, iphone];
  await setupFirst(pc);
  await pc.cycle();
  await pair(pc, iphone);
  await iphone.cycle();
  syncFolders(devices);
  await pc.cycle();
  syncFolders(devices);
  await iphone.cycle();
  await pc.cycle();
  return { pc, iphone };
}

/** Segment de tête de l'iPhone dans le dossier `folder` (le sien ou la copie du PC). */
function headSegment(device: SimDevice, owner = IPHONE_ID) {
  const dir = device.folder.devices.get(owner);
  const epoch = [...(dir?.epochs.keys() ?? [])].sort().at(-1);
  const segments = epoch ? dir?.epochs.get(epoch)?.segments : undefined;
  const n = Math.max(...(segments?.keys() ?? []));
  return { epoch, n, file: segments?.get(n) };
}

const events = (device: SimDevice, event: string) => device.logger.entries.filter((e) => e.event === event);
const shortPending = (device: SimDevice) => events(device, 'cloud-pending').filter((e) => (e.detail as { why?: string } | undefined)?.why === 'short');
const conflicts = (device: SimDevice) => device.driver.select('SELECT table_name, row_id, field FROM conflict_log ORDER BY table_name, row_id, field');

/**
 * iPhone : A, B lus par le PC ; puis C, D publiés (non reçus par le PC) ; un instantané les couvre si `snapshot` ; puis la version du segment
 * remplacée par une version plus courte (lignes de C et D perdues, `tail` : fin en octets nuls).
 */
async function shrunkScenario(options: { snapshot: boolean; tail?: boolean; evictOnRotation?: boolean }) {
  const { pc, iphone } = await pairedDevices();
  await iphone.createTask('A');
  await iphone.createTask('B');
  await iphone.cycle();
  syncFolders(devices);
  await pc.cycle();
  const seen = headSegment(iphone).file?.lines.length ?? 0;
  await iphone.createTask('C');
  await iphone.cycle();
  await iphone.createTask('D');
  await iphone.cycle();
  const { n } = headSegment(iphone);
  if (options.snapshot) {
    iphone.clock.advance(WEEK);
    await iphone.cycle();
    expect(events(iphone, 'snapshot-written').length).toBeGreaterThan(0);
  }
  // iCloud remplace le segment par une version plus courte : les lignes de C et D disparaissent des deux côtés.
  const file = headSegment(iphone).file;
  expect(headSegment(iphone).n).toBe(n);
  if (!file) throw new Error('segment');
  const announced = file.lines.length;
  file.lines.splice(seen);
  if (options.tail) file.partialTail = true;
  if (options.evictOnRotation) file.availability = 'cloud';
  await iphone.createTask('E');
  await iphone.cycle();
  file.availability = 'local';
  syncFolders(devices);
  return { pc, iphone, n, seen, announced };
}

describe('SYNC-0321 : segment clos plus court que son nombre annoncé', () => {
  it('iPhone : la rotation qui clôt un segment relu plus court journalise `segment-shrunk`, garde la clôture annoncée et force un instantané', async () => {
    const { iphone, n, seen, announced } = await shrunkScenario({ snapshot: false });
    expect(headSegment(iphone).n).toBe(n + 1);
    expect(events(iphone, 'segment-shrunk').at(-1)?.detail).toEqual({ segment: n, announced, lines: seen });
    const snapshots = events(iphone, 'snapshot-written');
    expect(snapshots.length).toBeGreaterThan(0);
  });

  it('PC : fichier remplacé par une version plus courte puis ajout suivant : à jour par l’instantané, aucune perte, aucun `short` perpétuel', async () => {
    const { pc, iphone } = await shrunkScenario({ snapshot: false });
    await pc.cycle();
    await pc.cycle();
    expect(await liveTitles(pc)).toEqual(await liveTitles(iphone));
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(events(pc, 'segment-short-gap')).toHaveLength(1);
    expect(events(pc, 'segment-gap-resumed').at(-1)?.detail).toMatchObject({ device: IPHONE_ID, author: IPHONE_ID });
    const before = shortPending(pc).length;
    await pc.cycle();
    expect(shortPending(pc).length).toBe(before);
    syncFolders(devices);
    await iphone.cycle();
    expect(await conflicts(pc)).toEqual(await conflicts(iphone));
  });

  it('variante : fin du segment en octets nuls (ligne incomplète) : même reprise, aucune perte', async () => {
    const { pc, iphone } = await shrunkScenario({ snapshot: false, tail: true });
    await pc.cycle();
    await pc.cycle();
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(events(pc, 'segment-gap-resumed')).toHaveLength(1);
    syncFolders(devices);
    await iphone.cycle();
    expect(await conflicts(pc)).toEqual(await conflicts(iphone));
  });

  it('état d’Ali : segment déjà clos à c > lignes par une version d’avant (aucune détection), instantané couvrant déjà présent : débloqué sans nouvel instantané', async () => {
    const { pc, iphone } = await shrunkScenario({ snapshot: true, evictOnRotation: true });
    // La rotation s'est faite sans relire le segment (dans le nuage) : aucune détection, aucun instantané forcé, comme sur l'iPhone d'Ali.
    expect(events(iphone, 'segment-shrunk')).toHaveLength(0);
    const written = events(iphone, 'snapshot-written').length;
    await pc.cycle();
    await pc.cycle();
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(events(pc, 'segment-gap-resumed').at(-1)?.detail).toMatchObject({ device: IPHONE_ID, author: IPHONE_ID });
    expect(events(iphone, 'snapshot-written')).toHaveLength(written);
    expect(events(pc, 'reset-announced')).toHaveLength(0);
    syncFolders(devices);
    await iphone.cycle();
    expect(await conflicts(pc)).toEqual(await conflicts(iphone));
  });

  it('(A) ligne illisible au milieu : `segment-record-unreadable` (segment, numéro, raison), lisibles d’avant appliquées, reprise par l’instantané', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('A');
    await iphone.cycle();
    await iphone.createTask('B');
    await iphone.cycle();
    await iphone.createTask('C');
    await iphone.cycle();
    iphone.clock.advance(WEEK);
    await iphone.cycle();
    syncFolders(devices);
    const { epoch, n, file } = headSegment(pc);
    if (!file || !epoch) throw new Error('segment');
    const bad = file.lines.length - 2;
    pc.folder.corruptRecord(IPHONE_ID, `${epoch}/j-${String(n).padStart(8, '0')}.spj`, bad);
    await pc.cycle();
    await pc.cycle();
    expect(events(pc, 'segment-record-unreadable').at(-1)?.detail).toEqual({ device: IPHONE_ID, segment: n, record: bad, why: 'decrypt' });
    expect(events(pc, 'segment-gap-resumed')).toHaveLength(1);
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C']);
    syncFolders(devices);
    await iphone.cycle();
    expect(await conflicts(pc)).toEqual(await conflicts(iphone));
  });

  it('(relecture, point 1) ligne déchiffrée mais JSON illisible : raison `json`, jamais `decrypt`', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('A');
    await iphone.cycle();
    await iphone.createTask('B');
    await iphone.cycle();
    await iphone.createTask('C');
    await iphone.cycle();
    iphone.clock.advance(WEEK);
    await iphone.cycle();
    syncFolders(devices);
    const { epoch, n, file } = headSegment(pc);
    if (!file || !epoch) throw new Error('segment');
    const bad = file.lines.length - 2;
    pc.folder.garbleRecordJson(IPHONE_ID, `${epoch}/j-${String(n).padStart(8, '0')}.spj`, bad);
    await pc.cycle();
    await pc.cycle();
    expect(events(pc, 'segment-record-unreadable').at(-1)?.detail).toEqual({ device: IPHONE_ID, segment: n, record: bad, why: 'json' });
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C']);
  });

  it('(relecture, point 3) instantané forcé d’une autre époque : effacé au passage d’époque, aucun instantané forcé', async () => {
    const { pc } = await pairedDevices();
    await pc.data.repos.sync.setMeta('snapshotForced', JSON.stringify({ epoch: 'e0000-00000000-0000-4000-8000-000000000000' }));
    const written = events(pc, 'snapshot-written').length;
    await pc.cycle();
    expect(await pc.data.repos.sync.getMeta('snapshotForced')).toBeNull();
    expect(events(pc, 'snapshot-written')).toHaveLength(written);
  });
});
