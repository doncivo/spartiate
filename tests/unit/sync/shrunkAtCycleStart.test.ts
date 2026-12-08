import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSimDevice, liveTitles, pair, setupFirst, syncFolders, warmSimDevices, type SimDevice, selectSimSchema } from '../../sim/syncDevice';

// SYNC-0321b (BL-218, durcissement 3b) : la perte de lignes d'un segment de l'iPhone n'était vue qu'à la rotation, et seulement si le
// segment clos était lisible à ce moment. Désormais, chaque cycle relit sans hydratation le segment de la tête et le dernier segment clos :
// moins de lignes complètes que le nombre annoncé (`own.record`, `closed`) : `segment-shrunk` (at: scan) et instantané forcé, une seule fois
// par perte (un instantané qui couvre déjà la perte n'en appelle pas d'autre).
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

function headSegment(device: SimDevice, owner = IPHONE_ID) {
  const dir = device.folder.devices.get(owner);
  const epoch = [...(dir?.epochs.keys() ?? [])].sort().at(-1);
  const segments = epoch ? dir?.epochs.get(epoch)?.segments : undefined;
  const n = Math.max(...(segments?.keys() ?? []));
  return { epoch, n, file: segments?.get(n) };
}

const events = (device: SimDevice, event: string) => device.logger.entries.filter((e) => e.event === event);
const shrunkAtScan = (device: SimDevice) => events(device, 'segment-shrunk').filter((e) => (e.detail as { at?: string } | undefined)?.at === 'scan');

/** iPhone : A, B lus par le PC ; puis C, D publiés (non reçus par le PC) ; puis le segment de tête perd les lignes de C et D. */
async function lostTail(): Promise<{ pc: SimDevice; iphone: SimDevice; n: number; seen: number; announced: number }> {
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
  const { n, file } = headSegment(iphone);
  if (!file) throw new Error('segment');
  const announced = file.lines.length;
  expect(announced).toBeGreaterThan(seen);
  file.lines.splice(seen);
  return { pc, iphone, n, seen, announced };
}

describe('SYNC-0321b : perte de lignes vue au début du cycle, pas seulement à la rotation', () => {
  it('segment de tête plus court, rien à publier : `segment-shrunk` (at: scan) et instantané écrit dans le même cycle, une seule fois', async () => {
    const { iphone, n, seen, announced } = await lostTail();
    const written = events(iphone, 'snapshot-written').length;
    await iphone.cycle();
    expect(shrunkAtScan(iphone).at(-1)?.detail).toEqual({ segment: n, announced, lines: seen, at: 'scan' });
    expect(events(iphone, 'snapshot-written')).toHaveLength(written + 1);
    // Perte couverte par l'instantané : ni nouvelle ligne, ni nouvel instantané au cycle suivant.
    await iphone.cycle();
    expect(shrunkAtScan(iphone)).toHaveLength(1);
    expect(events(iphone, 'snapshot-written')).toHaveLength(written + 1);
    expect(await iphone.data.repos.sync.getMeta('snapshotForced')).toBeNull();
  });

  it('segment déjà clos sans détection (dans le nuage à la rotation), aucun instantané couvrant : détecté au cycle suivant, le PC se débloque sans perte', async () => {
    const { pc, iphone, n, seen, announced } = await lostTail();
    const { file } = headSegment(iphone);
    if (!file) throw new Error('segment');
    // Rotation pendant que le segment est dans le nuage : rien de conclu à la rotation (cas de l'iPhone d'Ali).
    file.availability = 'cloud';
    await iphone.createTask('E');
    await iphone.cycle();
    expect(headSegment(iphone).n).toBe(n + 1);
    expect(events(iphone, 'segment-shrunk')).toHaveLength(0);
    file.availability = 'local';
    const written = events(iphone, 'snapshot-written').length;
    await iphone.cycle();
    expect(shrunkAtScan(iphone).at(-1)?.detail).toEqual({ segment: n, announced, lines: seen, at: 'scan' });
    expect(events(iphone, 'snapshot-written')).toHaveLength(written + 1);
    syncFolders(devices);
    await pc.cycle();
    await pc.cycle();
    expect(await liveTitles(pc)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(events(pc, 'segment-gap-uncovered')).toHaveLength(0);
    expect(events(pc, 'reset-announced')).toHaveLength(0);
  });

  it('instantané couvrant déjà la perte : rien de journalisé à chaque cycle, aucun instantané forcé', async () => {
    const { iphone } = await pairedDevices();
    await iphone.createTask('A');
    await iphone.cycle();
    await iphone.createTask('B');
    await iphone.cycle();
    iphone.clock.advance(WEEK);
    await iphone.cycle();
    const written = events(iphone, 'snapshot-written').length;
    expect(written).toBeGreaterThan(0);
    const { file } = headSegment(iphone);
    if (!file) throw new Error('segment');
    file.lines.splice(1);
    await iphone.cycle();
    await iphone.cycle();
    expect(events(iphone, 'snapshot-written')).toHaveLength(written);
    expect(shrunkAtScan(iphone)).toHaveLength(0);
  });

  it('segment de tête dans le nuage (évincé) : rien de conclu, aucun instantané forcé', async () => {
    const { iphone } = await lostTail();
    const { file } = headSegment(iphone);
    if (!file) throw new Error('segment');
    file.availability = 'cloud';
    const written = events(iphone, 'snapshot-written').length;
    await iphone.cycle();
    expect(shrunkAtScan(iphone)).toHaveLength(0);
    expect(events(iphone, 'snapshot-written')).toHaveLength(written);
  });

  it('aucune perte : rien de journalisé', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('A');
    await iphone.cycle();
    await iphone.cycle();
    syncFolders(devices);
    await pc.cycle();
    expect(events(iphone, 'segment-shrunk')).toHaveLength(0);
    expect(events(pc, 'segment-shrunk')).toHaveLength(0);
  });
});
