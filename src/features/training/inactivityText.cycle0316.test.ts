import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRESSION_CONFIG as CFG } from '../../domain/training/config';
import { inactivityPauseDays } from '../../domain/training/constraints';
import { progressionFr } from '../../i18n/fr.progression';
import { alertText, explanationText, inactivityPauseText } from '../../i18n/progressionText';

/**
 * CYCLE-0316 (B2) : les textes d'inactivité disent la durée de la configuration (paramètre `{pause}`), jamais une durée écrite en dur. Si
 * `detrainStartDays` change, la phrase suit ; ce test échoue si un texte remet une durée fixe.
 */
describe('CYCLE-0316 : textes d’inactivité alignés sur la configuration', () => {
  const keys = (Object.keys(progressionFr) as (keyof typeof progressionFr)[]).filter((k) => /Inactivity/.test(k));

  it('chaque texte d’inactivité porte {pause} et aucune durée en dur', () => {
    expect(keys.length).toBeGreaterThanOrEqual(7);
    for (const key of keys) {
      expect(progressionFr[key]).toContain('{pause}');
      expect(progressionFr[key]).not.toMatch(/\d+\s*(semaines?|jours?)/);
    }
  });

  it('durée écrite en semaines si elle tombe juste, sinon en jours', () => {
    expect(inactivityPauseText(21)).toBe('3 semaines');
    expect(inactivityPauseText(7)).toBe('1 semaine');
    expect(inactivityPauseText(17)).toBe('17 jours');
  });

  it('la configuration par défaut donne la phrase dite ; une autre configuration change la phrase', () => {
    const days = inactivityPauseDays(CFG);
    const text = inactivityPauseText(days);
    expect(alertText({ key: 'alertInactivity', params: { cut: 2, pause: days } })).toBe(`Pause de ${text} ou plus : charge réduite de 2 %.`);
    const other = inactivityPauseDays({ ...CFG, detrainStartDays: CFG.detrainStartDays + 7 });
    expect(inactivityPauseText(other)).not.toBe(text);
    expect(alertText({ key: 'alertInactivity', params: { cut: 2, pause: other } })).toContain(`Pause de ${inactivityPauseText(other)} ou plus`);
    expect(explanationText({ key: 'inactivity', params: { delta: 2, cut: 2, pause: 17 } }, null)).toBe('−2 kg (−2 %) : reprise après une pause de 17 jours ou plus sur ce muscle.');
  });
});
