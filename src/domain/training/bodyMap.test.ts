import { describe, expect, it } from 'vitest';
import { BODY_ZONES, groupByZone, MUSCLE_ZONE, recoveryTier, recoveryZones, tierOf, volumeZones, zoneOfMuscle, type BodyZone } from './bodyMap';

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

describe('CARTE-0340 : table muscle → zone (D-1238)', () => {
  it('chaque muscle du catalogue a une zone, aucune zone en trop', async () => {
    const catalog = (await import('../../../content/exercises/muscles.json')).default as { readonly muscles: readonly { readonly id: string }[] };
    const ids = catalog.muscles.map((m) => m.id);
    expect(ids.filter((id) => zoneOfMuscle(id) === null)).toEqual([]);
    expect(Object.keys(MUSCLE_ZONE).sort()).toEqual([...ids].sort());
  });
  it('rattachements proposés en Q-CARTE-1 (A)', () => {
    expect(['lats', 'middle-traps', 'upper-traps', 'trapezius', 'erector-spinae', 'lower-back'].map(zoneOfMuscle)).toEqual(Array(6).fill('back'));
    expect(['front-delts', 'middle-delts', 'rear-delts', 'deltoids', 'rotator-cuff', 'shoulders'].map(zoneOfMuscle)).toEqual(Array(6).fill('shoulders'));
    expect(['biceps', 'brachialis'].map(zoneOfMuscle)).toEqual(['biceps', 'biceps']);
    expect(['brachioradialis', 'forearms', 'forearm-flexors'].map(zoneOfMuscle)).toEqual(['forearms', 'forearms', 'forearms']);
    expect(['quads', 'adductors'].map(zoneOfMuscle)).toEqual(['quadriceps', 'quadriceps']);
    expect(['glutes', 'gluteus-medius', 'gluteus-minimus'].map(zoneOfMuscle)).toEqual(['glutes', 'glutes', 'glutes']);
    expect(['calves', 'gastrocnemius', 'soleus', 'tibialis-anterior', 'toe-extensors'].map(zoneOfMuscle)).toEqual(Array(5).fill('calves'));
    expect(['abs', 'obliques', 'quadratus-lumborum', 'hip-flexors'].map(zoneOfMuscle)).toEqual(Array(4).fill('abs'));
    expect([zoneOfMuscle('chest'), zoneOfMuscle('triceps'), zoneOfMuscle('hamstrings')]).toEqual(['chest', 'triceps', 'hamstrings']);
    expect(zoneOfMuscle('toString')).toBeNull();
  });
});

describe('CARTE-0340 : récupération par zone (D-1239)', () => {
  const row = (muscleId: string, percent: number) => ({ muscleId, percent });
  it('paliers : < 50 à ménager, 50 à 99 en récupération, 100 récupéré', () => {
    expect([0, 49, 50, 99, 100].map(recoveryTier)).toEqual(['spare', 'spare', 'recovering', 'recovering', 'recovered']);
  });
  it('la zone prend son muscle le moins récupéré ; zone sans ligne : aucun palier (pas de séance récente)', () => {
    const zones = recoveryZones([row('front-delts', 80), row('rear-delts', 40), row('chest', 100)]);
    expect(zones.map((z) => z.zone)).toEqual([...BODY_ZONES]);
    const shoulders = zones.find((z) => z.zone === 'shoulders');
    expect(shoulders?.tier).toBe('spare');
    expect(shoulders?.lead?.muscleId).toBe('rear-delts');
    expect(shoulders?.muscles.map((m) => m.muscleId)).toEqual(['front-delts', 'rear-delts']);
    expect(zones.find((z) => z.zone === 'chest')?.tier).toBe('recovered');
    expect(zones.find((z) => z.zone === 'calves')).toEqual({ zone: 'calves', tier: null, lead: null, muscles: [] });
  });
});

describe('CARTE-0340 : volume par zone (D-1240)', () => {
  const muscle = (muscleId: string, perWeek: number[]) => ({ muscleId, perWeek, total: perWeek.reduce((a, b) => a + b, 0) });
  it('dernière semaine complète, zone = muscle le plus travaillé (pas la somme), paliers de la plage 10–20', () => {
    const zones = volumeZones([muscle('front-delts', [0, 8, 30]), muscle('middle-delts', [0, 6, 0]), muscle('chest', [0, 12, 0]), muscle('quads', [0, 21, 0]), muscle('hamstrings', [0, 9, 0])]);
    const at = (zone: BodyZone) => zones.find((z) => z.zone === zone);
    expect(at('shoulders')).toMatchObject({ tier: 'below', sets: 8 });
    expect(at('shoulders')?.lead?.muscleId).toBe('front-delts');
    expect(at('chest')).toMatchObject({ tier: 'within', sets: 12 });
    expect(at('quadriceps')).toMatchObject({ tier: 'above', sets: 21 });
    expect(at('hamstrings')).toMatchObject({ tier: 'below', sets: 9 });
  });
  it('bornes comprises : 10 et 20 dans la plage', () => {
    const zones = volumeZones([muscle('chest', [10, 0]), muscle('lats', [20, 0])]);
    expect(zones.find((z) => z.zone === 'chest')?.tier).toBe('within');
    expect(zones.find((z) => z.zone === 'back')?.tier).toBe('within');
  });
  it('zone sans série la semaine complète, ou sans semaine complète : aucun palier (aucune série)', () => {
    const zones = volumeZones([muscle('chest', [0, 0, 14]), muscle('lats', [7])]);
    expect(zones.find((z) => z.zone === 'chest')).toMatchObject({ tier: null, sets: 0 });
    expect(zones.find((z) => z.zone === 'back')).toMatchObject({ tier: null, sets: null });
    expect(zones.find((z) => z.zone === 'calves')).toEqual({ zone: 'calves', tier: null, sets: null, lead: null, muscles: [] });
  });
});
