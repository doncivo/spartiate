import { describe, expect, it } from 'vitest';
import { BODY_ZONES, groupByZone, tierOf, type BodyZone } from './bodyMap';

/**
 * CARTE-0340 (D-1052, BL-224) : calculs purs de la carte du corps. La table de rattachement muscle → zone et les seuils des paliers sont
 * des paramètres (Q-CARTE-1 à 3 ouvertes, D-1110) ; valeurs inventées.
 */
const ZONE_OF: Readonly<Record<string, BodyZone>> = { pecs: 'chest', 'delt-a': 'shoulders', 'delt-b': 'shoulders', mollet: 'calves' };
const zoneOf = (id: string): BodyZone | null => ZONE_OF[id] ?? null;

describe('BODY_ZONES', () => {
  it('les 11 zones de la silhouette existante, dans l’ordre du dessin (face puis dos)', () => {
    expect(BODY_ZONES).toEqual(['chest', 'shoulders', 'biceps', 'forearms', 'abs', 'quadriceps', 'back', 'triceps', 'glutes', 'hamstrings', 'calves']);
  });
});

describe('groupByZone', () => {
  it('répartit chaque muscle dans sa zone, muscles triés par identifiant, zones dans l’ordre de BODY_ZONES', () => {
    const rows = [
      { muscleId: 'delt-b', value: 40 },
      { muscleId: 'pecs', value: 90 },
      { muscleId: 'delt-a', value: 70 },
    ];
    const result = groupByZone(rows, zoneOf);
    expect(result.zones.map((z) => z.zone)).toEqual(['chest', 'shoulders']);
    expect(result.zones[1]?.muscles.map((m) => m.muscleId)).toEqual(['delt-a', 'delt-b']);
    expect(result.zones[0]?.muscles).toEqual([{ muscleId: 'pecs', value: 90 }]);
    expect(result.unplaced).toEqual([]);
  });

  it('un muscle sans zone est mis à part, jamais deviné', () => {
    const result = groupByZone([{ muscleId: 'inconnu', value: 10 }, { muscleId: 'mollet', value: 5 }], zoneOf);
    expect(result.zones.map((z) => z.zone)).toEqual(['calves']);
    expect(result.unplaced).toEqual([{ muscleId: 'inconnu', value: 10 }]);
  });

  it('aucune ligne : aucune zone (une zone sans muscle n’est pas inventée)', () => {
    expect(groupByZone([], zoneOf)).toEqual({ zones: [], unplaced: [] });
  });

  it('n’altère pas les entrées', () => {
    const rows = Object.freeze([Object.freeze({ muscleId: 'delt-b', value: 1 }), Object.freeze({ muscleId: 'delt-a', value: 2 })]);
    groupByZone(rows, zoneOf);
    expect(rows.map((r) => r.muscleId)).toEqual(['delt-b', 'delt-a']);
  });
});

describe('tierOf', () => {
  const bounds = [50, 100] as const;
  it('palier = nombre de seuils atteints (bornes comprises côté haut)', () => {
    expect(tierOf(0, bounds)).toBe(0);
    expect(tierOf(49, bounds)).toBe(0);
    expect(tierOf(50, bounds)).toBe(1);
    expect(tierOf(99, bounds)).toBe(1);
    expect(tierOf(100, bounds)).toBe(2);
  });
  it('sans seuil : palier 0 ; valeur non finie : null', () => {
    expect(tierOf(12, [])).toBe(0);
    expect(tierOf(Number.NaN, bounds)).toBeNull();
  });
  it('seuils non croissants : refusés', () => {
    expect(() => tierOf(10, [20, 10])).toThrow();
  });
});
