import { describe, expect, it } from 'vitest';
import type { IsoDateTime, LocalDate } from '../types';
import { epley } from './estimate1rm';
import { curvePeriodStart, curvePoints, exerciseCurve, inCurvePeriod, type CurveSession, type ExerciseCurve } from './exerciseCurve';
import { recordSetsOf } from './exerciseSheet';
import type { ExerciseSession, HistorySet } from './types';

/**
 * COURBE-0330 (BL-209, D-1025) : courbes d'un exercice (1RM estimé du moteur, meilleure série, volume par séance), records marqués,
 * périodes 3 mois, 6 mois, 1 an, Tout. Décharges et échauffements exclus ; séries retenues = celles du record de la fiche
 * (`recordSetsOf`). Données SYNTHÉTIQUES, valeurs inventées.
 */
const LOAD = { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] } as const;
const TODAY = '2026-12-15' as LocalDate;
const at = (date: string): IsoDateTime => `${date}T18:00:00.000Z` as IsoDateTime;
const dayOf = (iso: IsoDateTime): LocalDate => iso.slice(0, 10) as LocalDate;
const set = (position: number, loadKg: number | null, reps: number | null, over: Partial<HistorySet> = {}): HistorySet => ({ position, setKind: 'work', done: true, reps, loadKg, rir: null, ...over });
const session = (date: string, sets: readonly HistorySet[], over: Partial<ExerciseSession> = {}): ExerciseSession => ({ workoutId: `w-${date}`, endedAt: at(date), difficulty: null, sets, ...over });
const straight = (date: string, loadKg: number, reps: readonly number[], over: Partial<ExerciseSession> = {}): ExerciseSession => session(date, reps.map((r, i) => set(i + 1, loadKg, r)), over);

function sessionsOf(curve: ExerciseCurve): readonly CurveSession[] {
  if (curve.kind !== 'value') throw new Error('courbe attendue');
  return curve.sessions;
}
const curve = (history: readonly ExerciseSession[]): readonly CurveSession[] => sessionsOf(exerciseCurve(history, LOAD, dayOf));
const byId = (sessions: readonly CurveSession[], date: string): CurveSession => {
  const found = sessions.find((s) => s.workoutId === `w-${date}`);
  if (!found) throw new Error(`séance ${date} absente`);
  return found;
};

describe('trois valeurs par séance', () => {
  it('1RM estimé (Epley du moteur), meilleure série (charge × répétitions) et volume ; échauffement exclu des trois', () => {
    const [only] = curve([session('2026-09-01', [set(1, 40, 10, { setKind: 'warmup' }), set(2, 60, 8), set(3, 60, 8), set(4, 62.5, 6)])]);
    expect(only).toMatchObject({ workoutId: 'w-2026-09-01', day: '2026-09-01', excluded: null, records: [] });
    expect(only?.e1rmKg).toBeCloseTo(epley(60, 8), 6);
    expect(only?.bestSet).toEqual({ loadKg: 60, reps: 8, kg: 480 });
    expect(only?.volumeKg).toBe(1335);
  });

  it('volume arrondi au centième (somme de flottants)', () => {
    expect(curve([straight('2026-09-01', 33.3, [1, 1, 1])])[0]?.volumeKg).toBe(99.9);
  });

  it('drop, série non validée et répétitions absentes : hors meilleure série et hors volume', () => {
    const [only] = curve([session('2026-09-01', [set(1, 60, 8), set(2, 50, 12, { setKind: 'drop' }), set(3, 70, 8, { done: false }), set(4, 70, null)])]);
    expect(only?.bestSet).toEqual({ loadKg: 60, reps: 8, kg: 480 });
    expect(only?.volumeKg).toBe(480);
  });

  it('meilleure série à égalité de charge × répétitions : la première par position', () => {
    expect(curve([session('2026-09-01', [set(1, 40, 12), set(2, 60, 8)])])[0]?.bestSet).toEqual({ loadKg: 40, reps: 12, kg: 480 });
  });

  it('séance partielle (moins de la moitié des séries faites) : pas de 1RM (règle du moteur), meilleure série et volume gardés', () => {
    const partial = session('2026-09-01', [set(1, 60, 8), set(2, 60, null, { done: false }), set(3, 60, null, { done: false }), set(4, 60, null, { done: false })]);
    const [only] = curve([partial]);
    expect(only).toMatchObject({ excluded: null, e1rmKg: null, bestSet: { loadKg: 60, reps: 8, kg: 480 }, volumeKg: 480 });
  });

  it('séance aux seuls échauffements : hors courbe, raison « noSet »', () => {
    expect(curve([session('2026-09-01', [set(1, 40, 10, { setKind: 'warmup' })])])[0]).toMatchObject({ excluded: 'noSet', e1rmKg: null, bestSet: null, volumeKg: null, records: [] });
  });

  it('série aberrante non confirmée (> 150 % du 1RM courant) : hors des trois courbes', () => {
    const history = [straight('2026-09-01', 60, [8]), straight('2026-09-08', 60, [8]), straight('2026-09-15', 60, [8]), session('2026-09-22', [set(1, 60, 8), set(2, 200, 5)])];
    const last = byId(curve(history), '2026-09-22');
    expect(last.bestSet).toEqual({ loadKg: 60, reps: 8, kg: 480 });
    expect(last.volumeKg).toBe(480);
    expect(last.e1rmKg).toBeCloseTo(epley(60, 8), 6);
    expect(last.records).toEqual([]);
  });

  it('même fonction que le record de la fiche : volume = somme des séries de `recordSetsOf`, jamais une copie divergente', () => {
    const history = [session('2026-09-01', [set(1, 40, 10, { setKind: 'warmup' }), set(2, 60, 8), set(3, 62.5, 6)]), straight('2026-09-08', 62.5, [8, 7]), session('2026-09-15', [set(1, 60, 8), set(2, 200, 5)])];
    const retained = recordSetsOf(history);
    for (const s of history) {
      const point = byId(curve(history), s.workoutId.slice(2));
      const sets = retained(s);
      expect(point.volumeKg).toBe(Math.round(sets.reduce((sum, x) => sum + x.loadKg * x.reps, 0) * 100) / 100);
      expect(point.bestSet?.kg).toBe(Math.max(...sets.map((x) => x.loadKg * x.reps)));
    }
  });
});

describe('décharge exclue', () => {
  it('séance de décharge : aucun point, raison « deload », jamais une base de record', () => {
    const history = [straight('2026-09-01', 60, [8, 8]), straight('2026-09-05', 100, [8, 8], { deload: true }), straight('2026-09-08', 62.5, [8, 8])];
    const sessions = curve(history);
    expect(byId(sessions, '2026-09-05')).toMatchObject({ excluded: 'deload', e1rmKg: null, bestSet: null, volumeKg: null, records: [] });
    expect(byId(sessions, '2026-09-08').records).toEqual(['e1rm', 'bestSet', 'volume']);
  });
});

describe('records marqués', () => {
  const history = [
    straight('2026-09-01', 60, [8, 8]), // 76 · 480 · 960
    straight('2026-09-08', 62.5, [8, 8]), // 79,2 · 500 · 1000
    straight('2026-09-15', 60, [10]), // 80 · 600 · 600
    straight('2026-09-22', 60, [10, 2]), // 80 · 600 · 720 : égalités, aucune hausse
  ];

  it('première séance jamais record ; ensuite, strictement au-dessus de toutes les séances antérieures, courbe par courbe', () => {
    const sessions = curve(history);
    expect(sessions.map((s) => s.records)).toEqual([[], ['e1rm', 'bestSet', 'volume'], ['e1rm', 'bestSet'], []]);
  });

  it('ordre reçu indifférent : même résultat (chronologique, de la plus ancienne à la plus récente)', () => {
    expect(curve([...history].reverse())).toEqual(curve(history));
    expect(curve(history).map((s) => s.day)).toEqual(['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22']);
  });

  it('points d’une courbe : séances qui ont une valeur, chronologiques, record dit', () => {
    const withDeload = [...history, straight('2026-09-25', 40, [8], { deload: true })];
    expect(curvePoints(curve(withDeload), 'bestSet')).toEqual([
      { workoutId: 'w-2026-09-01', date: '2026-09-01', value: 480, record: false },
      { workoutId: 'w-2026-09-08', date: '2026-09-08', value: 500, record: true },
      { workoutId: 'w-2026-09-15', date: '2026-09-15', value: 600, record: true },
      { workoutId: 'w-2026-09-22', date: '2026-09-22', value: 600, record: false },
    ]);
    expect(curvePoints(curve(withDeload), 'volume').map((p) => p.value)).toEqual([960, 1000, 600, 720]);
    const e1rm = curvePoints(curve(withDeload), 'e1rm');
    expect(e1rm.map((p) => p.record)).toEqual([false, true, true, false]);
    expect(e1rm[1]?.value).toBeCloseTo(epley(62.5, 8), 6);
  });
});

describe('périodes 3 mois, 6 mois, 1 an, Tout', () => {
  it('début de période : même jour, n mois plus tôt ; Tout : aucun début', () => {
    expect(curvePeriodStart('3m', TODAY)).toBe('2026-09-15');
    expect(curvePeriodStart('6m', TODAY)).toBe('2026-06-15');
    expect(curvePeriodStart('1y', TODAY)).toBe('2025-12-15');
    expect(curvePeriodStart('all', TODAY)).toBeNull();
    // Fin de mois bornée (31 mai − 3 mois = 28 février).
    expect(curvePeriodStart('3m', '2027-05-31' as LocalDate)).toBe('2027-02-28');
  });

  it('séances de la période seulement, bornes comprises, jamais après aujourd’hui', () => {
    const sessions = curve([straight('2025-12-14', 50, [8]), straight('2025-12-15', 50, [8]), straight('2026-06-15', 50, [8]), straight('2026-09-14', 50, [8]), straight('2026-09-15', 50, [8]), straight('2026-12-15', 50, [8]), straight('2026-12-16', 50, [8])]);
    const days = (period: Parameters<typeof inCurvePeriod>[1]) => inCurvePeriod(sessions, period, TODAY).map((s) => s.day);
    expect(days('3m')).toEqual(['2026-09-15', '2026-12-15']);
    expect(days('6m')).toEqual(['2026-06-15', '2026-09-14', '2026-09-15', '2026-12-15']);
    expect(days('1y')).toEqual(['2025-12-15', '2026-06-15', '2026-09-14', '2026-09-15', '2026-12-15']);
    expect(days('all')).toEqual(['2025-12-14', '2025-12-15', '2026-06-15', '2026-09-14', '2026-09-15', '2026-12-15']);
  });

  it('records calculés sur tout l’historique : une séance de la période sous un record plus ancien n’est pas un record', () => {
    const sessions = curve([straight('2026-05-01', 90, [5]), straight('2026-06-01', 100, [5]), straight('2026-10-01', 95, [5])]);
    const window = inCurvePeriod(sessions, '3m', TODAY);
    expect(window.map((s) => [s.day, s.records])).toEqual([['2026-10-01', []]]);
    expect(inCurvePeriod(sessions, '1y', TODAY).map((s) => s.records)).toEqual([[], ['e1rm', 'bestSet', 'volume'], []]);
  });
});

describe('exercice sans courbe', () => {
  it('chrono ou distance, assisté, poids du corps : aucune courbe, raison dite (mêmes raisons que le 1RM de la fiche)', () => {
    const history = [straight('2026-09-01', 20, [8])];
    expect(exerciseCurve(history, { metric: 'time', bodyweightFraction: null }, dayOf)).toEqual({ kind: 'none', reason: 'notLoad' });
    expect(exerciseCurve(history, { metric: 'load-reps', bodyweightFraction: null, equipment: ['assisted-pull-up-machine'] }, dayOf)).toEqual({ kind: 'none', reason: 'assisted' });
    expect(exerciseCurve(history, { metric: 'load-reps', bodyweightFraction: 1 }, dayOf)).toEqual({ kind: 'none', reason: 'bodyweight' });
  });

  it('aucun historique : courbe vide, jamais une valeur inventée', () => {
    expect(exerciseCurve([], LOAD, dayOf)).toEqual({ kind: 'value', sessions: [], metrics: ['e1rm', 'bestSet', 'volume'], baseKg: null });
  });
});
