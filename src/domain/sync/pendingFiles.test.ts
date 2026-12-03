import { describe, expect, it } from 'vitest';
import { awaitedKind, pendingFileCount, summarizeAwaited } from './pendingFiles';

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
