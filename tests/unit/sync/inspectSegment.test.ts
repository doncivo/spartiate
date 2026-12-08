// SYNC-0321 (BL-218) : outil de lecture seule `scripts/sync/inspect-segment.mjs`, qui reproduit le cadrage du lecteur Rust
// (`parse_file`, store.rs ; `line_str` et `parse_line_prefix`, crypto.rs) sur un segment `j-*.spj`, sans rien déchiffrer.
// Segments synthétiques bâtis avec l'en-tête et les lignes scellées des vecteurs croisés (clé de test, jamais une vraie donnée).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import vectors from '../../fixtures/sync/vectors.json';

const TOOL = resolve(__dirname, '..', '..', '..', 'scripts', 'sync', 'inspect-segment.mjs');
const dir = mkdtempSync(join(tmpdir(), 'inspect-segment-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface RecordView {
  index: number;
  offset: number;
  length: number;
  status: string;
  sm: number | null;
  sv: number | null;
  paddedBytes: number | null;
  nulBytes: number;
}
interface Report {
  tool: string;
  readOnly: boolean;
  fileBytes: number;
  header: { status: string; bytes: number; kind: string | null; n: number | null; matchesName: boolean | null };
  records: RecordView[];
  completeRecords: number;
  framedRecords: number;
  firstUnframed: number | null;
  stop: { offset: number; reason: string; tailBytes: number; tailNulBytes: number };
  nulBytes: number;
  longestNulRun: { offset: number; length: number } | null;
}

const header = (vectors.headers.find((h) => h.header.f === 'sp-j' && h.header.n === 1) as { line: string }).line;
const lines: string[] = vectors.records.flatMap((r) => (r.place.kind === 'j' && typeof r.line === 'string' ? [r.line] : []));

function segment(name: string, body: Buffer | string): string {
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
}

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const out = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
  return { status: out.status, stdout: out.stdout, stderr: out.stderr };
}

function report(path: string): { status: number | null; report: Report } {
  const out = run(['--json', path]);
  return { status: out.status, report: JSON.parse(out.stdout) as Report };
}

const healthy = `${header}\n${lines.slice(0, 3).join('\n')}\n`;

describe('inspect-segment : cadrage du lecteur Rust, nombres seulement', () => {
  it('a des lignes scellées réelles dans les vecteurs (au moins trois)', () => {
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });

  it('segment sain : trois enregistrements cadrés, positions et longueurs exactes, arrêt en fin de fichier', () => {
    const path = segment('j-00000001.spj', healthy);
    const { status, report: r } = report(path);
    expect(status).toBe(0);
    expect(r.tool).toBe('inspect-segment');
    expect(r.readOnly).toBe(true);
    expect(r.fileBytes).toBe(Buffer.byteLength(healthy));
    expect(r.header).toEqual({ status: 'ok', bytes: Buffer.byteLength(header), kind: 'journal', n: 1, matchesName: true });
    expect(r.completeRecords).toBe(3);
    expect(r.framedRecords).toBe(3);
    expect(r.firstUnframed).toBeNull();
    let offset = Buffer.byteLength(header) + 1;
    r.records.forEach((rec, i) => {
      const line = lines[i] as string;
      expect(rec).toMatchObject({ index: i, offset, length: Buffer.byteLength(line), status: 'ok', nulBytes: 0 });
      expect(rec.sm).toBe(1);
      expect(typeof rec.sv).toBe('number');
      expect((rec.paddedBytes as number) % 4096).toBe(0);
      offset += Buffer.byteLength(line) + 1;
    });
    expect(r.stop).toEqual({ offset: r.fileBytes, reason: 'end-of-file', tailBytes: 0, tailNulBytes: 0 });
  });

  it('segment tronqué : la ligne sans fin de ligne n’est pas un enregistrement, arrêt « partial-line » à sa position', () => {
    const fourth = lines[3] ?? (lines[0] as string);
    const cut = fourth.slice(0, Math.floor(fourth.length / 2));
    const path = segment('j-00000002.spj', `${header.replace('"n":1', '"n":2')}\n${lines.slice(0, 3).join('\n')}\n${cut}`);
    const { status, report: r } = report(path);
    expect(status).toBe(1);
    expect(r.header.n).toBe(2);
    expect(r.header.matchesName).toBe(true);
    expect(r.completeRecords).toBe(3);
    expect(r.framedRecords).toBe(3);
    expect(r.stop.reason).toBe('partial-line');
    expect(r.stop.tailBytes).toBe(cut.length);
    expect(r.stop.offset).toBe(r.fileBytes - cut.length);
  });

  it('enregistrement abîmé au milieu : signalé à son numéro, la suite reste comptée, le lecteur s’arrêterait là', () => {
    const second = lines[1] as string;
    const broken = `${second.slice(0, 100)}!${second.slice(101)}`;
    const path = segment('j-00000003.spj', `${header.replace('"n":1', '"n":3')}\n${[lines[0], broken, lines[2]].join('\n')}\n`);
    const { status, report: r } = report(path);
    expect(status).toBe(1);
    expect(r.completeRecords).toBe(3);
    expect(r.framedRecords).toBe(2);
    expect(r.firstUnframed).toBe(1);
    expect(r.records.map((x) => x.status)).toEqual(['ok', 'bad-alphabet', 'ok']);
    expect(r.stop.reason).toBe('end-of-file');
  });

  it('longueur incohérente, version non canonique, octets non UTF-8 : raisons distinctes', () => {
    const a = lines[0] as string;
    const short = a.slice(0, a.length - 4);
    const version = `01${a.slice(1)}`;
    const body = Buffer.concat([
      Buffer.from(`${header.replace('"n":1', '"n":4')}\n${short}\n${version}\n`),
      Buffer.from([0xff, 0xfe, 0x0a]),
    ]);
    const { report: r } = report(segment('j-00000004.spj', body));
    expect(r.records.map((x) => x.status)).toEqual(['bad-length', 'bad-version', 'not-utf8']);
    expect(r.firstUnframed).toBe(0);
  });

  it('deux lignes collées (fin de ligne perdue) : un seul enregistrement, refusé', () => {
    const path = segment('j-00000005.spj', `${header.replace('"n":1', '"n":5')}\n${lines[0]}${lines[1]}\n${lines[2]}\n`);
    const { report: r } = report(path);
    expect(r.completeRecords).toBe(2);
    expect(r.records[0]?.status).not.toBe('ok');
    expect(r.records[1]?.status).toBe('ok');
  });

  it('fin remplie d’octets nuls : ligne incomplète, octets nuls comptés, plus longue suite nulle située', () => {
    const zeros = Buffer.alloc(5000, 0);
    const text = `${header.replace('"n":1', '"n":6')}\n${lines.slice(0, 2).join('\n')}\n`;
    const { status, report: r } = report(segment('j-00000006.spj', Buffer.concat([Buffer.from(text), zeros])));
    expect(status).toBe(1);
    expect(r.completeRecords).toBe(2);
    expect(r.stop).toEqual({ offset: Buffer.byteLength(text), reason: 'partial-line', tailBytes: 5000, tailNulBytes: 5000 });
    expect(r.nulBytes).toBe(5000);
    expect(r.longestNulRun).toEqual({ offset: Buffer.byteLength(text), length: 5000 });
  });

  it('en-tête invalide, en-tête sans fin de ligne, numéro différent du nom', () => {
    expect(report(segment('j-00000007.spj', `{"f":"sp-j"}\n${lines[0]}\n`)).report.header.status).toBe('bad');
    const partial = report(segment('j-00000008.spj', header));
    expect(partial.report.header.status).toBe('partial');
    expect(partial.report.stop.reason).toBe('header-incomplete');
    const other = report(segment('j-00000009.spj', healthy));
    expect(other.status).toBe(1);
    expect(other.report.header.matchesName).toBe(false);
  });

  it('n’affiche aucun contenu : ni clé, ni appareil, ni époque, ni morceau de ligne scellée', () => {
    const path = segment('j-00000010.spj', `${header.replace('"n":1', '"n":10')}\n${lines.slice(0, 3).join('\n')}\n`);
    for (const args of [[path], ['--json', path]]) {
      const out = run(args);
      const all = out.stdout + out.stderr;
      expect(all).not.toContain(vectors.kid);
      expect(all).not.toContain(vectors.headers[0]?.header.dev as string);
      expect(all).not.toContain('e0001-');
      for (const line of lines.slice(0, 3)) {
        const payload = line.split('.')[2] as string;
        for (let i = 0; i + 12 <= payload.length; i += 500) expect(all).not.toContain(payload.slice(i, i + 12));
      }
    }
  });

  it('lecture seule : fichier inchangé (octets et date), rien de créé dans le dossier', () => {
    const path = segment('j-00000011.spj', `${header.replace('"n":1', '"n":11')}\n${lines[0]}\n`);
    const before = { bytes: readFileSync(path), mtime: statSync(path).mtimeMs, entries: readdirSync(dir).sort() };
    run([path]);
    run(['--json', path]);
    expect(readFileSync(path).equals(before.bytes)).toBe(true);
    expect(statSync(path).mtimeMs).toBe(before.mtime);
    expect(readdirSync(dir).sort()).toEqual(before.entries);
  });

  it('refuse un dossier, un nom autre que j-<8 chiffres>.spj, un fichier absent, aucun argument', () => {
    const sub = join(dir, 'j-00000012.spj');
    mkdirSync(sub);
    expect(run([sub]).status).toBe(2);
    expect(run([segment('state.spx', healthy)]).status).toBe(2);
    expect(run([join(dir, 'j-00000013.spj')]).status).toBe(2);
    expect(run([]).status).toBe(2);
  });

  it('aide : dit la lecture seule et l’absence de déchiffrement', () => {
    const out = run(['--help']);
    expect(out.status).toBe(0);
    expect(out.stdout).toMatch(/lecture seule/i);
    expect(out.stdout).toMatch(/ne déchiffre rien/i);
    expect(out.stdout).toMatch(/ne crée, ne modifie et ne déplace rien/i);
  });

  it('sortie texte : nombres et raisons, une ligne par enregistrement', () => {
    const path = segment('j-00000014.spj', `${header.replace('"n":1', '"n":14')}\n${lines.slice(0, 3).join('\n')}\n`);
    const out = run([path]);
    expect(out.status).toBe(0);
    expect(out.stdout).toMatch(/enregistrements complets\s*:\s*3/);
    expect(out.stdout.split('\n').filter((l) => /^#\d+ /.test(l))).toHaveLength(3);
    expect(out.stdout).toMatch(/arrêt\s*:.*end-of-file/);
  });
});
