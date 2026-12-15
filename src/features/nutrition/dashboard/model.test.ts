import { describe, expect, it } from 'vitest';
import { addDays } from '../../../domain/localDate';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { estimateTdee } from '../../../domain/nutrition/tdee';
import { DEFAULT_NUTRITION_PREFS } from '../../../domain/nutrition/prefs';
import type { MealEntryInput, TrendPoint, WeighIn } from '../../../domain/nutrition/types';
import { computeTrend } from '../../../domain/nutrition/weightTrend';
import type { LocalDate } from '../../../domain/types';
import type { NutritionSnapshot } from '../useCases';
import { dashboardModel, pointsOutOfFrame, trendScale } from './model';

/** I4-03 critère 5 : modèle du dashboard, pur ; les graphiques tiennent dans le budget de 300 ms. */
const TODAY = '2026-11-09' as LocalDate;
const d = (n: number): LocalDate => addDays(TODAY, n);

function snapshot(daysLogged: number, weighEvery = 2): NutritionSnapshot {
  const entries: MealEntryInput[] = [];
  for (let i = -daysLogged; i <= -1; i += 1) for (const time of ['07:00', '13:00', '19:00']) entries.push({ date: d(i), time, kcal: 800, proteinG: 50, fatG: 25, carbG: 100 } as MealEntryInput);
  const days = aggregateDays(d(-59), TODAY, entries, {});
  const weighIns: WeighIn[] = [];
  for (let i = -59; i <= -1; i += weighEvery) weighIns.push({ date: d(i), kg: 80 });
  const tdee = estimateTdee({ endDate: d(-1), days, weighIns, profile: { sex: 'male', birthYear: 1990, heightCm: 180 }, activity: 'moderate', previousSmoothed: null });
  return {
    today: TODAY,
    reference: d(-1),
    days,
    weighIns,
    trend: computeTrend(weighIns),
    tdee,
    prefs: DEFAULT_NUTRITION_PREFS, goal: DEFAULT_NUTRITION_PREFS.goal,
    profile: null,
    target: null,
    targets: [],
  };
}

describe('I4-03 : dashboardModel', () => {
  it('7 barres, dont les jours non complets ne portent pas de valeur chiffrée « complète »', () => {
    const m = dashboardModel(snapshot(4));
    expect(m.bars).toHaveLength(7);
    expect(m.bars.filter((b) => b.state === 'complete')).toHaveLength(4);
    expect(m.bars.filter((b) => b.state === 'unknown').every((b) => b.kcal === null)).toBe(true);
    expect(m.balance.completeDays).toBe(4);
  });

  it('tendance sur 28 jours : points datés, jamais interpolés sur les jours sans pesée', () => {
    const m = dashboardModel(snapshot(28, 2));
    expect(m.trendPoints.length).toBeLessThanOrEqual(14);
    expect(m.trendPoints.every((p) => p.date >= d(-28) && p.date <= d(-1))).toBe(true);
  });

  it('sans aucune donnée : tout est null, rien à zéro', () => {
    const m = dashboardModel(snapshot(0, 1000));
    expect(m.balance).toMatchObject({ completeDays: 0, averageKcal: null, deltaKcal: null });
    expect(m.trendPoints).toEqual([]);
    expect(m.slope).toBeNull();
  });

  it('budget < 300 ms pour 60 jours de données (modèle des graphiques)', () => {
    const s = snapshot(59, 1);
    const start = performance.now();
    for (let i = 0; i < 20; i += 1) dashboardModel(s);
    expect((performance.now() - start) / 20).toBeLessThan(300);
  });
});

describe('0.7.1 points 6 et 7 : tendance en apprentissage et échelle du graphique', () => {
  const pt = (date: string, kg: number, trend: number): TrendPoint => ({ date: date as LocalDate, kg, trend, outlier: false });

  it('point 6 : moins de 14 pesées → en apprentissage, dernière pesée en grand ; 14 pesées → tendance', () => {
    const few = snapshot(4, 20); // 3 pesées sur 60 jours
    const m = dashboardModel(few);
    expect(m.weighInCount).toBeLessThan(14);
    expect(m.learning).toBe(true);
    expect(m.lastWeighIn).not.toBeNull();
    expect(dashboardModel(snapshot(4, 2)).learning).toBe(false);
  });

  it('point 7 : moins de 7 jours de données → axe de 7 jours finissant à la date de fin, pas de 28 jours vides', () => {
    const end = '2026-11-08' as LocalDate;
    const s = trendScale([pt('2026-11-04', 105, 105.2), pt('2026-11-06', 104, 105.9)], end);
    expect(s.spanDays).toBe(7);
    expect(s.startDate).toBe('2026-11-02');
  });

  it('point 7 : une pesée du jour de fin reste dans le cadre (x ≤ largeur − marge)', () => {
    const end = '2026-11-08' as LocalDate;
    const s = trendScale([pt('2026-11-03', 105, 105), pt('2026-11-08', 104, 104.8)], end);
    expect(s.startDate).toBe('2026-11-02');
    expect(s.spanDays).toBe(7);
    expect(Math.round((Date.parse('2026-11-08T00:00:00Z') - Date.parse(`${s.startDate}T00:00:00Z`)) / 86_400_000)).toBe(s.spanDays - 1);
  });

  it('point 7 : l’axe s’étend avec les données, plafonné à 28 jours', () => {
    const end = '2026-11-08' as LocalDate;
    expect(trendScale([pt('2026-10-20', 100, 100)], end).spanDays).toBe(20);
    expect(trendScale([pt('2026-08-01', 100, 100)], end).spanDays).toBe(28);
  });

  it('point 7 : l’échelle des Y englobe pesées et tendance avec une marge d’au moins 0,5 kg', () => {
    const s = trendScale([pt('2026-11-04', 105, 105.2), pt('2026-11-06', 104, 105.9)], '2026-11-08' as LocalDate);
    expect(s.min).toBeLessThanOrEqual(103.5);
    expect(s.max).toBeGreaterThanOrEqual(106.4);
    const flat = trendScale([pt('2026-11-06', 80, 80)], '2026-11-08' as LocalDate);
    expect(flat.min).toBe(79.5);
    expect(flat.max).toBe(80.5);
  });
});

describe('C-093 : échelle du graphique de tendance et pesée aberrante', () => {
  const pt = (date: string, kg: number, trend: number, outlier = false): TrendPoint => ({ date: date as LocalDate, kg, trend, outlier });
  const end = '2026-11-08' as LocalDate;

  it('une pesée aberrante (120 kg sur une tendance de 80) n’étire pas l’échelle', () => {
    const s = trendScale([pt('2026-11-02', 80, 80), pt('2026-11-04', 80.2, 80.04), pt('2026-11-06', 120, 80.5, true)], end);
    expect(s.max).toBeLessThan(85);
    expect(s.min).toBeGreaterThan(75);
  });

  it('une pesée non aberrante garde sa place dans l’échelle (rien n’est écarté sans motif)', () => {
    const s = trendScale([pt('2026-11-02', 80, 80), pt('2026-11-06', 81.5, 80.4)], end);
    expect(s.max).toBeGreaterThan(81.5);
  });

  it('chaque pesée hors du cadre est comptée (elle est dite à l’écran)', () => {
    const points = [pt('2026-11-02', 80, 80), pt('2026-11-06', 120, 80.5, true), pt('2026-11-07', 60, 80.3, true)];
    expect(pointsOutOfFrame(points, trendScale(points, end))).toBe(2);
  });
});

describe('BILAN-0330 (D-1064) : jour en cours à part', () => {
  it("Given aujourd'hui complet à 900 kcal, When on bâtit le modèle, Then currentDay le porte et la balance reste celle des jours clos", () => {
    const base = snapshot(4);
    const without = dashboardModel(base);
    const entries: MealEntryInput[] = [
      ...[-4, -3, -2, -1].flatMap((i) => ['07:00', '13:00', '19:00'].map((time) => ({ date: d(i), time, kcal: 800, proteinG: 50, fatG: 25, carbG: 100 }) as MealEntryInput)),
      ...['07:00', '13:00', '19:00'].map((time) => ({ date: TODAY, time, kcal: 300, proteinG: 10, fatG: 5, carbG: 20 }) as MealEntryInput),
    ];
    const days = aggregateDays(d(-59), TODAY, entries, { [TODAY]: 'complete' });
    const m = dashboardModel({ ...base, days });
    expect(m.currentDay?.date).toBe(TODAY);
    expect(m.currentDay?.kcal).toBe(900);
    expect(m.balance).toEqual(without.balance);
    expect(m.bars.map((b) => b.date)).not.toContain(TODAY);
  });
  it("Given aucune saisie aujourd'hui, Then currentDay est présent sans total (null, jamais 0)", () => {
    const m = dashboardModel(snapshot(4));
    expect(m.currentDay?.kcal).toBeNull();
    expect(m.currentDay?.entryCount).toBe(0);
  });
});
