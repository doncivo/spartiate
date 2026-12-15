import { describe, expect, it } from 'vitest';
import { BODYWEIGHT_ONLY, bwSession, CURL, daysAgo, input, PLANK, PUSH_UP, session, target, timedSession } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as CFG, REASON_ORDER } from './config';
import { constraintAlerts, explainPrescription } from './explain';
import { canLighten, LIGHTEN_SET_CUT, lightenedSetCount, lightenSnapshot } from './lighten';
import { prescribe } from './prescribe';
import { redDaySnapshot } from './redDay';

/**
 * ALLEGER-0330 (BL-207, D-1027, D-1032 seuil 33, D-1105) : « Alléger la séance ». Vecteurs inventés. Une séance allégée est une journée
 * rouge acceptée (charges × 0,95 arrondies au matériel vers le bas, jamais sous la charge minimale, D-170) PLUS une série de travail de moins
 * par exercice, jamais sous une (D-1105). Sans Recovery finie ≤ 33 : aucune proposition, aucun snapshot.
 */

const ISO_CURL = { ...CURL, kind: 'isolation' as const };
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

  it('séries : une de moins, jamais sous une (D-1105)', () => {
    expect(LIGHTEN_SET_CUT).toBe(1);
    expect([0, 1, 2, 3, 4, 5, 8].map(lightenedSetCount)).toEqual([0, 1, 1, 2, 3, 4, 7]);
  });
});

describe('prescription d’une séance allégée', () => {
  it('barre 100 kg × 10 · 10 · 10 → 95 kg × 10 · 10, dit « séance allégée »', () => {
    const p = prescribe(input({ history: top, recovery: LIGHT }));
    expect(p.loadKg).toBe(95);
    expect(p.sets).toEqual([{ reps: 10, loadKg: 95 }, { reps: 10, loadKg: 95 }]);
    expect(p.deltaKg).toBe(-5);
    expect(p.headline).toBe('recovery-low');
    expect(p.reasons).toEqual(expect.arrayContaining(['recovery-low', 'recovery-red-day', 'recovery-set-removed']));
    expect(explainPrescription(p)).toEqual({ key: 'lightened', params: { cut: 5, delta: 5 } });
    expect(constraintAlerts(p)).toEqual([]);
  });

  it('pas de double baisse : mêmes charges que la journée rouge seule (× 0,95 une fois), une série de moins', () => {
    for (const load of [100, 142.5, 60, 47.5, 22.5, 20]) {
      const red = prescribe(input({ history: [session(3, load, [8, 8, 8])], recovery: redDaySnapshot(33, 'accepted', CFG) }));
      const light = prescribe(input({ history: [session(3, load, [8, 8, 8])], recovery: lightenSnapshot(33, CFG) }));
      expect(light.loadKg).toBe(red.loadKg);
      expect(light.sets).toHaveLength(red.sets.length - 1);
    }
  });

  it('isolation : haltères 40 → 38 kg, 3 → 2 séries (une seule série retirée, pas deux)', () => {
    const p = prescribe(input({ exercise: ISO_CURL, history: [session(3, 40, [10, 10, 10])], target: target(8, 12), recovery: LIGHT }));
    expect(p.loadKg).toBe(38);
    expect(p.sets).toHaveLength(2);
  });

  it('exercice à une série : aucune série retirée, phrase de la journée rouge', () => {
    const p = prescribe(input({ history: [session(3, 100, [10])], target: target(8, 10, 1), recovery: LIGHT }));
    expect(p.sets).toEqual([{ reps: 10, loadKg: 95 }]);
    expect(p.reasons).not.toContain('recovery-set-removed');
    expect(explainPrescription(p)).toEqual({ key: 'redDay', params: { cut: 5, delta: 5 } });
  });

  it('charge minimale atteinte (barre seule 20 kg) : maintenue, une série de moins, « séance allégée, charge maintenue »', () => {
    const p = prescribe(input({ history: [session(3, 20, [10, 10, 10])], recovery: LIGHT }));
    expect(p.loadKg).toBe(20);
    expect(p.sets).toHaveLength(2);
    expect(explainPrescription(p)).toEqual({ key: 'lightenedHeld', params: {} });
  });

  it('exercice assisté : assistance maintenue, une série de moins', () => {
    const assisted = { id: 'pull-up-assisted', metric: 'load-reps', equipment: ['pull-up-bar'], kind: 'compound', assisted: true, bodyweightFraction: 1 } as const;
    for (const bodyweightKg of [80, null]) {
      const p = prescribe(input({ exercise: assisted, bodyweightKg, history: [session(3, 30, [10, 10, 10])], recovery: LIGHT }));
      expect(p.loadKg).toBe(30);
      expect(p.sets).toHaveLength(2);
      expect(explainPrescription(p)).toEqual({ key: 'lightenedHeld', params: {} });
    }
  });

  it('deload : séries ÷ 2 puis une de moins (4 → 2 → 1), charges × 0,8 × 0,95, alerte « séance allégée »', () => {
    const p = prescribe(input({ history: [session(3, 100, [8, 8, 8, 8])], target: target(8, 10, 4), recovery: LIGHT, deload: true }));
    expect(p.headline).toBe('deload');
    expect(p.loadKg).toBe(75);
    expect(p.sets).toHaveLength(1);
    expect(constraintAlerts(p)).toEqual([{ key: 'alertLightened', params: { cut: 5 } }]);
  });

  it('décision d’Ali en référence : 110 kg × 8 · 8 · 8 → 102,5 kg × 8 · 8', () => {
    const decided = { decidedAt: daysAgo(1), accepted: false, loadKg: 110, reps: [8, 8, 8] };
    const p = prescribe(input({ history: top, lastDecision: decided, recovery: LIGHT }));
    expect(p.loadKg).toBe(102.5);
    expect(p.sets.map((s) => s.reps)).toEqual([8, 8]);
    expect(explainPrescription(p)).toEqual({ key: 'lightened', params: { cut: 5, delta: 7.5 } });
  });

  it('poids du corps et chrono : mêmes valeurs, une série de moins', () => {
    const bw = prescribe(input({ exercise: PUSH_UP, equipment: BODYWEIGHT_ONLY, target: target(8, 15), history: [bwSession(3, null, [15, 15, 15])], recovery: LIGHT }));
    expect(bw.sets.map((s) => s.reps)).toEqual([15, 15]);
    expect(bw.reasons).toContain('recovery-set-removed');
    expect(explainPrescription(bw).key).toBe('lightenedNoLoad');
    const timed = prescribe(input({ exercise: PLANK, target: target(45, 45), history: [timedSession(3, [45, 45, 45])], recovery: LIGHT }));
    expect(timed.sets.map((s) => s.reps)).toEqual([45, 45]);
    expect(explainPrescription(timed).key).toBe('lightenedNoLoad');
    const decided = prescribe(input({ exercise: PLANK, target: target(45, 45), history: [timedSession(3, [45, 45, 45])], lastDecision: { decidedAt: daysAgo(1), accepted: false, loadKg: 0, reps: [50, 50, 50] }, recovery: LIGHT }));
    expect(decided.sets.map((s) => s.reps)).toEqual([50, 50]);
  });

  it('sans historique (« À saisir ») : rien retiré, le moteur ne propose rien', () => {
    const p = prescribe(input({ history: [], recovery: LIGHT }));
    expect(p.status).toBe('to-enter');
    expect(p.sets).toHaveLength(3);
  });

  it('« allégée » sans journée rouge (snapshot à la main) : aucun effet propre', () => {
    const plain = { recovery: 0, sleepHours: null, restingHrDelta: null };
    expect(prescribe(input({ history: top, recovery: { ...plain, lightened: true } }))).toEqual(prescribe(input({ history: top, recovery: plain })));
  });

  it('déterminisme, monotonie, ordre normatif : jamais plus lourd ni plus long que la journée rouge seule', () => {
    for (const load of [20, 47.5, 60, 100, 142.5]) {
      for (const reps of [[8, 8, 8], [10, 10, 10, 10], [6, 5]]) {
        const args = { history: [session(3, load, reps)], target: target(6, 10, reps.length) };
        const a = prescribe(input({ ...args, recovery: LIGHT }));
        expect(prescribe(input({ ...args, recovery: LIGHT }))).toEqual(a);
        const red = prescribe(input({ ...args, recovery: redDaySnapshot(20, 'accepted', CFG) }));
        expect(a.loadKg ?? 0).toBeLessThanOrEqual(red.loadKg ?? 0);
        expect(a.sets.length).toBe(Math.max(1, reps.length - 1));
        const ranks = a.reasons.map((r) => REASON_ORDER.indexOf(r));
        expect(ranks.every((r) => r >= 0)).toBe(true);
        expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
      }
    }
  });
});
