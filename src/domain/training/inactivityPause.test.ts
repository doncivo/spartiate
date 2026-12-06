import { describe, expect, it } from 'vitest';
import { LEG_PRESS, input, session } from '../../../tests/fixtures/training/progression';
import { DEFAULT_PROGRESSION_CONFIG as CFG } from './config';
import { inactivityCut, inactivityPauseDays } from './constraints';
import { constraintAlerts, explainPrescription } from './explain';
import { prescribe } from './prescribe';

/**
 * CYCLE-0316 (B2, demande d'Ali du 06/12) : la durée de pause dite par les textes d'inactivité vient de la configuration active
 * (`detrainStartDays`), jamais écrite en dur. Elle vaut le premier jour où la décote s'applique (une semaine complète au-delà du seuil).
 */
describe('CYCLE-0316 : durée de pause de la décote d’inactivité', () => {
  it('premier jour où la décote s’applique, tiré de la configuration', () => {
    for (const detrainStartDays of [7, 10, 14, 21, 30]) {
      const config = { ...CFG, detrainStartDays };
      const days = inactivityPauseDays(config);
      expect(inactivityCut(days - 1, config)).toBe(0);
      expect(inactivityCut(days, config)).toBeGreaterThan(0);
    }
    expect(inactivityPauseDays(CFG)).toBe(CFG.detrainStartDays + 7);
  });

  it('la phrase et l’alerte portent la durée de la configuration active (réglage par exercice compris)', () => {
    const p = prescribe(input({ exercise: LEG_PRESS, history: [session(28, 100, [8, 8, 8])] }));
    expect(explainPrescription(p)).toEqual({ key: 'inactivity', params: { delta: 2, cut: 2, pause: inactivityPauseDays(CFG) } });
    const tuned = prescribe(input({ exercise: { ...LEG_PRESS, configOverrides: { detrainStartDays: 10 } }, history: [session(28, 100, [8, 8, 8])] }));
    expect(explainPrescription(tuned).params).toMatchObject({ pause: 17 });
    expect(constraintAlerts({ ...p, headline: 'position' })).toEqual([{ key: 'alertInactivity', params: { cut: 2, pause: inactivityPauseDays(CFG) } }]);
  });
});
