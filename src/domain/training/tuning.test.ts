import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRESSION_CONFIG as CFG, TUNABLE_BOUNDS, type TunableKey } from './config';
import { TUNABLE_FIELDS, overridesFromForm, tunableDisplay } from './tuning';

/** MOTEUR-0307 (§ 11, D-902) : formulaire des surcharges par exercice (valeurs affichées ↔ valeurs du moteur). Pur, synthétique. */
describe('MOTEUR-0307 : réglages du moteur par exercice', () => {
  it('chaque constante ajustable a un champ, dans l’ordre de `TUNABLE_BOUNDS`', () => {
    expect(TUNABLE_FIELDS.map((f) => f.key)).toEqual(Object.keys(TUNABLE_BOUNDS));
  });

  it('fractions affichées en pourcentage, autres valeurs telles quelles ; bornes affichées converties', () => {
    expect(tunableDisplay('deloadLoad', CFG.deloadLoad)).toBe(80);
    expect(tunableDisplay('maxGainPerSession', 0.075)).toBe(7.5);
    expect(tunableDisplay('unknownIncrementKg', 2.5)).toBe(2.5);
    expect(tunableDisplay('stallSessions', 3)).toBe(3);
    expect(TUNABLE_FIELDS.find((f) => f.key === 'maxGainPerSession')).toMatchObject({ unit: 'percent', min: 1, max: 10 });
  });

  it('formulaire → surcharges : champ vide ou égal à la valeur par défaut, aucune surcharge ; hors bornes ou non entier, refusé', () => {
    expect(overridesFromForm({ maxGainPerSession: 5, deloadLoad: 80, stallSessions: null })).toEqual({ ok: true, overrides: { maxGainPerSession: 0.05 } });
    expect(overridesFromForm({})).toEqual({ ok: true, overrides: {} });
    expect(overridesFromForm({ maxGainPerSession: 15, stallSessions: 2.5, deloadLoad: 70 })).toEqual({ ok: false, invalid: ['maxGainPerSession', 'stallSessions'] });
    expect(overridesFromForm({ timeStepMaxSec: 10, unknownIncrementKg: 1.25 })).toEqual({ ok: true, overrides: { unknownIncrementKg: 1.25, timeStepMaxSec: 10 } });
  });

  it('aller-retour : toute valeur affichée dans les bornes redonne une surcharge admise par `TUNABLE_BOUNDS`', () => {
    for (const f of TUNABLE_FIELDS) {
      for (const shown of [f.min, f.max]) {
        const r = overridesFromForm({ [f.key]: shown } as Partial<Record<TunableKey, number>>);
        expect(r.ok).toBe(true);
        const v = r.ok ? r.overrides[f.key] : undefined;
        if (v !== undefined) expect(v).toBeGreaterThanOrEqual(TUNABLE_BOUNDS[f.key].min - 1e-12);
        if (v !== undefined) expect(v).toBeLessThanOrEqual(TUNABLE_BOUNDS[f.key].max + 1e-12);
      }
    }
  });
});
