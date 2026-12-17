import { describe, expect, it } from 'vitest';
import { parseCorrectedFrom, serializeCorrectedFrom } from './correctedFromJson';

/**
 * MYO-0340 (relecture #354, point 4) : la valeur d'avant une correction garde les côtés gauche/droite d'une série unilatérale. Clés en fin de
 * texte, lues seulement si les deux sont des entiers valides ; un appareil plus ancien les ignore. Valeurs inventées.
 */
describe('corrected_from : côtés', () => {
  it('écrits seulement pour une série gauche/droite, relus tels quels', () => {
    const text = serializeCorrectedFrom({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } });
    expect(text).toBe('{"reps":8,"loadKg":20,"durationSec":null,"rir":null,"sideLeft":10,"sideRight":8}');
    expect(parseCorrectedFrom(text)).toEqual({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } });
    expect(serializeCorrectedFrom({ reps: 8, loadKg: 20, durationSec: null, rir: null })).toBe('{"reps":8,"loadKg":20,"durationSec":null,"rir":null}');
  });

  it('un seul côté, ou un côté hors bornes : côtés ignorés, le reste lu', () => {
    expect(parseCorrectedFrom('{"reps":8,"loadKg":20,"durationSec":null,"rir":null,"sideLeft":10}')).toEqual({ reps: 8, loadKg: 20, durationSec: null, rir: null });
    expect(parseCorrectedFrom('{"reps":8,"loadKg":20,"durationSec":null,"rir":null,"sideLeft":0,"sideRight":8}')).toEqual({ reps: 8, loadKg: 20, durationSec: null, rir: null });
  });
});
