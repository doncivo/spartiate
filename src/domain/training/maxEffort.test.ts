import { describe, expect, it } from 'vitest';
import { day, ROUTINE_ID, START } from '../../../tests/fixtures/training/mesocycle';
import { DEFAULT_GENERATION_CONFIG as GEN, DEFAULT_PROGRESSION_CONFIG as PROG } from './config';
import { boundedAmrap } from './estimate1rm';
import { createMesocycleSpec, validateMesocycleSpec, type MesocycleSpec } from './mesocycle';
import type { IsoDateTime } from '../types';
import {
  MAX_EFFORT_AMRAP_RATIO,
  MAX_EFFORT_REST_SEC,
  MAX_EFFORT_WINDOW_DAYS,
  anchorOf,
  maxEffortAnchorValid,
  maxEffortPlannedSets,
  maxEffortMovements,
  maxEffortOffer,
  maxEffortPlan,
  maxEffortWindow,
  weekOneLoad,
  type MaxEffortLine,
} from './maxEffort';

/**
 * MAX-0340 (BL-225, D-1053 ; D-1244 à D-1250, Q-109 à Q-115 tranchées A par Ali le 15/12) : séance effort maximal. Vecteurs inventés.
 */

const spec = (weeks: number | 'unlimited' = 5, extra: Partial<MesocycleSpec> = {}): MesocycleSpec => {
  const s = createMesocycleSpec({ routineId: ROUTINE_ID, startDate: START, weeks }, GEN);
  if (s === null) throw new Error('spec');
  return { ...s, ...extra };
};

describe('constantes fixées par Ali (D-1247)', () => {
  it('AMRAP à 85 %, repos 180 s, fenêtre de 14 jours (D-1244)', () => {
    expect(MAX_EFFORT_AMRAP_RATIO).toBe(0.85);
    expect(MAX_EFFORT_REST_SEC).toBe(180);
    expect(MAX_EFFORT_WINDOW_DAYS).toBe(14);
  });
});

describe('fenêtre (D-1244)', () => {
  it('cycle de 5 semaines : rien avant ni pendant la décharge ; ouverte du jour 35 au jour 48 ; fermée au jour 49', () => {
    const s = spec(5);
    expect(maxEffortWindow(s, day(27), GEN)).toBeNull();
    expect(maxEffortWindow(s, day(34), GEN)).toBeNull(); // dernier jour de la décharge (semaine 5)
    expect(maxEffortWindow(s, day(35), GEN)).toEqual({ blockIndex: 0 });
    expect(maxEffortWindow(s, day(48), GEN)).toEqual({ blockIndex: 0 });
    expect(maxEffortWindow(s, day(49), GEN)).toBeNull();
  });
  it('décharge anticipée en semaine 3 : ouverte dès le jour 21', () => {
    const s = spec(5, { deloadWeek: 3 });
    expect(maxEffortWindow(s, day(20), GEN)).toBeNull();
    expect(maxEffortWindow(s, day(21), GEN)).toEqual({ blockIndex: 0 });
  });
  it('cycle clos (bilan fait, « Terminer maintenant ») : jamais', () => {
    const closed = spec(5, { status: 'completed', outcome: 'stopped', endedOn: day(20) });
    expect(maxEffortWindow(closed, day(36), GEN)).toBeNull();
    const reviewed = spec(5, { status: 'completed', outcome: 'repeat', endedOn: day(36) });
    expect(maxEffortWindow(reviewed, day(36), GEN)).toBeNull();
  });
  it('programme en pause : jamais (D-1249) ; les jours de pause ne comptent pas dans la fenêtre', () => {
    const paused = spec(5, { pauses: [{ from: day(36), to: null, lightWeek: false }] });
    expect(maxEffortWindow(paused, day(37), GEN)).toBeNull();
    const resumed = spec(5, { pauses: [{ from: day(36), to: day(46), lightWeek: false }] });
    expect(maxEffortWindow(resumed, day(55), GEN)).toEqual({ blockIndex: 0 });
    expect(maxEffortWindow(resumed, day(59), GEN)).toBeNull();
  });
  it('cycle illimité : première semaine de chaque bloc après une décharge, jamais au premier bloc', () => {
    const s = spec('unlimited');
    expect(maxEffortWindow(s, day(3), GEN)).toBeNull();
    expect(maxEffortWindow(s, day(34), GEN)).toBeNull();
    expect(maxEffortWindow(s, day(35), GEN)).toEqual({ blockIndex: 1 });
    expect(maxEffortWindow(s, day(41), GEN)).toEqual({ blockIndex: 1 });
    expect(maxEffortWindow(s, day(42), GEN)).toBeNull();
    expect(maxEffortWindow(s, day(70), GEN)).toEqual({ blockIndex: 2 });
  });
  it('spec invalide ou date illisible : jamais', () => {
    expect(maxEffortWindow(spec(5, { weeks: 9 }), day(36), GEN)).toBeNull();
    expect(maxEffortWindow(spec(5), 'demain' as never, GEN)).toBeNull();
  });
});

describe('refus publié sur le cycle (D-1245)', () => {
  it('`maxEffortIgnoredBlock` : entier ≥ 0 ou nul, validé', () => {
    expect(validateMesocycleSpec(spec(5, { maxEffortIgnoredBlock: 0 }), GEN)).toBe(true);
    expect(validateMesocycleSpec(spec(5, { maxEffortIgnoredBlock: null }), GEN)).toBe(true);
    expect(validateMesocycleSpec(spec(5, { maxEffortIgnoredBlock: -1 }), GEN)).toBe(false);
    expect(validateMesocycleSpec(spec(5, { maxEffortIgnoredBlock: 1.5 }), GEN)).toBe(false);
  });
});

describe('offre (D-1244, D-1245, D-1249)', () => {
  const days = ['jour-a', 'jour-b', 'jour-c'];
  const base = { config: GEN, lowRecovery: false, eligibleDayIds: days, doneDayIds: [] as string[] };
  it('fenêtre ouverte : premier jour de la routine sans séance effort maximal', () => {
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(35) })).toEqual({ kind: 'offer', blockIndex: 0, dayId: 'jour-a' });
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(36), doneDayIds: ['jour-a'] })).toEqual({ kind: 'offer', blockIndex: 0, dayId: 'jour-b' });
  });
  it('tous les jours faits, ou aucun jour à mouvement principal : rien', () => {
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(38), doneDayIds: days })).toEqual({ kind: 'none' });
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(38), eligibleDayIds: [] })).toEqual({ kind: 'none' });
  });
  it('ignorée pour ce bloc : rien ; un autre bloc reste proposé', () => {
    expect(maxEffortOffer({ ...base, spec: spec(5, { maxEffortIgnoredBlock: 0 }), today: day(36) })).toEqual({ kind: 'none' });
    expect(maxEffortOffer({ ...base, spec: spec('unlimited', { maxEffortIgnoredBlock: 1 }), today: day(70) })).toEqual({ kind: 'offer', blockIndex: 2, dayId: 'jour-a' });
  });
  it('récupération basse : reportée (jamais « Alléger ») ; hors fenêtre : rien même basse', () => {
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(36), lowRecovery: true })).toEqual({ kind: 'postponed', blockIndex: 0, dayId: 'jour-a' });
    expect(maxEffortOffer({ ...base, spec: spec(5), today: day(20), lowRecovery: true })).toEqual({ kind: 'none' });
  });
});

describe('mouvements principaux (D-1246)', () => {
  const line = (exerciseId: string, position: number, extra: Partial<MaxEffortLine> = {}): MaxEffortLine => ({
    exerciseId,
    position,
    pattern: 'push-horizontal',
    kind: 'compound',
    metric: 'load-reps',
    assisted: false,
    avoided: false,
    ...extra,
  });
  it('premier composé chargé de chaque pattern, dans l\'ordre des positions', () => {
    const lines = [
      line('incline', 3),
      line('bench', 1),
      line('row', 2, { pattern: 'pull-horizontal' }),
      line('lateral', 4, { pattern: 'isolation', kind: 'isolation' }),
      line('pulldown', 5, { pattern: 'pull-vertical' }),
    ];
    expect(maxEffortMovements(lines)).toEqual(['bench', 'row', 'pulldown']);
  });
  it('kind absent = principal (`isSecondaryExercise`) ; isolations, poids du corps, chrono, distance, assistés et gênes exclus', () => {
    const lines = [
      line('curl', 1, { kind: 'isolation', pattern: 'pull-horizontal' }),
      line('pullup', 2, { pattern: 'pull-vertical', metric: 'bodyweight-reps' }),
      line('plank', 3, { pattern: 'core', metric: 'time' }),
      line('carry', 4, { pattern: 'carry', metric: 'distance' }),
      line('assisted', 5, { pattern: 'pull-vertical', assisted: true }),
      line('squat', 6, { pattern: 'squat', avoided: true }),
      line('press', 7, { pattern: 'squat' }),
      line('row', 8, { pattern: 'pull-horizontal', kind: undefined }),
    ];
    expect(maxEffortMovements(lines)).toEqual(['press', 'row']);
  });
});

describe('déroulé : rampe puis AMRAP (D-1247)', () => {
  const loads = Array.from({ length: 81 }, (_, i) => 20 + i * 2.5); // barre 20 kg, pas 2,5 kg
  it('AMRAP à 85 % du 1RM courant arrondi vers le bas, rampe 40/60/80 % de cette charge, repos 180 s', () => {
    // 1RM 100 kg → 85 kg ; rampe 34 → 32,5 × 8, 51 → 50 × 5, 68 → 67,5 × 2
    expect(maxEffortPlan(100, loads)).toEqual({
      warmup: [
        { loadKg: 32.5, reps: 8 },
        { loadKg: 50, reps: 5 },
        { loadKg: 67.5, reps: 2 },
      ],
      amrap: { loadKg: 85, restSec: 180 },
    });
    expect(maxEffortPlan(103, loads)?.amrap.loadKg).toBe(87.5); // 87,55 → 87,5
  });
  it('sans 1RM connu, ou matériel sans grille connue : exercice retiré', () => {
    expect(maxEffortPlan(null, loads)).toBeNull();
    expect(maxEffortPlan(0, loads)).toBeNull();
    expect(maxEffortPlan(Number.NaN, loads)).toBeNull();
    expect(maxEffortPlan(100, null)).toBeNull();
    expect(maxEffortPlan(100, [])).toBeNull();
  });
});

describe('recalage du 1RM (D-1248), borne unique boundedAmrap (D-1343)', () => {
  it('Epley de l\'AMRAP, dans ± 10 % du 1RM courant', () => {
    expect(boundedAmrap({ totalKg: 85, reps: 6, done: true }, 100, PROG)).toEqual({ e1rmKg: 102, bounded: null });
  });
  it('au-delà : borné à +10 % ou −10 %, et dit (au-delà de 15 répétitions aussi)', () => {
    expect(boundedAmrap({ totalKg: 85, reps: 12, done: true }, 100, PROG)).toEqual({ e1rmKg: 110, bounded: 'up' });
    expect(boundedAmrap({ totalKg: 85, reps: 20, done: true }, 100, PROG)).toEqual({ e1rmKg: 110, bounded: 'up' });
    expect(boundedAmrap({ totalKg: 70, reps: 1, done: true }, 100, PROG)).toEqual({ e1rmKg: 90, bounded: 'down' });
  });
  it('AMRAP raté (0 répétition), non validé, sans charge, ou 1RM courant inconnu : aucun recalage', () => {
    expect(boundedAmrap({ totalKg: 85, reps: 0, done: true }, 100, PROG)).toBeNull();
    expect(boundedAmrap({ totalKg: 85, reps: 5, done: false }, 100, PROG)).toBeNull();
    expect(boundedAmrap({ totalKg: null, reps: 5, done: true }, 100, PROG)).toBeNull();
    expect(boundedAmrap({ totalKg: 85, reps: null, done: true }, 100, PROG)).toBeNull();
    expect(boundedAmrap({ totalKg: 85, reps: 5, done: true }, null, PROG)).toBeNull();
  });
});

describe('charge de la semaine 1 suivante (D-1248)', () => {
  const loads = Array.from({ length: 81 }, (_, i) => 20 + i * 2.5);
  it('1RM recalé / (1 + (haut de plage + RIR) / 30), arrondi vers le bas', () => {
    // 102 / (1 + (10 + 3) / 30) = 71,16 → 70
    expect(weekOneLoad(102, 10, 3, loads)).toBe(70);
    // 110 / (1 + (8 + 2) / 30) = 82,5 → 82,5
    expect(weekOneLoad(110, 8, 2, loads)).toBe(82.5);
  });
  it('RIR absent : 0 ; entrée illisible ou sans grille : null', () => {
    expect(weekOneLoad(100, 5, null, loads)).toBe(85);
    expect(weekOneLoad(100, 0, 2, loads)).toBeNull();
    expect(weekOneLoad(Number.NaN, 8, 2, loads)).toBeNull();
    expect(weekOneLoad(100, 8, 2, null)).toBeNull();
  });
});

describe('validité du repère (D-1248, D-1250)', () => {
  const sets = [{ position: 0, setKind: 'work', loadKg: 80, reps: 8, rir: null, done: true }] as const;
  const sessions: Parameters<typeof maxEffortAnchorValid>[1] = [
    { workoutId: 'w3', endedAt: '2026-12-10T18:00:00.000Z' as IsoDateTime, maxEffort: false, sets },
    { workoutId: 'max', endedAt: '2026-12-08T18:00:00.000Z' as IsoDateTime, maxEffort: true, sets },
    { workoutId: 'w1', endedAt: '2026-12-01T18:00:00.000Z' as IsoDateTime, maxEffort: false, sets },
  ];
  it('valide tant qu\'aucune séance ordinaire de l\'exercice n\'a suivi la séance effort maximal', () => {
    expect(maxEffortAnchorValid('max', sessions.slice(1), PROG)).toBe(true);
    expect(maxEffortAnchorValid('max', sessions, PROG)).toBe(false);
  });
  it('séance effort maximal absente de l\'historique (supprimée, pas reçue) : repère ignoré', () => {
    expect(maxEffortAnchorValid('autre', sessions.slice(1), PROG)).toBe(false);
    expect(maxEffortAnchorValid(null, sessions, PROG)).toBe(false);
  });
});

describe('séries de la séance (D-1247)', () => {
  it('rampe en échauffement, puis une série de travail « max de répétitions » (au moins 1, sans plafond), repos 180 s', () => {
    const plan = { warmup: [{ loadKg: 32.5, reps: 8 }, { loadKg: 50, reps: 5 }], amrap: { loadKg: 85, restSec: 180 } };
    expect(maxEffortPlannedSets('squat-barbell', 'Squat barre', plan)).toEqual([
      { exerciseId: 'squat-barbell', exerciseName: 'Squat barre', setKind: 'warmup', targetRepsMin: 8, targetRepsMax: 8, targetLoadKg: 32.5, targetRestSec: null },
      { exerciseId: 'squat-barbell', exerciseName: 'Squat barre', setKind: 'warmup', targetRepsMin: 5, targetRepsMax: 5, targetLoadKg: 50, targetRestSec: null },
      { exerciseId: 'squat-barbell', exerciseName: 'Squat barre', setKind: 'work', targetRepsMin: 1, targetRepsMax: null, targetLoadKg: 85, targetRestSec: 180 },
    ]);
  });
});

describe('repère à la clôture (D-1248)', () => {
  const at = (d: number) => new Date(Date.UTC(2026, 11, d, 18)).toISOString() as never;
  const work = (id: string, d: number, load: number, reps: number[]) => ({
    workoutId: id,
    endedAt: at(d),
    difficulty: null,
    sets: reps.map((r, position) => ({ position, setKind: 'work' as const, done: true, reps: r, loadKg: load, rir: null })),
  });
  const maxSession = (reps: number | null, done = true) => ({
    workoutId: 'max',
    endedAt: at(10),
    difficulty: null,
    maxEffort: true,
    sets: [
      { position: 0, setKind: 'warmup' as const, done: true, reps: 8, loadKg: 32.5, rir: null },
      { position: 1, setKind: 'work' as const, done, reps, loadKg: 85, rir: null },
    ],
  });
  it('1RM courant d\'avant la séance (sans elle), puis Epley de l\'AMRAP borné', () => {
    // séance d'avant : 75 kg × 8 → 1RM 95 ; AMRAP 85 × 6 = 102, dans la borne de +10 % (104,5) → 102
    const history = [maxSession(6), work('w1', 3, 75, [8, 8, 8])];
    expect(anchorOf(history, 'max', PROG)).toEqual({ e1rmKg: 102, bounded: null });
  });
  it('AMRAP raté ou non validé, séance absente ou ordinaire, aucun historique d\'avant : aucun repère', () => {
    expect(anchorOf([maxSession(0), work('w1', 3, 75, [8])], 'max', PROG)).toBeNull();
    expect(anchorOf([maxSession(6, false), work('w1', 3, 75, [8])], 'max', PROG)).toBeNull();
    expect(anchorOf([work('w1', 3, 75, [8])], 'max', PROG)).toBeNull();
    expect(anchorOf([work('max', 10, 85, [6]), work('w1', 3, 75, [8])], 'max', PROG)).toBeNull();
    expect(anchorOf([maxSession(6)], 'max', PROG)).toBeNull();
  });
});

describe('sens de la borne sans tolérance (D-1343)', () => {
  it('dépassement de 0,005 kg du plafond ou du plancher : borné et dit', () => {
    expect(boundedAmrap({ totalKg: 82.50375, reps: 10, done: true }, 100, PROG)).toEqual({ e1rmKg: 110, bounded: 'up' });
    expect(boundedAmrap({ totalKg: 67.49625, reps: 10, done: true }, 100, PROG)).toEqual({ e1rmKg: 90, bounded: 'down' });
  });
});
