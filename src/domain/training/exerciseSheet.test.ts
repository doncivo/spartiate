import { describe, expect, it } from 'vitest';
import type { IsoDateTime } from '../types';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { analyzeHistory, current1rmFromSessions } from './estimate1rm';
import { sheetRecord, sheetStats, TREND_DAYS } from './exerciseSheet';
import type { ExerciseSession, HistorySet } from './types';

/**
 * ERGO-02b (critère 2, revue d'ERGO-02 point 4) : chiffres de la fiche exercice, règles pures du domaine (l'écran ExerciseSheetStats les
 * importe, comportement identique à ERGO-02). Record : charge la plus lourde d'une série de travail validée, puis le plus de répétitions à
 * cette charge ; à égalité, la séance la plus ancienne l'a établi ; échauffement, série non validée, charge nulle ou absente : jamais un record.
 * Données SYNTHÉTIQUES.
 */
const LOAD = { metric: 'load-reps', bodyweightFraction: null } as const;
const day = (n: number): IsoDateTime => `2026-10-${String(n).padStart(2, '0')}T18:00:00.000Z` as IsoDateTime;
const NOW = day(31);
const set = (position: number, loadKg: number | null, reps: number | null, over: Partial<HistorySet> = {}): HistorySet => ({ position, setKind: 'work', done: true, reps, loadKg, rir: null, ...over });
const session = (n: number, sets: readonly HistorySet[], over: Partial<ExerciseSession> = {}): ExerciseSession => ({ workoutId: `w${String(n)}`, endedAt: day(n), difficulty: null, sets, ...over });
const straight = (n: number, loadKg: number, reps: readonly number[]): ExerciseSession => session(n, reps.map((r, i) => set(i + 1, loadKg, r)));

describe('record de la fiche (sheetRecord)', () => {
  it('aucune séance : null', () => {
    expect(sheetRecord([])).toBeNull();
  });

  it('charge la plus lourde l’emporte sur plus de répétitions à une charge moindre', () => {
    expect(sheetRecord([straight(10, 60, [12, 12, 12]), straight(12, 62.5, [6, 5, 5])])).toEqual({ loadKg: 62.5, reps: 6, endedAt: day(12) });
  });

  it('à charge égale : le plus de répétitions ; à égalité, la séance la plus ancienne l’a établi (ordre reçu indifférent)', () => {
    const a = straight(10, 60, [8, 8, 7]);
    const b = straight(14, 60, [9, 8, 8]);
    const c = straight(20, 60, [9, 9, 9]);
    expect(sheetRecord([a, b])).toEqual({ loadKg: 60, reps: 9, endedAt: day(14) });
    expect(sheetRecord([c, b, a])).toEqual({ loadKg: 60, reps: 9, endedAt: day(14) });
  });

  it('échauffement, série non validée, répétitions absentes, charge nulle ou absente : ignorés', () => {
    const history = [
      session(10, [
        set(1, 100, 5, { setKind: 'warmup' }),
        set(2, 90, 5, { done: false }),
        set(3, 80, null),
        set(4, 0, 20),
        set(5, null, 15),
        set(6, 50, 10),
      ]),
    ];
    expect(sheetRecord(history)).toEqual({ loadKg: 50, reps: 10, endedAt: day(10) });
    expect(sheetRecord([session(11, [set(1, 0, 20), set(2, null, 15)])])).toBeNull();
  });

  it('sheetStats rend le même record', () => {
    const history = [straight(10, 60, [8, 8, 8]), straight(14, 62.5, [8, 7, 6])];
    expect(sheetStats(history, LOAD, NOW).record).toEqual(sheetRecord(history));
  });
});

describe('séances de la fiche (sheetStats.sessions)', () => {
  it('plus récente d’abord ; séries de travail validées groupées par charge consécutive, dans l’ordre des séries ; séance sans travail validé absente', () => {
    const history = [
      session(10, [set(3, 65, 7), set(1, 67.5, 8), set(2, 67.5, 8), set(4, 67.5, 6), set(0, 40, 10, { setKind: 'warmup' })], { difficulty: 'hard' }),
      session(12, [set(1, 60, 8, { done: false })]),
      session(14, [set(1, null, 12), set(2, null, 10)], { deload: true }),
    ];
    expect(sheetStats(history, LOAD, NOW).sessions).toEqual([
      { workoutId: 'w14', endedAt: day(14), difficulty: null, deload: true, groups: [{ loadKg: null, reps: [12, 10] }] },
      {
        workoutId: 'w10',
        endedAt: day(10),
        difficulty: 'hard',
        deload: false,
        groups: [
          { loadKg: 67.5, reps: [8, 8] },
          { loadKg: 65, reps: [7] },
          { loadKg: 67.5, reps: [6] },
        ],
      },
    ]);
  });
});

describe('1RM estimé et 8 semaines de la fiche', () => {
  it('raisons d’absence : métrique sans charge, poids du corps, aucun historique', () => {
    expect(sheetStats([], { metric: 'time', bodyweightFraction: null }, NOW).oneRm).toEqual({ kind: 'none', reason: 'notLoad' });
    expect(sheetStats([], { metric: 'load-reps', bodyweightFraction: 1 }, NOW).oneRm).toEqual({ kind: 'none', reason: 'bodyweight' });
    expect(sheetStats([], LOAD, NOW)).toEqual({ oneRm: { kind: 'none', reason: 'noHistory' }, record: null, trend: null, sessions: [] });
  });

  it('historique sans séance valide : noValid, aucune évolution', () => {
    const stats = sheetStats([session(10, [set(1, 60, 8, { done: false })])], LOAD, NOW);
    expect(stats.oneRm).toEqual({ kind: 'none', reason: 'noValid' });
    expect(stats.trend).toBeNull();
  });

  it('1RM et nombre de séances : ceux du moteur (analyzeHistory, current1rmFromSessions) ; une seule séance : pas d’évolution', () => {
    const history = [straight(20, 60, [8, 8, 8])];
    const { estimates } = analyzeHistory(history, DEFAULT_PROGRESSION_CONFIG);
    const stats = sheetStats(history, LOAD, NOW);
    expect(stats.oneRm).toMatchObject({ kind: 'value', kg: current1rmFromSessions(estimates, DEFAULT_PROGRESSION_CONFIG), sessions: 1 });
    expect(stats.trend).toBeNull();
  });

  it(`évolution : séances valides des ${String(TREND_DAYS)} derniers jours, de la plus ancienne à la plus récente ; écart dernière − première`, () => {
    const old = straight(1, 40, [8, 8, 8]);
    const history = [straight(28, 62.5, [8, 8, 8]), old, straight(20, 60, [8, 8, 8])];
    const late = (day(1).replace('2026-10', '2026-12') as IsoDateTime);
    const stats = sheetStats(history, LOAD, late);
    const points = analyzeHistory(history, DEFAULT_PROGRESSION_CONFIG)
      .estimates.filter((e) => Date.parse(e.endedAt) >= Date.parse(late) - TREND_DAYS * 86_400_000)
      .map((e) => ({ endedAt: e.endedAt, kg: e.e1rmKg }))
      .reverse();
    const values = points.map((p) => p.kg);
    expect(values).toHaveLength(2);
    // SEANCE-0307 (§ 14.2 a) : chaque valeur porte la fin de sa séance (axe du temps du graphique).
    expect(stats.trend).toEqual({ values, points, deltaKg: (values[1] as number) - (values[0] as number) });
    expect((stats.trend?.deltaKg ?? 0) > 0).toBe(true);
  });
});

/**
 * MAX-0340, Q-165 C (D-1343, Ali le 18/12) : la fiche borne l'AMRAP de la séance effort maximal à ± `maxGainPerSession` du 1RM d'avant,
 * exactement comme le recalage (`anchorOf`) : un seul 1RM partout. Exemple de Q-165 : 1RM 100 (75 kg × 10), AMRAP 85 kg × 10 (Epley 113,3) :
 * la phrase de la semaine 1 dit « 1RM 110 kg », la fiche affiche 110 (et non 107, moyenne avec l'AMRAP brut). Données SYNTHÉTIQUES.
 */
describe('1RM de la fiche après une séance effort maximal (Q-165 C, D-1343)', () => {
  const base = [straight(10, 75, [10, 10, 10]), straight(12, 75, [10, 10, 10]), straight(14, 75, [10, 10, 10])];
  const amrap = (n: number, loadKg: number, reps: number): ExerciseSession => session(n, [set(1, 40, 5, { setKind: 'warmup' }), set(2, loadKg, reps)], { maxEffort: true });
  const kgOf = (history: readonly ExerciseSession[]): number | null => {
    const oneRm = sheetStats(history, LOAD, NOW).oneRm;
    return oneRm.kind === 'value' ? oneRm.kg : null;
  };

  it('AMRAP au-dessus du plafond : la fiche affiche le 1RM recalé (110), celui de la phrase de la semaine 1', () => {
    expect(kgOf([...base, amrap(20, 85, 10)])).toBeCloseTo(110, 6);
  });

  it('AMRAP sous le plancher : la fiche affiche le 1RM recalé vers le bas (90)', () => {
    expect(kgOf([...base, amrap(20, 60, 5)])).toBeCloseTo(90, 6);
  });

  it('AMRAP dans la bande : le 1RM recalé est l’Epley de l’AMRAP (90 kg × 5 : 105), sans moyenne', () => {
    expect(kgOf([...base, amrap(20, 90, 5)])).toBeCloseTo(105, 6);
  });

  it('séance ordinaire après : moyenne du moteur avec l’AMRAP borné (110), jamais l’AMRAP brut (113,3)', () => {
    const history = [...base, amrap(20, 85, 10), straight(22, 75, [10, 10, 10])];
    expect(kgOf(history)).toBeCloseTo((100 + 0.6 * 110 + 0.3 * 100) / 1.9, 6);
  });

  it('courbe des 8 semaines : le point de la séance effort maximal est le 1RM recalé', () => {
    const trend = sheetStats([...base, amrap(20, 85, 10)], LOAD, NOW).trend;
    expect(trend?.points.at(-1)?.kg).toBeCloseTo(110, 6);
  });

  it('aucun 1RM d’avant (première séance) : rien à borner, l’Epley de l’AMRAP est lu tel quel', () => {
    expect(kgOf([amrap(20, 85, 10)])).toBeCloseTo(85 * (1 + 10 / 30), 6);
  });
});
