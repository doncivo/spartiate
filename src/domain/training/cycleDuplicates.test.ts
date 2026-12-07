import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { compareCycleRecency, duplicateCycleChoices, type ActiveCycleRef } from './cycleDuplicates';

/**
 * FIX-0320c (BL-194, D-1016, D-1010) : plusieurs cycles actifs (commencés sur deux appareils). Règle pure du choix proposé en question
 * fermée : A garde le cycle suivi (début le plus récent, puis création la plus récente, puis identifiant), B garde l'autre ; le cycle
 * écarté est clos à la date de début du cycle gardé, ou au jour même si le cycle gardé commence dans le futur (jamais une date future).
 */

const d = (s: string): LocalDate => s as LocalDate;
const TODAY = d('2026-12-07');
const A = '6d3c2b1a-0000-4000-8000-00000000000a';
const B = '6d3c2b1a-0000-4000-8000-00000000000b';
const C = '6d3c2b1a-0000-4000-8000-00000000000c';
const ref = (id: string, startDate: string, createdAt = '2026-11-01T08:00:00.000Z', status: ActiveCycleRef['status'] = 'active'): ActiveCycleRef => ({
  id,
  startDate: d(startDate),
  createdAt,
  status,
});

describe('duplicateCycleChoices (FIX-0320c, D-1016)', () => {
  it('moins de deux cycles actifs : aucune question', () => {
    expect(duplicateCycleChoices([], TODAY)).toBeNull();
    expect(duplicateCycleChoices([ref(A, '2026-11-30')], TODAY)).toBeNull();
    // Un cycle clos ne compte pas.
    expect(duplicateCycleChoices([ref(A, '2026-11-30'), ref(B, '2026-11-02', undefined, 'completed')], TODAY)).toBeNull();
  });

  it('deux cycles, débuts différents : A garde le plus récent et clôt l’autre à son début ; B garde l’autre et clôt le plus récent au début de l’autre', () => {
    const choices = duplicateCycleChoices([ref(B, '2026-11-02'), ref(A, '2026-11-30')], TODAY);
    expect(choices).toEqual({
      count: 2,
      a: { keep: ref(A, '2026-11-30'), closeIds: [B], closedOn: '2026-11-30', closedToday: false },
      b: { keep: ref(B, '2026-11-02'), closeIds: [A], closedOn: '2026-11-02', closedToday: false },
    });
  });

  it('même date de début : départage par la création la plus récente, puis par l’identifiant (ordre du cycle suivi) ; ordre d’entrée indifférent', () => {
    const older = ref(B, '2026-11-30', '2026-11-30T07:00:00.000Z');
    const newer = ref(A, '2026-11-30', '2026-11-30T09:00:00.000Z');
    const one = duplicateCycleChoices([older, newer], TODAY);
    const two = duplicateCycleChoices([newer, older], TODAY);
    expect(one).toEqual(two);
    expect(one?.a.keep.id).toBe(A);
    expect(one?.b.keep.id).toBe(B);
    expect(one?.a.closedOn).toBe('2026-11-30');
    // Création identique : identifiant décroissant (C > A).
    const same = duplicateCycleChoices([ref(A, '2026-11-30'), ref(C, '2026-11-30')], TODAY);
    expect(same?.a.keep.id).toBe(C);
    expect(same?.b.keep.id).toBe(A);
  });

  it('D-1010 : cycle gardé qui commence dans le futur : l’autre est clos à la date du jour, jamais à une date future', () => {
    const choices = duplicateCycleChoices([ref(B, '2026-11-02'), ref(A, '2026-12-14')], TODAY);
    expect(choices?.a).toEqual({ keep: ref(A, '2026-12-14'), closeIds: [B], closedOn: TODAY, closedToday: true });
    expect(choices?.b).toEqual({ keep: ref(B, '2026-11-02'), closeIds: [A], closedOn: '2026-11-02', closedToday: false });
    // Le cycle gardé commence aujourd'hui : clôture au même jour, dite comme « à cette date ».
    expect(duplicateCycleChoices([ref(B, '2026-11-02'), ref(A, TODAY)], TODAY)?.a).toMatchObject({ closedOn: TODAY, closedToday: false });
  });

  it('trois cycles : A garde le suivi et clôt les deux autres ; B garde le suivant et clôt tous les autres', () => {
    const choices = duplicateCycleChoices([ref(C, '2026-11-16'), ref(A, '2026-11-30'), ref(B, '2026-11-02')], TODAY);
    expect(choices?.count).toBe(3);
    expect(choices?.a).toMatchObject({ keep: { id: A }, closeIds: [C, B], closedOn: '2026-11-30' });
    expect(choices?.b).toMatchObject({ keep: { id: C }, closeIds: [A, B], closedOn: '2026-11-16' });
  });

  it('jour illisible : aucune question (jamais une clôture à une date inconnue)', () => {
    expect(duplicateCycleChoices([ref(A, '2026-11-30'), ref(B, '2026-11-02')], d('07/12/2026'))).toBeNull();
  });

  it('compareCycleRecency : ordre du cycle suivi (début, création, identifiant décroissants), total et déterministe', () => {
    const list = [ref(B, '2026-11-02'), ref(A, '2026-11-30', '2026-11-30T07:00:00.000Z'), ref(C, '2026-11-30', '2026-11-30T09:00:00.000Z')];
    expect([...list].sort(compareCycleRecency).map((c) => c.id)).toEqual([C, A, B]);
    expect([...list].reverse().sort(compareCycleRecency).map((c) => c.id)).toEqual([C, A, B]);
    const one = ref(B, '2026-11-02');
    expect(compareCycleRecency(one, { ...one })).toBe(0);
  });
});
