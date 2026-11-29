import { describe, expect, it } from 'vitest';
import { parseNotificationLedger } from './notificationLedger';

const entry = { n: 70_000, sid: 'task:a', at: 1_800_000_000_000, h: '0000abcd', kind: 'task' };

describe('parseNotificationLedger (N-01 critère 6)', () => {
  it('jamais écrit : manquant (installation neuve, rien à reconstruire)', () => {
    expect(parseNotificationLedger(null)).toEqual({ state: 'missing' });
    expect(parseNotificationLedger(undefined)).toEqual({ state: 'missing' });
  });

  it('valide : version 1, fuseau, entrées, fin de Focus', () => {
    const read = parseNotificationLedger({ v: 1, zone: 'Europe/Paris', entries: [entry], focusEnd: { sessionId: 's1', at: 5 } });
    expect(read.state).toBe('valid');
    if (read.state === 'valid') {
      expect(read.ledger.entries).toEqual([entry]);
      expect(read.ledger.focusEnd).toEqual({ sessionId: 's1', at: 5 });
    }
    expect(parseNotificationLedger({ v: 1, zone: null, entries: [], focusEnd: null }).state).toBe('valid');
  });

  it.each([
    ['version inconnue', { v: 2, zone: null, entries: [], focusEnd: null }],
    ['pas un objet', 'x'],
    ['fuseau de type faux', { v: 1, zone: 3, entries: [], focusEnd: null }],
    ['entrées absentes', { v: 1, zone: null, focusEnd: null }],
    ['identifiant numérique réservé (1)', { v: 1, zone: null, entries: [{ ...entry, n: 1 }], focusEnd: null }],
    ['nature inconnue', { v: 1, zone: null, entries: [{ ...entry, kind: 'autre' }], focusEnd: null }],
    ['instant non fini', { v: 1, zone: null, entries: [{ ...entry, at: Number.NaN }], focusEnd: null }],
    ['identifiant stable en double', { v: 1, zone: null, entries: [entry, { ...entry, n: 70_001 }], focusEnd: null }],
    ['identifiant numérique en double', { v: 1, zone: null, entries: [entry, { ...entry, sid: 'task:b' }], focusEnd: null }],
    ['fin de Focus fausse', { v: 1, zone: null, entries: [], focusEnd: { sessionId: 3, at: 1 } }],
    ['fin de Focus absente', { v: 1, zone: null, entries: [] }],
  ])('illisible : %s', (_name, raw) => {
    expect(parseNotificationLedger(raw)).toEqual({ state: 'unreadable' });
  });
});
