import { describe, expect, it } from 'vitest';
import { isStaleSession, lastActivityMs, sessionClockMs, staleCloseAt, STALE_SESSION_MS } from './staleSession';

/**
 * FIX-0320a (BL-192, D-1014) : séance « restée ouverte ». Dernière activité = début ou dernière série validée ; restée ouverte au-delà de 24 h
 * (strictement). Horloge toujours injectée (`nowMs`) : le module n'appelle jamais `Date.now()`.
 */

const H = 3_600_000;
const START = '2026-12-03T17:00:00.000Z'; // jeudi
const START_MS = Date.parse(START);
const set = (doneAt: string | null, over: { deletedAt?: string | null; done?: boolean } = {}) => ({ done: doneAt !== null, doneAt, deletedAt: null, ...over });
const session = (sets: ReturnType<typeof set>[] = [], over: Record<string, unknown> = {}) => ({ startedAt: START, endedAt: null, sets, ...over });

describe('isStaleSession (D-1014)', () => {
  it('seuil de 24 h', () => {
    expect(STALE_SESSION_MS).toBe(24 * H);
  });

  it('24 h pile après le début : pas encore restée ouverte', () => {
    expect(isStaleSession(session(), START_MS + 24 * H)).toBe(false);
  });

  it('24 h + 1 ms après le début, aucune série : restée ouverte', () => {
    expect(isStaleSession(session(), START_MS + 24 * H + 1)).toBe(true);
  });

  it('séance ancienne mais série validée récente : pas restée ouverte', () => {
    const recent = new Date(START_MS + 100 * H).toISOString();
    const w = session([set(new Date(START_MS + H).toISOString()), set(recent)]);
    expect(lastActivityMs(w)).toBe(START_MS + 100 * H);
    expect(isStaleSession(w, START_MS + 110 * H)).toBe(false);
    expect(isStaleSession(w, START_MS + 124 * H + 1)).toBe(true);
  });

  it('séries non validées ou supprimées ignorées', () => {
    const late = new Date(START_MS + 50 * H).toISOString();
    const w = session([set(late, { done: false }), set(late, { deletedAt: late })]);
    expect(lastActivityMs(w)).toBe(START_MS);
    expect(isStaleSession(w, START_MS + 51 * H)).toBe(true);
  });

  it('séance close : jamais « restée ouverte »', () => {
    expect(isStaleSession(session([], { endedAt: new Date(START_MS + H).toISOString() }), START_MS + 400 * H)).toBe(false);
  });

  it('début illisible et aucune série : aucune activité, jamais restée ouverte', () => {
    const w = session([], { startedAt: 'illisible' });
    expect(lastActivityMs(w)).toBeNull();
    expect(isStaleSession(w, START_MS + 400 * H)).toBe(false);
  });

  it('horloge injectée : même entrée, même sortie (aucune lecture de l’heure système)', () => {
    const w = session();
    expect(isStaleSession(w, START_MS + H)).toBe(false);
    expect(isStaleSession(w, START_MS + H)).toBe(false);
    expect(isStaleSession(w, START_MS + 25 * H)).toBe(true);
  });
});

describe('staleCloseAt : clôture à l’heure de la dernière activité', () => {
  it('début si aucune série validée', () => {
    expect(staleCloseAt(session())).toBe(START);
  });
  it('dernière série validée sinon', () => {
    const last = new Date(START_MS + 2 * H).toISOString();
    expect(staleCloseAt(session([set(new Date(START_MS + H).toISOString()), set(last)]))).toBe(last);
  });
  it('aucune activité lisible : null', () => {
    expect(staleCloseAt(session([], { startedAt: 'illisible' }))).toBeNull();
  });
});

describe('sessionClockMs : chrono borné', () => {
  it('séance récente : durée jusqu’à maintenant, pauses retirées', () => {
    expect(sessionClockMs(session(), START_MS + 30 * 60_000)).toEqual({ ms: 30 * 60_000, overCap: false });
    expect(sessionClockMs(session([], { pausedMs: 10 * 60_000 }), START_MS + 30 * 60_000)).toEqual({ ms: 20 * 60_000, overCap: false });
  });

  it('séance restée ouverte : le chrono s’arrête à la dernière activité', () => {
    const w = session([set(new Date(START_MS + 45 * 60_000).toISOString())]);
    expect(sessionClockMs(w, START_MS + 400 * H)).toEqual({ ms: 45 * 60_000, overCap: false });
    // Sans série : arrêté au début.
    expect(sessionClockMs(session(), START_MS + 400 * H)).toEqual({ ms: 0, overCap: false });
  });

  it('jamais plus de 24 h affichées', () => {
    // Dernière série 30 h après le début, il y a une heure : séance pas restée ouverte, mais durée bornée.
    const w = session([set(new Date(START_MS + 30 * H).toISOString())]);
    expect(sessionClockMs(w, START_MS + 31 * H)).toEqual({ ms: STALE_SESSION_MS, overCap: true });
    expect(sessionClockMs(session(), START_MS + 24 * H)).toEqual({ ms: STALE_SESSION_MS, overCap: false });
  });

  it('début illisible : null', () => {
    expect(sessionClockMs(session([], { startedAt: 'illisible' }), START_MS)).toBeNull();
  });
});
