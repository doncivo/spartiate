import { describe, expect, it } from 'vitest';
import { BODYWEIGHT_ONLY, bwSession, CURL, daysAgo, input, PLANK, PUSH_UP, session, target, timedSession } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as CFG, REASON_ORDER } from './config';
import { isSecondaryExercise } from './constraints';
import { constraintAlerts, explainPrescription } from './explain';
import { canLighten, LIGHTEN_SET_CUT, lightenedSetCount, lightenSnapshot } from './lighten';
import { prescribe } from './prescribe';
import { redDaySnapshot } from './redDay';

/**
 * ALLEGER-0330 (BL-207, D-1027, D-1032 seuil 33, D-1105) et ALLEGER-0330b (D-1105 (3) révisé par Ali le 15/12) : « Alléger la séance ».
 * Vecteurs inventés. Une séance allégée est une journée rouge acceptée (charges × 0,95 arrondies au matériel vers le bas, jamais sous la
 * charge minimale, D-170, sur TOUS les exercices) PLUS une série de travail de moins sur les exercices SECONDAIRES seulement (§ 11.3 ;
 * secondaire = `kind === 'isolation'`, même prédicat que la récupération basse générale), jamais sous une. Les principaux gardent leurs séries.
 */

const ISO_CURL = { ...CURL, kind: 'isolation' as const };
const ISO_PLANK = { ...PLANK, kind: 'isolation' as const };
const LIGHT = lightenSnapshot(20, CFG);
const top = [session(3, 100, [10, 10, 10])];

describe('offre et snapshot', () => {
  it('Recovery finie ≤ 33 : offre ; au-delà, nulle, absente, NaN, infinie ou négative : jamais', () => {
    expect(CFG.lowRecovery).toBe(33);
    for (const r of [0, 20, 33]) expect(canLighten(r, CFG)).toBe(true);
    for (const r of [33.4, 34, 100, null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1]) expect(canLighten(r, CFG)).toBe(false);
  });

  it('snapshot : journée rouge acceptée et séance allégée ; aucun sans offre', () => {
    expect(lightenSnapshot(20, CFG)).toEqual({ recovery: 20, sleepHours: null, restingHrDelta: null, redDay: true, lightened: true });
    expect(lightenSnapshot(34, CFG)).toBeNull();
    expect(lightenSnapshot(null, CFG)).toBeNull();
    expect(lightenSnapshot(Number.NaN, CFG)).toBeNull();
  });

  it('séries d’un secondaire : une de moins, jamais sous une (D-1105)', () => {
    expect(LIGHTEN_SET_CUT).toBe(1);
    expect([0, 1, 2, 3, 4, 5, 8].map(lightenedSetCount)).toEqual([0, 1, 1, 2, 3, 4, 7]);
  });

  it('secondaire = isolation (prédicat partagé avec la récupération basse) ; composé ou absent : principal', () => {
    expect(isSecondaryExercise('isolation')).toBe(true);
    expect(isSecondaryExercise('compound')).toBe(false);
    expect(isSecondaryExercise(undefined)).toBe(false);
  });
});

describe('prescription d’une séance allégée : principaux', () => {
  it('principal 4 séries → 4, 100 kg → 95 kg, phrase de la journée rouge', () => {
    const p = prescribe(input({ history: [session(3, 100, [10, 10, 10, 10])], target: target(8, 10, 4), recovery: LIGHT }));
    expect(p.loadKg).toBe(95);
    expect(p.sets).toEqual([{ reps: 10, loadKg: 95 }, { reps: 10, loadKg: 95 }, { reps: 10, loadKg: 95 }, { reps: 10, loadKg: 95 }]);
    expect(p.deltaKg).toBe(-5);
    expect(p.reasons).toEqual(expect.arrayContaining(['recovery-low', 'recovery-red-day']));
    expect(p.reasons).not.toContain('recovery-set-removed');
    expect(explainPrescription(p)).toEqual({ key: 'redDay', params: { cut: 5, delta: 5 } });
    expect(constraintAlerts(p)).toEqual([]);
  });

  it('pas de double baisse : principal identique à la journée rouge seule (× 0,95 une fois, mêmes séries)', () => {
    for (const load of [100, 142.5, 60, 47.5, 22.5, 20]) {
      const red = prescribe(input({ history: [session(3, load, [8, 8, 8])], recovery: redDaySnapshot(33, 'accepted', CFG) }));
      const light = prescribe(input({ history: [session(3, load, [8, 8, 8])], recovery: lightenSnapshot(33, CFG) }));
      expect(light).toEqual(red);
    }
  });

  it('séance de composés seuls (barre, poids du corps, chrono sans type) : aucune série en moins', () => {
    const bench = prescribe(input({ history: top, recovery: LIGHT }));
    const bw = prescribe(input({ exercise: PUSH_UP, equipment: BODYWEIGHT_ONLY, target: target(8, 15), history: [bwSession(3, null, [15, 15, 15])], recovery: LIGHT }));
    const plank = prescribe(input({ exercise: PLANK, target: target(45, 45), history: [timedSession(3, [45, 45, 45])], recovery: LIGHT }));
    for (const p of [bench, bw, plank]) {
      expect(p.sets).toHaveLength(3);
      expect(p.reasons).not.toContain('recovery-set-removed');
    }
    expect(bench.loadKg).toBe(95);
    expect(explainPrescription(bw).key).toBe('redDayNoLoad');
  });

  it('exercice assisté (composé) : assistance maintenue, séries gardées', () => {
    const assisted = { id: 'pull-up-assisted', metric: 'load-reps', equipment: ['pull-up-bar'], kind: 'compound', assisted: true, bodyweightFraction: 1 } as const;
    for (const bodyweightKg of [80, null]) {
      const p = prescribe(input({ exercise: assisted, bodyweightKg, history: [session(3, 30, [10, 10, 10])], recovery: LIGHT }));
      expect(p.loadKg).toBe(30);
      expect(p.sets).toHaveLength(3);
      expect(explainPrescription(p)).toEqual({ key: 'redDayHeld', params: {} });
    }
  });

  it('principal en décharge : séries de la décharge (4 → 2) gardées, × 0,8 × 0,95', () => {
    const p = prescribe(input({ history: [session(3, 100, [8, 8, 8, 8])], target: target(8, 10, 4), recovery: LIGHT, deload: true }));
    expect(p.headline).toBe('deload');
    expect(p.loadKg).toBe(75);
    expect(p.sets).toHaveLength(2);
    expect(constraintAlerts(p)).toEqual([{ key: 'alertRedDay', params: { cut: 5 } }]);
  });
});

describe('prescription d’une séance allégée : secondaires (isolation)', () => {
  it('isolation 4 séries → 3, haltères 40 → 38 kg, dit « séance allégée »', () => {
    const p = prescribe(input({ exercise: ISO_CURL, history: [session(3, 40, [10, 10, 10, 10])], target: target(8, 12, 4), recovery: LIGHT }));
    expect(p.loadKg).toBe(38);
    expect(p.sets).toHaveLength(3);
    expect(p.reasons).toContain('recovery-set-removed');
    expect(explainPrescription(p)).toEqual({ key: 'lightened', params: { cut: 5, delta: 2 } });
  });

  it('isolation 3 → 2 (une seule série retirée, pas deux) ; isolation à une série : 1 → 1, phrase de la journée rouge', () => {
    expect(prescribe(input({ exercise: ISO_CURL, history: [session(3, 40, [10, 10, 10])], target: target(8, 12), recovery: LIGHT })).sets).toHaveLength(2);
    const one = prescribe(input({ exercise: ISO_CURL, history: [session(3, 40, [10])], target: target(8, 12, 1), recovery: LIGHT }));
    expect(one.sets).toEqual([{ reps: 10, loadKg: 38 }]);
    expect(one.reasons).not.toContain('recovery-set-removed');
    expect(explainPrescription(one)).toEqual({ key: 'redDay', params: { cut: 5, delta: 2 } });
  });

  it('charge minimale atteinte (haltères 2 kg) : maintenue, une série de moins, « séance allégée, charge maintenue »', () => {
    const p = prescribe(input({ exercise: ISO_CURL, history: [session(3, 2, [10, 10, 10])], target: target(8, 12), recovery: LIGHT }));
    expect(p.loadKg).toBe(2);
    expect(p.sets).toHaveLength(2);
    expect(explainPrescription(p)).toEqual({ key: 'lightenedHeld', params: {} });
  });

  it('isolation en décharge : séries ÷ 2 puis une de moins (4 → 2 → 1), alerte « séance allégée »', () => {
    const p = prescribe(input({ exercise: ISO_CURL, history: [session(3, 40, [10, 10, 10, 10])], target: target(8, 12, 4), recovery: LIGHT, deload: true }));
    expect(p.headline).toBe('deload');
    expect(p.loadKg).toBe(30); // 40 × 0,8 × 0,95 = 30,4 → 30
    expect(p.sets).toHaveLength(1);
    expect(constraintAlerts(p)).toEqual([{ key: 'alertLightened', params: { cut: 5 } }]);
  });

  it('décision d’Ali en référence (isolation) : 20 kg × 10 · 10 · 10 → 18 kg × 10 · 10', () => {
    const decided = { decidedAt: daysAgo(1), accepted: false, loadKg: 20, reps: [10, 10, 10] };
    const p = prescribe(input({ exercise: ISO_CURL, target: target(8, 12), history: [session(3, 20, [10, 10, 10])], lastDecision: decided, recovery: LIGHT }));
    expect(p.loadKg).toBe(18);
    expect(p.sets.map((s) => s.reps)).toEqual([10, 10]);
    expect(explainPrescription(p)).toEqual({ key: 'lightened', params: { cut: 5, delta: 2 } });
  });

  it('isolation sans charge (chrono) : mêmes valeurs, une série de moins, historique ou décision', () => {
    const timed = prescribe(input({ exercise: ISO_PLANK, target: target(45, 45), history: [timedSession(3, [45, 45, 45])], recovery: LIGHT }));
    expect(timed.sets.map((s) => s.reps)).toEqual([45, 45]);
    expect(explainPrescription(timed).key).toBe('lightenedNoLoad');
    const decided = prescribe(input({ exercise: ISO_PLANK, target: target(45, 45), history: [timedSession(3, [45, 45, 45])], lastDecision: { decidedAt: daysAgo(1), accepted: false, loadKg: 0, reps: [50, 50, 50] }, recovery: LIGHT }));
    expect(decided.sets.map((s) => s.reps)).toEqual([50, 50]);
  });
});

describe('cas limites', () => {
  it('sans historique (« À saisir ») : rien retiré, le moteur ne propose rien', () => {
    const p = prescribe(input({ exercise: ISO_CURL, history: [], recovery: LIGHT }));
    expect(p.status).toBe('to-enter');
    expect(p.sets).toHaveLength(3);
  });

  it('« allégée » sans journée rouge (snapshot à la main) : aucun effet propre', () => {
    const plain = { recovery: 0, sleepHours: null, restingHrDelta: null };
    const iso = { exercise: ISO_CURL, target: target(8, 12), history: [session(3, 40, [10, 10, 10])] };
    expect(prescribe(input({ ...iso, recovery: { ...plain, lightened: true } }))).toEqual(prescribe(input({ ...iso, recovery: plain })));
  });

  it('déterminisme, monotonie, ordre normatif : jamais plus lourd ni plus long que la journée rouge seule', () => {
    for (const exercise of [undefined, ISO_CURL]) {
      for (const load of [20, 40, 60, 100]) {
        for (const reps of [[8, 8, 8], [10, 10, 10, 10], [6, 5]]) {
          const args = { ...(exercise === undefined ? {} : { exercise }), history: [session(3, load, reps)], target: target(6, 12, reps.length) };
          const a = prescribe(input({ ...args, recovery: LIGHT }));
          expect(prescribe(input({ ...args, recovery: LIGHT }))).toEqual(a);
          const red = prescribe(input({ ...args, recovery: redDaySnapshot(20, 'accepted', CFG) }));
          expect(a.loadKg ?? 0).toBeLessThanOrEqual(red.loadKg ?? 0);
          expect(a.sets.length).toBe(exercise === undefined ? reps.length : Math.max(1, reps.length - 1));
          const ranks = a.reasons.map((r) => REASON_ORDER.indexOf(r));
          expect(ranks.every((r) => r >= 0)).toBe(true);
          expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
        }
      }
    }
  });
});
