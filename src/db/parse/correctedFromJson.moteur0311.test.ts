import { describe, expect, it } from 'vitest';
import { parseCorrectedFrom, serializeCorrectedFrom } from './correctedFromJson';

/** MOTEUR-0311 (relecture, D-998) : texte `corrected_from` avec la distance d'avant (cinquième clé facultative). Valeurs inventées. */
describe('corrected_from et la distance', () => {
  it('aller-retour avec distanceM ; série sans distance : texte à quatre clés inchangé', () => {
    const withDistance = { reps: null, loadKg: 24, durationSec: null, rir: null, distanceM: 1200 };
    expect(serializeCorrectedFrom(withDistance)).toBe('{"reps":null,"loadKg":24,"durationSec":null,"rir":null,"distanceM":1200}');
    expect(parseCorrectedFrom(serializeCorrectedFrom(withDistance))).toEqual(withDistance);
    expect(serializeCorrectedFrom({ reps: 8, loadKg: 80, durationSec: null, rir: 2, distanceM: null })).toBe('{"reps":8,"loadKg":80,"durationSec":null,"rir":2}');
  });

  it('ancien texte sans la clé : lu, sans distance', () => {
    expect(parseCorrectedFrom('{"reps":8,"loadKg":80,"durationSec":null,"rir":null}')).toEqual({ reps: 8, loadKg: 80, durationSec: null, rir: null });
  });

  it('distance hors bornes ou d’un mauvais type : texte entier refusé (null)', () => {
    for (const bad of ['-1', '100001', '"20"', 'true']) expect(parseCorrectedFrom(`{"reps":null,"loadKg":24,"durationSec":null,"rir":null,"distanceM":${bad}}`)).toBeNull();
  });
});
