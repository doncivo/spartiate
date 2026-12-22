import { describe, expect, it } from 'vitest';
import type { WeighIn } from '../nutrition/types';
import type { IsoDateTime, LocalDate } from '../types';
import {
  achievements,
  CYCLE_EVERY,
  CYCLE_MILESTONES,
  cycleAchievements,
  cycleCompletions,
  milestonesUpTo,
  newAchievements,
  nextMilestone,
  nextOneRmMilestone,
  oneRmAchievements,
  oneRmMilestones,
  STREAK_EVERY,
  STREAK_MILESTONES,
  streakAchievements,
  strengthAchievements,
  type AchievementsInput,
} from './achievements';
import { DEFAULT_GENERATION_CONFIG, type StrengthThresholds } from './config';
import { closeMesocycle, createMesocycleSpec, type MesocycleSpec } from './mesocycle';
import type { ReferenceLift, StrengthExercise } from './strengthScore';
import type { ExerciseSession, HistorySet } from './types';

/**
 * SUCCES-0340 (D-1251 à D-1255) : succès recalculés depuis l'historique. Données SYNTHÉTIQUES, vecteurs inventés ; seuils du Strength Score
 * synthétiques (ceux de strengthScore.test.ts). Epley : 75 × 10 → 100 kg, 82,5 × 10 → 110 kg, 90 × 10 → 120 kg.
 */

const d = (s: string): LocalDate => s as LocalDate;
const at = (day: string): IsoDateTime => `${day}T18:00:00.000Z` as IsoDateTime;
const set = (position: number, loadKg: number, reps: number, over: Partial<HistorySet> = {}): HistorySet => ({ position, setKind: 'work', done: true, reps, loadKg, rir: null, ...over });
const session = (day: string, loadKg: number, reps = 10, over: Partial<ExerciseSession> = {}): ExerciseSession => ({ workoutId: `w-${day}`, endedAt: at(day), difficulty: null, sets: [set(1, loadKg, reps)], ...over });

describe('paliers (D-1252, D-1253)', () => {
  it('semaines d’affilée : 4, 8, 12, 26, 52 puis toutes les 52', () => {
    expect(milestonesUpTo(3, STREAK_MILESTONES, STREAK_EVERY)).toEqual([]);
    expect(milestonesUpTo(60, STREAK_MILESTONES, STREAK_EVERY)).toEqual([4, 8, 12, 26, 52]);
    expect(milestonesUpTo(156, STREAK_MILESTONES, STREAK_EVERY)).toEqual([4, 8, 12, 26, 52, 104, 156]);
    expect([0, 4, 12, 51, 52, 110].map((n) => nextMilestone(n, STREAK_MILESTONES, STREAK_EVERY))).toEqual([4, 8, 26, 52, 104, 156]);
  });

  it('cycles : 1, 3, 5, 10 puis tous les 10', () => {
    expect(milestonesUpTo(31, CYCLE_MILESTONES, CYCLE_EVERY)).toEqual([1, 3, 5, 10, 20, 30]);
    expect([0, 1, 4, 10, 25].map((n) => nextMilestone(n, CYCLE_MILESTONES, CYCLE_EVERY))).toEqual([1, 3, 5, 20, 30]);
  });

  it('1RM : multiples de 10 kg dès 20 kg ; 5 kg aux haltères', () => {
    expect(oneRmMilestones(19, 10)).toEqual([]);
    expect(oneRmMilestones(100, 10)).toEqual([20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(oneRmMilestones(29, 5)).toEqual([20, 25]);
    expect([nextOneRmMilestone(null, 10), nextOneRmMilestone(12, 5), nextOneRmMilestone(100, 10), nextOneRmMilestone(106, 10), nextOneRmMilestone(27, 5)]).toEqual([20, 20, 110, 110, 30]);
  });
});

describe('semaines d’affilée (règle de la série, D-1251)', () => {
  // Lundis de novembre 2026 : 2, 9, 16, 23, 30.
  it('sans programme (1 séance par semaine) : palier atteint au jour de la séance qui le franchit ; acquis après une semaine manquée', () => {
    const days = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-14'].map(d);
    const result = streakAchievements({ days, target: null, pauses: [], firstWeekday: 'monday' });
    expect(result.best).toBe(5);
    expect(result.reached).toEqual([{ kind: 'streak', key: 'streak:4', weeks: 4, on: '2026-11-23' }]);
  });

  it('une semaine avec pause est gelée (ni comptée ni cassante) ; sans la pause, la série casse', () => {
    const days = ['2026-11-02', '2026-11-09', '2026-11-23', '2026-11-30', '2026-12-07'].map(d);
    const pause = { from: d('2026-11-16'), to: d('2026-11-23'), lightWeek: false };
    expect(streakAchievements({ days, target: null, pauses: [pause] })).toEqual({ best: 5, reached: [{ kind: 'streak', key: 'streak:4', weeks: 4, on: '2026-11-30' }] });
    expect(streakAchievements({ days, target: null, pauses: [] })).toEqual({ best: 3, reached: [] });
  });

  it('objectif du programme : une semaine à 1 séance sur 2 prévues ne compte pas ; deux séances le même jour comptent', () => {
    const days = ['2026-11-02', '2026-11-04', '2026-11-09', '2026-11-09', '2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25'].map(d);
    const target = { perWeek: 2, since: d('2026-11-02') };
    expect(streakAchievements({ days, target, pauses: [] }).reached).toEqual([{ kind: 'streak', key: 'streak:4', weeks: 4, on: '2026-11-25' }]);
    expect(streakAchievements({ days: days.filter((_, i) => i !== 3), target, pauses: [] }).best).toBe(2);
  });
});

describe('cycles terminés (D-1251)', () => {
  const fixed = createMesocycleSpec({ routineId: 'r1', startDate: d('2026-09-07'), weeks: 5 }, DEFAULT_GENERATION_CONFIG) as MesocycleSpec;
  const unlimited = createMesocycleSpec({ routineId: 'r1', startDate: d('2026-09-07'), weeks: 'unlimited' }, DEFAULT_GENERATION_CONFIG) as MesocycleSpec;

  it('durée fixe : clos au bilan (répéter, régénérer, changer) ; « arrêté » et cycle actif exclus', () => {
    const cycles = [closeMesocycle(fixed, 'repeat', d('2026-10-12')), closeMesocycle(fixed, 'stopped', d('2026-10-01')), fixed, closeMesocycle(fixed, 'change', d('2026-08-01'))];
    expect(cycleCompletions(cycles, d('2026-12-01'))).toEqual(['2026-08-01', '2026-10-12']);
  });

  it('illimité : un cycle par bloc fini, au premier jour du bloc suivant ; borné par la clôture', () => {
    expect(cycleCompletions([unlimited], d('2026-11-15'))).toEqual(['2026-10-12']);
    expect(cycleCompletions([unlimited], d('2026-11-16'))).toEqual(['2026-10-12', '2026-11-16']);
    expect(cycleCompletions([closeMesocycle(unlimited, 'stopped', d('2026-10-20'))], d('2026-12-31'))).toEqual(['2026-10-12']);
  });

  it('paliers 1, 3, 5 datés du cycle qui les atteint', () => {
    const days = ['2026-01-05', '2026-02-09', '2026-03-16', '2026-04-20', '2026-05-25'].map(d);
    expect(cycleAchievements(days)).toEqual({
      count: 5,
      reached: [
        { kind: 'cycles', key: 'cycles:1', count: 1, on: '2026-01-05' },
        { kind: 'cycles', key: 'cycles:3', count: 3, on: '2026-03-16' },
        { kind: 'cycles', key: 'cycles:5', count: 5, on: '2026-05-25' },
      ],
    });
  });
});

describe('paliers de 1RM (D-1253)', () => {
  it('1RM de la fiche après chaque séance (pondéré 1 / 0,6 / 0,3), arrondi au kg ; chaque palier franchi daté de sa séance', () => {
    // Après la 1re : 100 ; 2e : (110 + 0,6 × 100) / 1,6 = 106,25 ; 3e : (120 + 66 + 30) / 1,9 ≈ 113,7.
    const history = [session('2026-10-08', 90), session('2026-10-01', 75), session('2026-10-04', 82.5)];
    const p = oneRmAchievements({ id: 'bench', nameFr: 'Développé couché', step: 10, history });
    expect(p.reached.map((r) => [r.kg, r.on])).toEqual([
      ...[20, 30, 40, 50, 60, 70, 80, 90, 100].map((kg) => [kg, at('2026-10-01')]),
      [110, at('2026-10-08')],
    ]);
    expect(p.best).toBe(110);
    expect(p.next).toBe(120);
    expect(p.reached[0]).toEqual({ kind: 'oneRm', key: 'oneRm:bench:20', exerciseId: 'bench', nameFr: 'Développé couché', kg: 20, on: at('2026-10-01') });
  });

  it('un palier reste acquis quand le 1RM redescend ; séance de décharge et échauffement exclus', () => {
    const history = [session('2026-10-01', 75), session('2026-10-04', 30), session('2026-10-08', 90, 10, { deload: true }), session('2026-10-10', 90, 10, { sets: [set(1, 90, 10, { setKind: 'warmup' })] })];
    const p = oneRmAchievements({ id: 'bench', nameFr: 'Développé couché', step: 10, history });
    expect(p.best).toBe(100);
    expect(p.reached.at(-1)?.on).toBe(at('2026-10-01'));
  });

  it('haltères : pas de 5 kg (22,5 × 8 → 28,5, arrondi 29 : 20 et 25)', () => {
    const p = oneRmAchievements({ id: 'curl', nameFr: 'Curl', step: 5, history: [session('2026-10-01', 22.5, 8)] });
    expect(p.reached.map((r) => r.kg)).toEqual([20, 25]);
    expect(p.next).toBe(30);
  });

  it('1RM arrondi au kg comme à l’écran (D-1200) : 74,7 × 10 → 99,6, affiché 100 → palier 100 atteint', () => {
    const p = oneRmAchievements({ id: 'bench', nameFr: 'Développé couché', step: 10, history: [session('2026-10-01', 74.7)] });
    expect(p.best).toBe(100);
    expect(p.next).toBe(110);
  });

  it('aucune séance valide : aucun palier', () => {
    expect(oneRmAchievements({ id: 'x', nameFr: 'X', step: 10, history: [] })).toEqual({ exerciseId: 'x', nameFr: 'X', best: null, next: 20, reached: [] });
  });
});

const THRESHOLDS: StrengthThresholds = { bench: { male: [40, 60, 80, 100, 120], female: [20, 30, 40, 50, 60] } };
const LIFTS: readonly ReferenceLift[] = [{ key: 'bench', groups: ['chest'], totalLoad: false }];
const W80: readonly WeighIn[] = [{ date: d('2026-09-01'), kg: 80 }];
const bench = (history: readonly ExerciseSession[]): StrengthExercise => ({ id: 'bench-press', nameFr: 'Développé couché', key: 'bench', history });

describe('Strength Score (D-1254)', () => {
  it('première montée de niveau, dans le groupe et au global ; acquis si le niveau redescend', () => {
    // 1RM : 100 → Avancé (≥ 100) d'emblée ; puis 37,5 × 10 = 50 fait redescendre : rien n'est retiré.
    const history = [session('2026-10-01', 75), session('2026-10-04', 37.5), session('2026-10-08', 37.5)];
    const result = strengthAchievements({ sex: 'male', weighIns: W80, lifts: LIFTS, exercises: [bench(history)], thresholds: THRESHOLDS });
    expect(result.reached.map((r) => [r.scope, r.level, r.on])).toEqual([
      ['chest', 'novice', at('2026-10-01')],
      ['chest', 'intermediate', at('2026-10-01')],
      ['chest', 'advanced', at('2026-10-01')],
      ['global', 'novice', at('2026-10-01')],
      ['global', 'intermediate', at('2026-10-01')],
      ['global', 'advanced', at('2026-10-01')],
    ]);
    expect(result.best.get('chest')).toBe('advanced');
  });

  it('Débutant ne donne aucun succès ; la montée suivante est datée de sa séance', () => {
    // 37,5 × 10 = 50 : Débutant ; puis 52,5 × 10 = 70 (sous 1,5 × : pas aberrant), 1RM (70 + 0,6 × 50) / 1,6 = 62,5 → Novice.
    const history = [session('2026-10-01', 37.5), session('2026-10-04', 52.5)];
    const result = strengthAchievements({ sex: 'male', weighIns: W80, lifts: LIFTS, exercises: [bench(history)], thresholds: THRESHOLDS });
    expect(result.reached.map((r) => r.key)).toEqual(['strength:chest:novice', 'strength:global:novice']);
    expect(new Set(result.reached.map((r) => r.on))).toEqual(new Set([at('2026-10-04')]));
  });

  it('sans sexe ni pesée : aucun score, aucun succès ; pesée postérieure à la séance ignorée', () => {
    const history = [session('2026-10-01', 75)];
    expect(strengthAchievements({ sex: null, weighIns: W80, lifts: LIFTS, exercises: [bench(history)], thresholds: THRESHOLDS }).reached).toEqual([]);
    expect(strengthAchievements({ sex: 'male', weighIns: [{ date: d('2026-10-02'), kg: 80 }], lifts: LIFTS, exercises: [bench(history)], thresholds: THRESHOLDS }).reached).toEqual([]);
  });
});

describe('ensemble et annonce du résumé (D-1255)', () => {
  const input: AchievementsInput = {
    today: d('2026-11-30'),
    streak: { days: ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map(d), target: null, pauses: [] },
    cycles: [],
    oneRm: [{ id: 'bench', nameFr: 'Développé couché', step: 10, history: [session('2026-11-02', 75), session('2026-11-23', 82.5)] }],
    strength: null,
  };

  it('liste du plus récent au plus ancien ; prochain palier de chaque famille', () => {
    const r = achievements(input);
    expect(r.list[0]?.key).toBe('streak:4');
    expect(r.list.at(-1)?.on).toBe(at('2026-11-02'));
    expect(r.streak).toEqual({ current: 4, best: 4, next: 8 });
    expect(r.cycles).toEqual({ count: 0, next: 1 });
    expect(r.oneRm.map((p) => [p.exerciseId, p.best, p.next])).toEqual([['bench', 100, 110]]);
    expect(r.strength.reached).toEqual([]);
  });

  it('série en cours et record (D-1332) : la série en cours retombe à 0 après une semaine sans séance, le record reste', () => {
    // Lundis : 5, 12, 19, 26 octobre (4 semaines), semaine du 2 novembre manquée, puis 9 et 16 novembre.
    const days = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-09', '2026-11-16'].map(d);
    const on = (today: string) => achievements({ ...input, today: d(today), streak: { days, target: null, pauses: [] } }).streak;
    expect(on('2026-11-18')).toEqual({ current: 2, best: 4, next: 8 });
    expect(on('2026-11-25')).toEqual({ current: 2, best: 4, next: 8 });
    expect(on('2026-11-30')).toEqual({ current: 0, best: 4, next: 8 });
  });

  it('succès nouveaux d’une séance : ceux du calcul avec la séance, absents du calcul sans elle', () => {
    const after = achievements(input).list;
    const before = achievements({ ...input, streak: { ...input.streak, days: input.streak.days.slice(0, 3) }, oneRm: [{ ...(input.oneRm[0] as AchievementsInput['oneRm'][number]), history: [session('2026-11-02', 75)] }] }).list;
    expect(newAchievements(after, before).map((a) => a.key)).toEqual(['streak:4']);
    expect(newAchievements(after, after)).toEqual([]);
  });
});
