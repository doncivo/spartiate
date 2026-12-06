import { describe, expect, it } from 'vitest';
import { awaitedFileFields, awaitedKind, pendingFileCount, summarizeAwaited } from './pendingFiles';

it.each([
  [[], 0],
  [['a/e'], 1],
  [['a/e', 'a/e/j-1.spj'], 1],
  [['a/e', 'a/e/j-1.spj', 'a/e/j-2.spj'], 2],
  [['a/e', 'a/e/j-1.spj', 'b/e'], 2],
  [['a/e/j-1.spj', 'a/e/j-1.spj'], 1],
  [['a/e', 'a/epoch/j-1.spj'], 2],
] as const)('compte les attentes distinctes : %j', (paths, expected) => {
  expect(pendingFileCount(paths)).toBe(expected);
});

describe('summarizeAwaited (SYNC-0315b)', () => {
  const E = 'e0001-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  it('aucun fichier : null', () => {
    expect(summarizeAwaited([], new Map())).toBeNull();
  });
  it('premier nom, type et cause ; le marqueur d’époque cède à ses fichiers détaillés', () => {
    const why = new Map([[`bbbbbbbb/${E}/j-00000042.spj`, 'short']]);
    expect(summarizeAwaited([`bbbbbbbb/${E}`, `bbbbbbbb/${E}/j-00000042.spj`], why)).toEqual({ files: 1, file: `bbbbbbbb/${E}/j-00000042.spj`, kind: 'segment', why: 'short' });
  });
  it.each([
    [`bbbbbbbb/${E}`, 'epoch'],
    ['bbbbbbbb/state.spx', 'state'],
    ['bbbbbbbb/state.next.spx', 'state-next'],
    [`bbbbbbbb/${E}/s-00000003.sps`, 'snapshot'],
    [`bbbbbbbb/${E}/snapshot`, 'snapshot'],
    [`bbbbbbbb/${E}/j-00000001.spj`, 'segment'],
  ] as const)('%s : %s', (path, kind) => {
    expect(awaitedKind(path)).toBe(kind);
    expect(summarizeAwaited([path], new Map())?.why).toBe('unknown');
  });
});

// SYNC-0316 (constat d'Ali du 06/12) : le nom technique `<appareil 8>/<époque>/<fichier>` est masqué entier par le journal (chemin, jeton de
// 24 caractères dans l'époque) ; il est journalisé en champs courts, aucun ne contient `/` ni une suite de 24 caractères.
describe('awaitedFileFields : champs courts du fichier attendu', () => {
  const epoch = 'e0001-8597dd67-3c2b-4a1d-9e8f-0123456789ab';
  it.each([
    [`1a2b3c4d/${epoch}/j-00000012.spj`, { from: '1a2b3c4d', epoch: 'e0001-8597dd67', name: 'j-00000012.spj' }],
    [`1a2b3c4d/${epoch}/s-00000003.sps`, { from: '1a2b3c4d', epoch: 'e0001-8597dd67', name: 's-00000003.sps' }],
    [`1a2b3c4d/${epoch}/snapshot`, { from: '1a2b3c4d', epoch: 'e0001-8597dd67', name: 'snapshot' }],
    [`1a2b3c4d/${epoch}`, { from: '1a2b3c4d', epoch: 'e0001-8597dd67' }],
    ['1a2b3c4d/state.spx', { from: '1a2b3c4d', name: 'state.spx' }],
    ['1a2b3c4d/state.next.spx', { from: '1a2b3c4d', name: 'state.next.spx' }],
    ['1a2b3c4d/state 2.spx', { from: '1a2b3c4d', name: 'other' }],
    [`1a2b3c4d/${epoch}/C:\\x\\secret.txt`, { from: '1a2b3c4d', epoch: 'e0001-8597dd67', name: 'other' }],
    ['../x/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { from: 'other', epoch: 'other', name: 'other' }],
  ] as const)('%s', (path, fields) => {
    expect(awaitedFileFields(path)).toEqual(fields);
    for (const value of Object.values(awaitedFileFields(path))) {
      expect(value).not.toMatch(/[/\\ ]/);
      expect(value).not.toMatch(/[A-Za-z0-9+/=_.-]{24,}/);
    }
  });
});
