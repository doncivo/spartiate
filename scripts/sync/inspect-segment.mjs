#!/usr/bin/env node
// SYNC-0321 (BL-218) : inspection en lecture seule d'un segment de journal `j-<8 chiffres>.spj`, sans dépendance, sans déchiffrement.
//
// Reproduit exactement le cadrage du lecteur Rust, avant tout déchiffrement :
// - `parse_file` (src-tauri/src/sync/store.rs) : en-tête jusqu'au premier `\n` (1 Kio au plus, sinon `partial` si le fichier fait
//   1 Kio au plus, `bad` au-delà), puis lignes terminées par `\n` ; ce qui suit le dernier `\n` est une ligne incomplète (`partial_tail`) ;
// - `FileHeader::parse` (src-tauri/src/sync/crypto.rs) : six clés exactes `f`, `sm`, `kid`, `dev`, `e`, `n`, types et expressions ;
// - `read_journal` (store.rs) : `line_str` (UTF-8), puis `parse_line_prefix` (crypto.rs : longueur ≤ 360 000 octets, `<sm>.<sv>.` entiers
//   canoniques, alphabet base64url, longueur compatible `nonce ‖ multiple de 4 Kio ‖ étiquette`), `sm` > 1 = format plus récent, puis
//   décodage base64url strict (bits de fin nuls, comme le moteur `URL_SAFE_NO_PAD` de Rust). Le déchiffrement n'est jamais tenté.
//
// N'affiche que des nombres et des raisons fixes : jamais de clé, d'identifiant d'appareil, d'époque ni de texte d'un enregistrement.
// Ouvre le fichier en lecture seule ('r') ; ne crée, ne modifie et ne déplace rien.
import { Buffer } from 'node:buffer';
import { closeSync, fstatSync, openSync, readSync, statSync } from 'node:fs';
import process from 'node:process';
import { TextDecoder } from 'node:util';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_HEADER_BYTES = 1024;
const MAX_RECORD_LINE_BYTES = 360_000;
const MAX_RECORD_PLAINTEXT_BYTES = 256 * 1024;
const PADDING_BLOCK_BYTES = 4 * 1024;
const MAX_PADDED_PLAINTEXT_BYTES = MAX_RECORD_PLAINTEXT_BYTES + PADDING_BLOCK_BYTES;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const SYNC_FORMAT_MAJOR = 1;
/** Borne de lecture de l'outil (le lecteur Rust refuse déjà au-delà de 8 Mio, `MAX_SEGMENT_BYTES`). */
const MAX_TOOL_BYTES = 64 * 1024 * 1024;
const NAME = /^j-(\d{8})\.spj$/;

export const HELP = `inspect-segment : inspection d'un segment de journal Spartiate (j-<8 chiffres>.spj).

Usage : node scripts/sync/inspect-segment.mjs [--json] <chemin du fichier j-XXXXXXXX.spj>

Lecture seule : le fichier est ouvert en lecture seule ; l'outil ne crée, ne modifie et ne déplace rien.
L'outil ne déchiffre rien et n'affiche aucun contenu (ni clé, ni appareil, ni époque, ni texte d'enregistrement) :
seulement des nombres (taille, positions, longueurs) et des raisons fixes.
Il applique le cadrage du lecteur Rust (parse_file, FileHeader::parse, line_str, parse_line_prefix).

Statut d'un enregistrement : ok | not-utf8 | too-long | bad-version | bad-alphabet | bad-length | newer-format | bad-base64.
Arrêt : end-of-file | partial-line (ligne sans fin de ligne) | header-incomplete | header-invalid.
Code de sortie : 0 segment sain, 1 anomalie relevée, 2 argument refusé (dossier, autre nom, fichier absent).`;

const isLowerHex = (c) => (c >= 48 && c <= 57) || (c >= 97 && c <= 102);

function isUuidV4(value) {
  if (typeof value !== 'string' || value.length !== 36) return false;
  for (let i = 0; i < 36; i += 1) {
    const c = value.charCodeAt(i);
    const ok = i === 8 || i === 13 || i === 18 || i === 23 ? c === 45 : i === 14 ? c === 52 : i === 19 ? '89ab'.includes(value[i]) : isLowerHex(c);
    if (!ok) return false;
  }
  return true;
}

function isEpochId(value) {
  if (typeof value !== 'string' || value.length !== 42 || value[0] !== 'e' || value[5] !== '-' || !/^\d{4}$/.test(value.slice(1, 5))) return false;
  return Number(value.slice(1, 5)) >= 1 && isUuidV4(value.slice(6));
}

const isFileNumber = (n) => Number.isSafeInteger(n) && n >= 1 && n <= 99_999_999;

/** `FileHeader::parse` (crypto.rs) : null si refusé. Ne rend que le genre et le numéro, jamais `kid`, `dev` ni `e`. */
function parseHeader(bytes) {
  if (bytes.length > MAX_HEADER_BYTES) return null;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort();
  const expected = ['dev', 'e', 'f', 'kid', 'n', 'sm'];
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) return null;
  // serde refuse une clé répétée (`deny_unknown_fields`, champ dupliqué) et un nombre non entier (`1.0`, `1e0`) pour `sm` et `n`.
  for (const key of expected) {
    if ((text.match(new RegExp(`"${key}"\\s*:`, 'g')) ?? []).length !== 1) return null;
  }
  for (const key of ['sm', 'n']) {
    if (!new RegExp(`"${key}"\\s*:\\s*(0|[1-9]\\d*)\\s*[,}]`).test(text)) return null;
  }
  const kinds = { 'sp-j': 'journal', 'sp-s': 'snapshot', 'sp-state': 'state' };
  if (typeof value.f !== 'string' || !(value.f in kinds)) return null;
  if (!Number.isSafeInteger(value.sm) || value.sm < 1 || value.sm > 0xffff_ffff) return null;
  if (typeof value.kid !== 'string' || value.kid.length !== 16 || ![...value.kid].every((c) => isLowerHex(c.charCodeAt(0)))) return null;
  if (!isUuidV4(value.dev) || !isEpochId(value.e)) return null;
  const n = value.n;
  const nOk = value.f === 'sp-state' ? Number.isSafeInteger(n) && n >= 1 : isFileNumber(n);
  if (!nOk) return null;
  return { kind: kinds[value.f], n };
}

/** Entier canonique de `parse_line_prefix` : 1 à 6 chiffres, sans zéro de tête. */
const canonical = (text) => (text !== undefined && /^[1-9]\d{0,5}$/.test(text) ? Number(text) : null);

/** `is_sealed_payload_length` (crypto.rs) : octets bourrés, ou null si la longueur est incohérente. */
function paddedBytesOf(chars) {
  if (chars === 0 || chars % 4 === 1) return null;
  const padded = Math.floor((chars * 3) / 4) - NONCE_BYTES - TAG_BYTES;
  return padded >= PADDING_BLOCK_BYTES && padded % PADDING_BLOCK_BYTES === 0 && padded <= MAX_PADDED_PLAINTEXT_BYTES ? padded : null;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Statut d'une ligne complète (sans `\n`), dans l'ordre des contrôles de `read_journal` avant `open`. */
function inspectLine(line) {
  const out = { status: 'ok', sm: null, sv: null, paddedBytes: null };
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(line);
  } catch {
    return { ...out, status: 'not-utf8' };
  }
  if (line.length > MAX_RECORD_LINE_BYTES) return { ...out, status: 'too-long' };
  const first = text.indexOf('.');
  const second = first < 0 ? -1 : text.indexOf('.', first + 1);
  const sm = canonical(first < 0 ? undefined : text.slice(0, first));
  const sv = canonical(second < 0 ? undefined : text.slice(first + 1, second));
  if (sm === null || sv === null) return { ...out, status: 'bad-version' };
  const payload = text.slice(second + 1);
  if (!/^[A-Za-z0-9_-]*$/.test(payload)) return { ...out, sm, sv, status: 'bad-alphabet' };
  const paddedBytes = paddedBytesOf(payload.length);
  if (paddedBytes === null) return { ...out, sm, sv, status: 'bad-length' };
  if (sm > SYNC_FORMAT_MAJOR) return { ...out, sm, sv, paddedBytes, status: 'newer-format' };
  // Décodage strict : bits de fin nuls (2 caractères restants : 4 bits ; 3 caractères : 2 bits).
  const rest = payload.length % 4;
  const last = B64.indexOf(payload[payload.length - 1]);
  if ((rest === 2 && (last & 0x0f) !== 0) || (rest === 3 && (last & 0x03) !== 0)) return { ...out, sm, sv, paddedBytes, status: 'bad-base64' };
  return { ...out, sm, sv, paddedBytes };
}

function countNul(bytes, from, to) {
  let n = 0;
  for (let i = from; i < to; i += 1) if (bytes[i] === 0) n += 1;
  return n;
}

/** Analyse des octets d'un segment ; `nameNumber` : numéro tiré du nom du fichier. */
export function inspectSegmentBytes(bytes, nameNumber) {
  const report = {
    tool: 'inspect-segment',
    readOnly: true,
    fileBytes: bytes.length,
    nameNumber,
    header: { status: 'bad', bytes: 0, kind: null, n: null, matchesName: null },
    records: [],
    completeRecords: 0,
    framedRecords: 0,
    firstUnframed: null,
    stop: { offset: 0, reason: 'header-invalid', tailBytes: 0, tailNulBytes: 0 },
    nulBytes: countNul(bytes, 0, bytes.length),
    longestNulRun: null,
  };
  let run = null;
  for (let i = 0, start = -1; i <= bytes.length; i += 1) {
    if (i < bytes.length && bytes[i] === 0) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      if (run === null || i - start > run.length) run = { offset: start, length: i - start };
      start = -1;
    }
  }
  report.longestNulRun = run;
  // `parse_file` : en-tête cherché dans les 1 025 premiers octets.
  const window = bytes.subarray(0, Math.min(bytes.length, MAX_HEADER_BYTES + 1));
  const end = window.indexOf(0x0a);
  if (end < 0) {
    const partial = bytes.length <= MAX_HEADER_BYTES;
    report.header.status = partial ? 'partial' : 'bad';
    report.header.bytes = bytes.length;
    report.stop = { offset: 0, reason: partial ? 'header-incomplete' : 'header-invalid', tailBytes: bytes.length, tailNulBytes: report.nulBytes };
    return report;
  }
  const header = parseHeader(bytes.subarray(0, end));
  report.header.bytes = end;
  if (header === null) {
    report.stop = { offset: 0, reason: 'header-invalid', tailBytes: bytes.length, tailNulBytes: report.nulBytes };
    return report;
  }
  report.header = { status: 'ok', bytes: end, kind: header.kind, n: header.n, matchesName: header.kind === 'journal' && header.n === nameNumber };
  let offset = end + 1;
  for (;;) {
    const nl = bytes.indexOf(0x0a, offset);
    if (nl < 0) break;
    const line = bytes.subarray(offset, nl);
    const seen = inspectLine(line);
    const index = report.records.length;
    report.records.push({ index, offset, length: line.length, status: seen.status, sm: seen.sm, sv: seen.sv, paddedBytes: seen.paddedBytes, nulBytes: countNul(bytes, offset, nl) });
    if (seen.status === 'ok') report.framedRecords += 1;
    else if (report.firstUnframed === null) report.firstUnframed = index;
    offset = nl + 1;
  }
  report.completeRecords = report.records.length;
  const tail = bytes.length - offset;
  report.stop = { offset, reason: tail > 0 ? 'partial-line' : 'end-of-file', tailBytes: tail, tailNulBytes: countNul(bytes, offset, bytes.length) };
  return report;
}

export function isHealthy(report) {
  return report.header.status === 'ok' && report.header.matchesName === true && report.firstUnframed === null && report.stop.reason === 'end-of-file';
}

function formatText(r) {
  const out = ['inspect-segment (lecture seule, aucun déchiffrement)', `fichier : ${r.fileBytes} octets ; numéro du nom : ${r.nameNumber}`];
  out.push(r.header.status === 'ok'
    ? `en-tête : ok, ${r.header.bytes} octets, genre ${r.header.kind}, numéro ${r.header.n}${r.header.matchesName ? '' : ' (différent du nom ou genre autre que journal)'}`
    : `en-tête : ${r.header.status}, ${r.header.bytes} octets`);
  out.push(`enregistrements complets : ${r.completeRecords} ; cadrés : ${r.framedRecords} ; premier mal cadré : ${r.firstUnframed ?? 'aucun'}`);
  for (const x of r.records) {
    const versions = x.sm === null ? '' : ` sm ${x.sm} sv ${x.sv}`;
    const padded = x.paddedBytes === null ? '' : ` bourré ${x.paddedBytes}`;
    const nul = x.nulBytes > 0 ? ` nuls ${x.nulBytes}` : '';
    out.push(`#${x.index} pos ${x.offset} long ${x.length}${versions}${padded}${nul} ${x.status}`);
  }
  out.push(`arrêt : pos ${r.stop.offset}, ${r.stop.reason}, ${r.stop.tailBytes} octets après le dernier saut de ligne (dont ${r.stop.tailNulBytes} nuls)`);
  out.push(`octets nuls dans le fichier : ${r.nulBytes}${r.longestNulRun ? ` ; plus longue suite : pos ${r.longestNulRun.offset}, ${r.longestNulRun.length} octets` : ''}`);
  out.push(`verdict : ${isHealthy(r) ? 'segment sain' : 'anomalie'}`);
  return out.join('\n');
}

function refuse(message) {
  process.stderr.write(`inspect-segment : ${message}\n`);
  return 2;
}

/** Lecture seule ('r'), bornée, par blocs. */
function readOnly(path) {
  const fd = openSync(path, 'r');
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) return { error: 'pas un fichier ordinaire' };
    if (st.size > MAX_TOOL_BYTES) return { error: 'fichier de plus de 64 Mio refusé' };
    const bytes = Buffer.alloc(st.size);
    let got = 0;
    while (got < st.size) {
      const n = readSync(fd, bytes, got, st.size - got, got);
      if (n === 0) break;
      got += n;
    }
    return { bytes: bytes.subarray(0, got) };
  } finally {
    closeSync(fd);
  }
}

export function main(argv) {
  const args = argv.filter((a) => a !== '--json');
  const json = args.length !== argv.length;
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`${HELP}\n`);
    return 0;
  }
  if (args.length !== 1) return refuse('un seul argument attendu, le chemin d’un fichier j-XXXXXXXX.spj (--help)');
  const path = args[0];
  const name = NAME.exec(basename(path));
  let st;
  try {
    st = statSync(path);
  } catch {
    return refuse('fichier introuvable');
  }
  if (st.isDirectory()) return refuse('dossier refusé : donner le chemin d’un fichier j-XXXXXXXX.spj');
  if (name === null || Number(name[1]) < 1) return refuse('nom refusé : seul un segment j-XXXXXXXX.spj est inspecté');
  let read;
  try {
    read = readOnly(path);
  } catch {
    return refuse('lecture impossible');
  }
  if (read.error) return refuse(read.error);
  const report = inspectSegmentBytes(read.bytes, Number(name[1]));
  process.stdout.write(`${json ? JSON.stringify(report) : formatText(report)}\n`);
  return isHealthy(report) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
