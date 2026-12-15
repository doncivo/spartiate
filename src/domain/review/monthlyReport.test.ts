import { describe, expect, it } from 'vitest';
import type { MuscleWeight } from '../training/types';
import type { ExerciseSession } from '../training/types';
import { session } from '../../../tests/fixtures/training/progression';
import type { IsoDateTime, LocalDate } from '../types';
import { defaultReportMonth, isReportMonth, monthBounds, monthlyReport, reportMonths, type MonthlyReportInput } from './monthlyReport';

/** PDF-0330 (BL-210, D-1101) : modèle du bilan mensuel. Valeurs inventées uniquement. */

const D = (s: string): LocalDate => s as LocalDate;
const TODAY = D('2026-12-15');

const at = (endedAt: string, loadKg: number, reps: number): ExerciseSession => session(0, loadKg, [reps], { endedAt: endedAt as IsoDateTime });

const MUSCLES: Readonly<Record<string, readonly MuscleWeight[]>> = {
  'bench-press-barbell': [
    { id: 'chest', weight: 1 },
    { id: 'triceps', weight: 0.5 },
  ],
};

const empty = (over: Partial<MonthlyReportInput> = {}): MonthlyReportInput => ({
  month: '2026-11',
  today: TODAY,
  firstWeekday: 'monday',
  weighIns: [],
  bodySamples: [],
  heightCm: null,
  strength: { sex: null, lifts: [], exercises: [] },
  endExclusiveMs: Date.parse('2026-12-01T00:00:00.000Z'),
  sessionDays: [],
  target: null,
  pauses: [],
  workouts: [],
  musclesOf: (id) => MUSCLES[id] ?? null,
  records: [],
  nutritionDays: [],
  recoveryDays: [],
  ...over,
});

describe('mois proposés et bornes', () => {
  it('Given le 15/12/2026, Then 12 mois du plus récent au plus ancien, défaut novembre', () => {
    const months = reportMonths(TODAY);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-12');
    expect(months[1]).toBe('2026-11');
    expect(months[11]).toBe('2026-01');
    expect(defaultReportMonth(TODAY)).toBe('2026-11');
    expect(reportMonths(D('2026-01-10'), 3)).toEqual(['2026-01', '2025-12', '2025-11']);
    expect(defaultReportMonth(D('2026-01-10'))).toBe('2025-12');
  });

  it('Given un mois passé, Then du 1er au dernier jour ; Given le mois en cours, Then arrêté à aujourd’hui', () => {
    expect(monthBounds('2026-11', TODAY)).toEqual({ month: '2026-11', start: '2026-11-01', end: '2026-11-30', partial: false });
    expect(monthBounds('2024-02', TODAY).end).toBe('2024-02-29');
    expect(monthBounds('2026-12', TODAY)).toEqual({ month: '2026-12', start: '2026-12-01', end: '2026-12-15', partial: true });
    expect(isReportMonth('2026-13')).toBe(false);
    expect(() => monthBounds('2026-1', TODAY)).toThrow(RangeError);
  });
});

describe('monthlyReport : sections sans donnée', () => {
  it('Given aucune donnée, Then chaque section est vide ou inconnue, jamais un 0', () => {
    const r = monthlyReport(empty());
    expect(r.weight).toEqual({ status: 'empty' });
    expect(r.body).toEqual({ status: 'empty' });
    expect(r.strength).toEqual({ status: 'unknown', reason: 'noSex' });
    expect(r.training).toEqual({ status: 'empty' });
    expect(r.nutrition).toEqual({ status: 'empty' });
    expect(r.recovery).toEqual({ status: 'empty' });
    expect(r.records).toEqual({ status: 'noSession' });
  });

  it('Given des données hors du mois seulement, Then les sections restent vides', () => {
    const r = monthlyReport(
      empty({
        weighIns: [{ date: D('2026-10-20'), kg: 80 }],
        bodySamples: [{ kind: 'waist', date: D('2026-10-20'), value: 85 }],
        nutritionDays: [{ date: D('2026-12-02'), usableForTdee: true, kcal: 2500, proteinG: 150, fatG: 80, carbG: 280 }],
        recoveryDays: [{ day: '2026-10-31', recovery: 70, hrvMs: 50, restingHr: 55, sleepMinutes: 420 }],
        sessionDays: [D('2026-12-03')],
      }),
    );
    expect(r.weight.status).toBe('empty');
    expect(r.body.status).toBe('empty');
    expect(r.nutrition.status).toBe('empty');
    expect(r.recovery.status).toBe('empty');
    expect(r.records).toEqual({ status: 'noSession' });
  });
});

describe('monthlyReport : valeurs du mois (calculs du domaine)', () => {
  it('poids : tendance de computeTrend à la première et à la dernière pesée du mois, jours pesés', () => {
    const r = monthlyReport(
      empty({
        weighIns: [
          { date: D('2026-10-30'), kg: 81 },
          { date: D('2026-11-02'), kg: 80.6 },
          { date: D('2026-11-15'), kg: 80.2 },
          { date: D('2026-11-29'), kg: 79.8 },
          { date: D('2026-12-05'), kg: 75 },
        ],
      }),
    );
    expect(r.weight.status).toBe('ready');
    if (r.weight.status !== 'ready') return;
    expect(r.weight.startDate).toBe('2026-11-02');
    expect(r.weight.endDate).toBe('2026-11-29');
    expect(r.weight.weighIns).toBe(3);
    expect(r.weight.endKg).toBeLessThan(r.weight.startKg);
    expect(r.weight.deltaKg).toBe(Math.round((r.weight.endKg - r.weight.startKg) * 10) / 10);
    // La pesée de décembre n'entre pas dans la tendance de novembre.
    expect(r.weight.endKg).toBeGreaterThan(79);
  });

  it('poids : une seule pesée dans le mois → variation inconnue (null), jamais 0', () => {
    const r = monthlyReport(empty({ weighIns: [{ date: D('2026-11-10'), kg: 80 }] }));
    expect(r.weight).toMatchObject({ status: 'ready', startKg: 80, endKg: 80, deltaKg: null, weighIns: 1 });
  });

  it('mensurations : dernière mesure du mois et changement depuis la précédente ; ratios mesurés dans le mois', () => {
    const r = monthlyReport(
      empty({
        heightCm: 180,
        bodySamples: [
          { kind: 'waist', date: D('2026-10-25'), value: 86 },
          { kind: 'waist', date: D('2026-11-20'), value: 84.5 },
          { kind: 'hips', date: D('2026-11-20'), value: 98 },
          { kind: 'chest', date: D('2026-12-02'), value: 104 },
        ],
      }),
    );
    expect(r.body.status).toBe('ready');
    if (r.body.status !== 'ready') return;
    expect(r.body.measurements).toEqual([
      { kind: 'waist', value: 84.5, date: '2026-11-20', delta: -1.5, from: '2026-10-25' },
      { kind: 'hips', value: 98, date: '2026-11-20', delta: null, from: null },
    ]);
    const kinds = r.body.ratios.map((x) => x.kind);
    expect(kinds).toContain('waist_height');
    expect(kinds).toContain('waist_hips');
    expect(kinds).not.toContain('chest_waist');
    expect(r.body.ratios.find((x) => x.kind === 'waist_height')?.value).toBe(0.47);
  });

  it('Strength Score : séances closes après la fin du mois exclues ; sans pesée → inconnu', () => {
    const lifts = [{ key: 'bench', groups: ['chest'] as const, totalLoad: false }];
    const thresholds = { bench: { male: [40, 60, 80, 100, 120], female: [20, 30, 40, 50, 60] } } as const;
    const exercises = [{ id: 'bench-press-barbell', nameFr: 'Développé couché à la barre', key: 'bench', history: [at('2026-11-10T18:00:00.000Z', 80, 5), at('2026-12-05T18:00:00.000Z', 120, 5)] }];
    const base = { strength: { sex: 'male' as const, lifts, exercises, thresholds } };
    expect(monthlyReport(empty(base)).strength).toEqual({ status: 'unknown', reason: 'noBodyweight' });
    const r = monthlyReport(empty({ ...base, weighIns: [{ date: D('2026-11-01'), kg: 80 }] }));
    expect(r.strength.status).toBe('ready');
    if (r.strength.status !== 'ready') return;
    const chest = r.strength.groups.find((g) => g.group === 'chest');
    expect(chest?.score).not.toBeNull();
    expect(chest?.liftName).toBe('Développé couché à la barre');
    expect(r.strength.groups.find((g) => g.group === 'back')).toEqual({ group: 'back', score: null, level: null, liftName: null });
    // Même calcul, séance de décembre comprise : score plus haut, donc la coupure à la fin du mois est appliquée.
    const later = monthlyReport(empty({ ...base, weighIns: [{ date: D('2026-11-01'), kg: 80 }], endExclusiveMs: Date.parse('2027-01-01T00:00:00.000Z') }));
    const laterChest = later.strength.status === 'ready' ? later.strength.groups.find((g) => g.group === 'chest')?.score : null;
    expect(laterChest).toBeGreaterThan(chest?.score ?? 0);
  });

  it('adhérence et volume : séances du mois, adhérence des semaines complètes jusqu’à la fin du mois, séries par muscle', () => {
    const sessionDays = [D('2026-11-03'), D('2026-11-05'), D('2026-11-10'), D('2026-11-12'), D('2026-11-17'), D('2026-11-24'), D('2026-11-26'), D('2026-12-01')];
    const workouts = sessionDays.map((day) => ({ day, sets: [{ exerciseId: 'bench-press-barbell', setKind: 'work' as const, done: true }] }));
    const r = monthlyReport(empty({ sessionDays, workouts, target: { perWeek: 2, since: D('2026-10-01') } }));
    expect(r.training.status).toBe('ready');
    if (r.training.status !== 'ready') return;
    expect(r.training.sessions).toBe(7);
    // Semaines du lundi 2/11 au dimanche 29/11 : 2, 2, 1, 2 séances sur 2 prévues.
    expect(r.training.adherenceUntil).toBe('2026-11-29');
    expect(r.training.adherence).toEqual({ percent: 88, done: 7, planned: 8, weeks: 4 });
    expect(r.training.volume).toEqual([
      { muscleId: 'chest', sets: 7 },
      { muscleId: 'triceps', sets: 3.5 },
    ]);
  });

  it('adhérence du mois en cours : jamais la semaine en cours (incomplète)', () => {
    const r = monthlyReport(empty({ month: '2026-12', sessionDays: [D('2026-12-14'), D('2026-12-15')], target: { perWeek: 2, since: D('2026-10-01') } }));
    expect(r.training.status).toBe('ready');
    if (r.training.status !== 'ready') return;
    expect(r.training.adherenceUntil).toBe('2026-12-13');
    expect(r.training.sessions).toBe(2);
  });

  it('nutrition : moyenne des seuls jours complets à énergie connue du mois', () => {
    const r = monthlyReport(
      empty({
        nutritionDays: [
          { date: D('2026-11-01'), usableForTdee: true, kcal: 2400, proteinG: 150, fatG: 80, carbG: 260 },
          { date: D('2026-11-02'), usableForTdee: true, kcal: 2601, proteinG: null, fatG: 90, carbG: 300 },
          { date: D('2026-11-03'), usableForTdee: false, kcal: 900, proteinG: 40, fatG: 20, carbG: 100 },
        ],
      }),
    );
    expect(r.nutrition).toEqual({ status: 'ready', days: 2, kcal: 2501, proteinG: 150, fatG: 85, carbG: 280 });
  });

  it('récupération : moyennes de recoveryTrends sur les jours du mois ; métrique non mesurée = null', () => {
    const r = monthlyReport(
      empty({
        recoveryDays: [
          { day: '2026-11-01', recovery: 60, hrvMs: null, restingHr: 52, sleepMinutes: 420 },
          { day: '2026-11-30', recovery: 81, hrvMs: null, restingHr: 54, sleepMinutes: null },
          { day: '2026-12-01', recovery: 10, hrvMs: 40, restingHr: 70, sleepMinutes: 300 },
        ],
      }),
    );
    expect(r.recovery).toEqual({
      status: 'ready',
      recovery: { mean: 71, measured: 2 },
      hrv: null,
      restingHr: { mean: 53, measured: 2 },
      sleepMinutes: { mean: 420, measured: 1 },
    });
  });

  it('records : ceux du mois, par jour ; un mois avec séances sans record donne une liste vide (un fait)', () => {
    const records = [
      { day: D('2026-11-20'), exerciseName: 'Squat', kind: 'load' as const, value: 120 },
      { day: D('2026-11-05'), exerciseName: 'Développé couché', kind: 'set-volume' as const, value: 640 },
      { day: D('2026-10-28'), exerciseName: 'Squat', kind: 'load' as const, value: 115 },
    ];
    const r = monthlyReport(empty({ sessionDays: [D('2026-11-05'), D('2026-11-20')], records }));
    expect(r.records).toEqual({ status: 'ready', items: [records[1], records[0]] });
    expect(monthlyReport(empty({ sessionDays: [D('2026-11-05')] })).records).toEqual({ status: 'ready', items: [] });
  });

  it('les entrées ne sont pas modifiées', () => {
    const weighIns = Object.freeze([{ date: D('2026-11-10'), kg: 80 }]);
    const input = empty({ weighIns });
    expect(() => monthlyReport(Object.freeze(input))).not.toThrow();
    expect(weighIns).toHaveLength(1);
  });
});
