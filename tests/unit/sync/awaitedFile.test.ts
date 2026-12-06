import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { propagate } from '../../sim/syncCloudSim';
import { sanitizeLogDetail } from '../../../src/platform/logs/sanitize';
import { createSimDevice, pair, setupFirst, syncFolders, warmSimDevices, type SimDevice, selectSimSchema } from '../../sim/syncDevice';

// SYNC-0315b (constat d'Ali du 03/12) : « 1 fichier en attente d'iCloud » sur le PC depuis des jours, sans aucun nom dans les Journaux.
// La ligne `cloud-pending` nomme le fichier attendu (nom technique : 8 caractères d'appareil, époque, nom de fichier strict), son type et
// la cause vue par le lecteur (absent du dossier, dans le nuage, plus court que la tête annoncée…), et revient quand ce fichier change
// même si le nombre reste le même. Jamais de contenu.
selectSimSchema('i0');

const PC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const IPHONE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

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
  const iphone = await createSimDevice(IPHONE_ID, { name: 'iPhone', clock: pc.clock });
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

/** Dernier segment de l'iPhone dans son propre dossier : `<époque>/j-NNNNNNNN.spj`. */
function lastSegment(iphone: SimDevice): { epoch: string; name: string } {
  const dir = iphone.folder.devices.get(IPHONE_ID);
  const epoch = [...(dir?.epochs.keys() ?? [])].sort().at(-1) as string;
  const n = Math.max(...(dir?.epochs.get(epoch as never)?.segments.keys() ?? []));
  return { epoch, name: `j-${String(n).padStart(8, '0')}.spj` };
}

const pendingLines = (device: SimDevice) => device.logger.entries.filter((e) => e.event === 'cloud-pending');

/**
 * SYNC-0316 (constat d'Ali du 06/12 : « sync cloud-pending [masqué] » sur le PC en 0.31.5) : le fichier attendu est journalisé en champs
 * courts (appareil sur 8 caractères, époque `eNNNN-` + 8 caractères, nom strict), jamais en chemin `a/b/c` ; aucun champ `file`.
 */
const where = (epoch: string, name: string) => ({ from: IPHONE_ID.slice(0, 8), epoch: epoch.slice(0, 14), name });

/** La ligne entière passe le masquage du journal sans perte (même texte que `defaultSyncLogger` : JSON du détail). */
function expectReadable(detail: object | undefined): void {
  expect(detail).toBeDefined();
  expect(detail).not.toHaveProperty('file');
  const text = JSON.stringify(detail);
  expect(sanitizeLogDetail(text)).toBe(text);
}

describe('cloud-pending nomme le fichier attendu', () => {
  it('segment annoncé par l’état de l’iPhone mais absent du dossier du PC : nom, type « segment », cause « absent »', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('Ajout iPhone secret');
    await iphone.cycle();
    const { epoch, name } = lastSegment(iphone);
    propagate(iphone.folder, pc.folder, IPHONE_ID, { drop: [`${epoch}/${name}`] });
    await pc.cycle();
    const line = pendingLines(pc).at(-1);
    expect(line?.detail).toMatchObject({ files: 1, ...where(epoch, name), kind: 'segment', why: 'absent' });
    expect(line?.detail).toMatchObject({ at: '1:0', head: '1:1' });
    expectReadable(line?.detail);
    expect(JSON.stringify(pc.logger.entries)).not.toContain('Ajout iPhone secret');
  });

  it('segment présent mais dans le nuage (non téléchargé) : cause « cloud »', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('Ajout iPhone');
    await iphone.cycle();
    const { epoch, name } = lastSegment(iphone);
    propagate(iphone.folder, pc.folder, IPHONE_ID, { placeholder: true });
    pc.folder.setAvailability(IPHONE_ID, 'state.spx', 'local');
    pc.folder.hydrateFails = (_device: string, file: string) => file.endsWith('.spj');
    await pc.cycle();
    const line = pendingLines(pc).at(-1);
    expect(line?.detail).toMatchObject({ ...where(epoch, name), kind: 'segment', why: 'cloud' });
    expectReadable(line?.detail);
  });

  it('même fichier et même cause : aucune nouvelle ligne ; même nombre mais autre cause : nouvelle ligne', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('Premier');
    await iphone.cycle();
    const { epoch, name } = lastSegment(iphone);
    propagate(iphone.folder, pc.folder, IPHONE_ID, { drop: [`${epoch}/${name}`] });
    await pc.cycle();
    await pc.cycle();
    expect(pendingLines(pc), 'même fichier, même cause : une seule ligne').toHaveLength(1);
    expectReadable(pendingLines(pc).at(0)?.detail);
    propagate(iphone.folder, pc.folder, IPHONE_ID, { placeholder: true });
    pc.folder.setAvailability(IPHONE_ID, 'state.spx', 'local');
    pc.folder.hydrateFails = (_device: string, file: string) => file.endsWith('.spj');
    await pc.cycle();
    expect(pendingLines(pc)).toHaveLength(2);
    expect(pendingLines(pc).at(-1)?.detail).toMatchObject({ files: 1, ...where(epoch, name), why: 'cloud' });
    expectReadable(pendingLines(pc).at(-1)?.detail);
  });
  it('segment livré plus court que la tête annoncée (version ancienne d’iCloud) : cause « short », arrêt et tête en nombres', async () => {
    const { pc, iphone } = await pairedDevices();
    await iphone.createTask('Un');
    await iphone.createTask('Deux');
    await iphone.cycle();
    const { epoch, name } = lastSegment(iphone);
    const lines = iphone.folder.devices.get(IPHONE_ID)?.epochs.get(epoch as never)?.segments.get(Number(name.slice(2, 10)))?.lines.length ?? 0;
    propagate(iphone.folder, pc.folder, IPHONE_ID);
    // iCloud pour Windows garde la version d'avant : la dernière ligne manque chez le PC.
    pc.folder.devices.get(IPHONE_ID)?.epochs.get(epoch as never)?.segments.get(Number(name.slice(2, 10)))?.lines.pop();
    await pc.cycle();
    const line = pendingLines(pc).at(-1);
    const n = Number(name.slice(2, 10));
    expect(line?.detail).toMatchObject({ files: 1, ...where(epoch, name), kind: 'segment', why: 'short', at: `${String(n)}:${String(lines - 1)}`, head: `${String(n)}:${String(lines)}` });
    expectReadable(line?.detail);
  });
});
