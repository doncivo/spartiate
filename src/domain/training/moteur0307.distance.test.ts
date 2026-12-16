import { describe, expect, it } from 'vitest';
import { BODYWEIGHT_ONLY, FARMER, SALLE_COMPLETE, daysAgo, distanceSession, input, target } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as CFG, ENGINE_VERSION } from './config';
import { explainPrescription } from './explain';
import { distanceStepM, prescribe } from './prescribe';
import { prescriptionInputOf } from './prescriptionInput';
import { validateSetEntry, draftEntryPatch } from './session';
import type { Exercise } from './types';

/**
 * MOTEUR-0307 (BL-112, D-900) : métrique « distance » du moteur (portés : charge tenue × mètres). Vecteurs d'abord, données SYNTHÉTIQUES.
 * Double progression en mètres à charge constante ; haut de plage partout : cran de charge suivant et retour au bas de plage, si le travail
 * (charge × mètres) ne monte pas de plus de 10 % ; sinon un pas de mètres sur chaque série. Aucun 1RM.
 */

const ladderInput = (meters: readonly (number | null)[], loadKg: number | null = 20, over = {}) =>
  input({ exercise: FARMER, target: target(20, 40), history: [distanceSession(3, loadKg, meters)], ...over });

describe('MOTEUR-0307 : distance, vecteurs', () => {
  it('ENGINE_VERSION 6 → 7 (D-901) : les exercices de distance sont prescrits', () => {
    expect(ENGINE_VERSION).toBe(8); // PROG-0341 (D-1300) : 7 → 8.
    expect(prescribe(ladderInput([30, 30, 30])).engineVersion).toBe(8);
  });

  it('pas de mètres : 10 % arrondi en dessous, au moins 1 m (surcharge `maxGainPerSession` comprise)', () => {
    expect(distanceStepM(30, CFG)).toBe(3);
    expect(distanceStepM(20, CFG)).toBe(2);
    expect(distanceStepM(5, CFG)).toBe(1);
    expect(distanceStepM(100, { ...CFG, maxGainPerSession: 0.05 })).toBe(5);
  });

  it('nominal sous le haut de plage : la première série gagne un pas, charge maintenue, métrique « distance », aucun 1RM', () => {
    const p = prescribe(ladderInput([30, 30, 30]));
    expect(p.status).toBe('prescribed');
    expect(p.metric).toBe('distance');
    expect(p.headline).toBe('distance-ladder');
    expect(p.loadKg).toBe(20);
    expect(p.sets).toEqual([30 + 3, 30, 30].map((reps) => ({ reps, loadKg: 20 })));
    expect(p.ladderSetIndex).toBe(0);
    expect(p.reasons).toEqual(['history-reference', 'rep-ladder', 'distance-step']);
    expect(p.estimated1rmKg).toBeNull();
    expect(explainPrescription(p)).toEqual({ key: 'distanceLadder', params: { delta: 3, set: 1 } });
  });

  it('échelle plafonnée au haut de plage (38 m → 40 m, pas 41 m)', () => {
    const p = prescribe(ladderInput([38, 38, 36]));
    expect(p.sets.map((s) => s.reps)).toEqual([40, 38, 36]);
  });

  it('haut de plage partout : charge suivante de la grille (+2 kg, travail +10 % pile), retour au bas de plage', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(3, 20, [20, 20, 20])] }));
    expect(p.headline).toBe('increase');
    expect(p.loadKg).toBe(22);
    expect(p.deltaKg).toBe(2);
    expect(p.sets.map((s) => s.reps)).toEqual([20, 20, 20]);
    expect(p.reasons).toContain('top-reached');
    expect(explainPrescription(p)).toEqual({ key: 'distanceLoadIncrease', params: { delta: 2, sets: 3, m: 20 } });
  });

  it('plafond de 10 % : 10 → 12 kg ferait +20 % de travail, un pas de mètres sur chaque série à la place ; la séance suivante passe le cran', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(3, 10, [20, 20, 20])] }));
    expect(p.headline).toBe('distance-increase');
    expect(p.loadKg).toBe(10);
    expect(p.sets.map((s) => s.reps)).toEqual([22, 22, 22]);
    expect(p.reasons).toContain('gain-capped');
    expect(explainPrescription(p)).toEqual({ key: 'distanceIncrease', params: { delta: 2, sets: 3, m: 20 } });
    // 12 kg × 20 m = 240 ≤ 10 kg × 22 m × 1,1 = 242.
    const next = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(3, 10, [22, 22, 22])] }));
    expect(next.loadKg).toBe(12);
    expect(next.sets.map((s) => s.reps)).toEqual([20, 20, 20]);
  });

  it('maximum du matériel (haltères de 50 kg) ou aucune grille : pas de mètres, raison dite', () => {
    const max = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(3, 50, [20, 20, 20])] }));
    expect(max.loadKg).toBe(50);
    expect(max.reasons).toContain('equipment-max');
    expect(max.sets.map((s) => s.reps)).toEqual([22, 22, 22]);
    const none = prescribe(input({ exercise: FARMER, equipment: BODYWEIGHT_ONLY, target: target(20, 20), history: [distanceSession(3, 16, [20, 20, 20])] }));
    expect(none.loadKg).toBe(16);
    expect(none.reasons).toContain('increment-unknown');
    expect(none.sets.map((s) => s.reps)).toEqual([22, 22, 22]);
  });

  it('Dur au haut de plage : mêmes valeurs', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(3, 20, [20, 20, 20], { difficulty: 'hard' })] }));
    expect(p.headline).toBe('hold-hard');
    expect(p.loadKg).toBe(20);
    expect(p.sets.map((s) => s.reps)).toEqual([20, 20, 20]);
    expect(explainPrescription(p).key).toBe('holdHardNoLoad');
  });

  it('deload : moitié des séries, mêmes mètres, charge × 0,8 arrondie vers le bas à la grille', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 20), deload: true, history: [distanceSession(3, 22, [20, 20, 20])] }));
    expect(p.headline).toBe('deload');
    expect(p.deload).toBe(true);
    // 22 × 0,8 = 17,6 → 16 kg (haltères par 2 kg).
    expect(p.sets).toEqual([{ reps: 20, loadKg: 16 }]);
    expect(explainPrescription(p).key).toBe('deload');
  });

  it('pause de 3 semaines : mêmes valeurs, aucune hausse', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 20), history: [distanceSession(40, 20, [20, 20, 20])] }));
    expect(p.headline).toBe('inactivity');
    expect(p.loadKg).toBe(20);
    expect(p.sets.map((s) => s.reps)).toEqual([20, 20, 20]);
    expect(explainPrescription(p).key).toBe('inactivityNoLoad');
  });

  it('séance partielle (1 série sur 3 avec une distance) : ignorée, la précédente sert de référence', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 40), history: [distanceSession(6, 20, [30, 30, 30]), distanceSession(3, 20, [40, null, null])] }));
    expect(p.reasons).toContain('partial-session-ignored');
    expect(p.sets.map((s) => s.reps)).toEqual([33, 30, 30]);
  });

  it('sans historique : « à saisir », bas de plage en mètres, aucune charge', () => {
    const p = prescribe(input({ exercise: FARMER, target: target(20, 40) }));
    expect(p.status).toBe('to-enter');
    expect(p.metric).toBe('distance');
    expect(p.sets).toEqual([20, 20, 20].map((reps) => ({ reps, loadKg: null })));
  });

  it('séries d’avant MOTEUR-0307 (mètres saisis dans les répétitions, aucune distance) : les répétitions valent des mètres', () => {
    const legacy = distanceSession(3, 20, [null, null, null]);
    const p = prescribe(input({ exercise: FARMER, target: target(20, 40), history: [{ ...legacy, sets: legacy.sets.map((s) => ({ ...s, reps: 30 })) }] }));
    expect(p.reference?.reps).toEqual([30, 30, 30]);
    expect(p.sets.map((s) => s.reps)).toEqual([33, 30, 30]);
  });

  it('distance décimale arrondie au mètre ; distance nulle, négative ou absente : série inéligible', () => {
    const p = prescribe(ladderInput([29.6, 30.2, 30]));
    expect(p.reference?.reps).toEqual([30, 30, 30]);
    const bad = prescribe(ladderInput([0, -5, 30]));
    expect(bad.reasons).toContain('partial-session-ignored');
  });

  it('déterminisme et propriété : jamais plus de +10 % de travail ni de mètres par série, jamais de baisse hors contrainte', () => {
    for (let meters = 10; meters <= 60; meters += 5) {
      for (const load of [6, 10, 16, 24, 40]) {
        for (const t of [target(meters, meters), target(10, 60)]) {
          const a = prescribe(input({ exercise: FARMER, target: t, history: [distanceSession(3, load, [meters, meters, meters])] }));
          const b = prescribe(input({ exercise: FARMER, target: t, history: [distanceSession(3, load, [meters, meters, meters])] }));
          expect(a).toEqual(b);
          const ref = a.reference;
          expect(ref).not.toBeNull();
          const before = (ref?.loadKg ?? 0) * Math.max(...(ref?.reps ?? [0]));
          const after = (a.loadKg ?? 0) * Math.min(...a.sets.map((s) => s.reps));
          expect(after).toBeLessThanOrEqual(before * (1 + CFG.maxGainPerSession) + 1e-9);
          a.sets.forEach((s, i) => expect(s.reps - (ref?.reps[i] ?? 0)).toBeLessThanOrEqual(Math.max(1, Math.floor((ref?.reps[i] ?? 0) * CFG.maxGainPerSession))));
          expect(a.loadKg ?? 0).toBeGreaterThanOrEqual(load);
        }
      }
    }
  });

  it('surcharge par exercice passée par l’entrée de la séance (§ 11, D-902) : `maxGainPerSession` 5 % → pas de 1 m sur 30 m', () => {
    const farmer = { id: 'farmer-carry', metric: 'distance', equipment: ['dumbbell', 'kettlebell'], kind: 'compound', bodyweightFraction: null } as unknown as Exercise;
    const context = { history: [distanceSession(3, 20, [30, 30, 30])], reference: null, profile: null, lastPositionRank: null, bodyweightKg: null, configOverrides: { maxGainPerSession: 0.05 } };
    const args = { exerciseId: 'farmer-carry', exercise: farmer, context, equipment: SALLE_COMPLETE, target: target(20, 40), now: daysAgo(0), recovery: null, deload: false, positionRank: 1 } as const;
    const built = prescriptionInputOf(args);
    expect(built.exercise.configOverrides).toEqual({ maxGainPerSession: 0.05 });
    const p = prescribe(built);
    expect(p.activeConfig.maxGainPerSession).toBe(0.05);
    expect(p.sets.map((s) => s.reps)).toEqual([31, 30, 30]);
    // Sans surcharge : la configuration du moteur, même référence (aucune trace changée).
    const plain = prescriptionInputOf({ ...args, context: { ...context, configOverrides: {} } });
    expect(plain.exercise.configOverrides).toBeUndefined();
  });
});

describe('MOTEUR-0307 : saisie d’une série de distance', () => {
  it('une distance seule suffit à valider une série de travail ; bornes 0 < d ≤ 100 000 m', () => {
    expect(validateSetEntry({ reps: null, loadKg: 20, durationSec: null, rir: null, distanceM: 20 }, 'work')).toEqual([]);
    expect(validateSetEntry({ reps: null, loadKg: 20, durationSec: null, rir: null, distanceM: null }, 'work')).toEqual(['empty']);
    expect(validateSetEntry({ reps: null, loadKg: 20, durationSec: null, rir: null, distanceM: 0 }, 'work')).toContain('distance');
    expect(validateSetEntry({ reps: null, loadKg: 20, durationSec: null, rir: null, distanceM: 100_001 }, 'work')).toContain('distance');
    expect(validateSetEntry({ reps: null, loadKg: 20, durationSec: null, rir: null, distanceM: 12.5 }, 'work')).toEqual([]);
  });

  it('brouillon : la distance lisible est gardée, illisible n’écrit rien', () => {
    expect(draftEntryPatch({ loadKg: 20, distanceM: 25 })).toEqual({ loadKg: 20, distanceM: 25 });
    expect(draftEntryPatch({ distanceM: -1 })).toEqual({});
    expect(draftEntryPatch({ distanceM: null })).toEqual({ distanceM: null });
  });
});
