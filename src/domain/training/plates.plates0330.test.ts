import { describe, expect, it } from 'vitest';
import { DEFAULT_BAR_KG } from './config';
import { emptyInventory } from './equipment';
import { barKindOf, barOptions, planPlates, type BarOption } from './plates';
import type { EquipmentInventory } from './types';

/**
 * PLATES-0330 (D-1024, § 13.2, § 14.3) : barre du profil actif par type (olympique, EZ, hexagonale, droite, Smith), masse par défaut dite,
 * disques déclarés et leur nombre, charge la plus proche en dessous, barre guidée sans poids à vide. Valeurs inventées.
 */

const inv = (patch: Partial<EquipmentInventory>): EquipmentInventory => ({ ...emptyInventory(), ...patch });
const HOME = inv({
  barbells: [
    { type: 'Barre longue', weightKg: 20, equipmentId: 'barbell' },
    { type: 'Barre droite courte', weightKg: 9, equipmentId: 'barbell' },
    { type: 'Barre EZ', weightKg: 7.5, equipmentId: 'ez-bar' },
    { type: 'Barre hexa', weightKg: 22, equipmentId: 'trap-bar' },
  ],
  platesPerSideKg: [20, 15, 10, 5, 2.5, 1.25].map((weightKg) => ({ weightKg, count: 2 })),
});
const bar = (kind: BarOption['kind'], weightKg: number | null, source: BarOption['source'] = 'profile'): BarOption => ({ kind, name: null, weightKg, source, toVerify: false });
const side = (plan: ReturnType<typeof planPlates>): number[] => (plan?.loading?.perSide ?? []).flatMap((p) => Array.from({ length: p.count }, () => p.weightKg));

describe('PLATES-0330 : type de barre', () => {
  it('barKindOf : olympique, droite (nom), EZ, hexagonale, Smith ; barre sans matériel : null', () => {
    expect(barKindOf({ type: 'Barre longue', weightKg: 20, equipmentId: 'barbell' })).toBe('olympic');
    expect(barKindOf({ type: 'Petite barre droite', weightKg: 9, equipmentId: 'barbell' })).toBe('straight');
    expect(barKindOf({ type: 'X', weightKg: 7, equipmentId: 'ez-bar' })).toBe('ez');
    expect(barKindOf({ type: 'X', weightKg: 22, equipmentId: 'trap-bar' })).toBe('hex');
    expect(barKindOf({ type: 'X', weightKg: 15, equipmentId: 'smith-machine' })).toBe('smith');
    expect(barKindOf({ type: 'X', weightKg: 20 })).toBeNull();
    expect(barKindOf({ type: 'X', weightKg: 20, equipmentId: 'dumbbell' })).toBeNull();
  });

  it('barOptions : barres du profil pour le matériel de l’exercice, sans doublon de masse', () => {
    const options = barOptions(['barbell', 'flat-bench'], HOME);
    expect(options.map((o) => [o.kind, o.weightKg, o.source, o.name])).toEqual([
      ['olympic', 20, 'profile', 'Barre longue'],
      ['straight', 9, 'profile', 'Barre droite courte'],
    ]);
    expect(barOptions(['ez-bar'], HOME).map((o) => [o.kind, o.weightKg])).toEqual([['ez', 7.5]]);
    expect(barOptions(['trap-bar'], HOME).map((o) => [o.kind, o.weightKg])).toEqual([['hex', 22]]);
  });

  it('barOptions : aucune barre de ce type dans le profil → masse par défaut, dite (source « default »)', () => {
    expect(barOptions(['barbell'], null)).toEqual([{ kind: 'olympic', name: null, weightKg: DEFAULT_BAR_KG.olympic, source: 'default', toVerify: false }]);
    expect(barOptions(['ez-bar'], inv({}))[0]).toMatchObject({ kind: 'ez', weightKg: DEFAULT_BAR_KG.ez, source: 'default' });
    expect(barOptions(['trap-bar'], inv({}))[0]).toMatchObject({ kind: 'hex', weightKg: DEFAULT_BAR_KG.hex, source: 'default' });
    expect(DEFAULT_BAR_KG).toEqual({ olympic: 20, ez: 10, hex: 25, straight: 10 });
  });

  it('barOptions : exercice sans barre → aucune option ; barres alternatives (barre ou EZ) → les deux', () => {
    expect(barOptions(['dumbbell', 'flat-bench'], HOME)).toEqual([]);
    expect(barOptions(['cable-machine'], HOME)).toEqual([]);
    expect(barOptions(['barbell', 'ez-bar'], HOME).map((o) => o.kind)).toEqual(['olympic', 'straight', 'ez']);
  });

  it('barOptions : Smith avec poids à vide du profil ; sans poids à vide → « unknown » (à vérifier en salle)', () => {
    const withSmith = inv({ barbells: [{ type: 'Barre guidée', weightKg: 15, equipmentId: 'smith-machine' }] });
    expect(barOptions(['smith-machine', 'flat-bench'], withSmith)).toEqual([{ kind: 'smith', name: 'Barre guidée', weightKg: 15, source: 'profile', toVerify: false }]);
    expect(barOptions(['smith-machine'], inv({}))).toEqual([{ kind: 'smith', name: null, weightKg: null, source: 'unknown', toVerify: true }]);
  });

  it('barOptions : barre marquée « à vérifier » dans le profil → toVerify', () => {
    const p = inv({ barbells: [{ type: 'Barre EZ', weightKg: 8.5, equipmentId: 'ez-bar' }], toVerify: ['barbell:Barre EZ'] });
    expect(barOptions(['ez-bar'], p)[0]).toMatchObject({ weightKg: 8.5, toVerify: true });
  });
});

describe('PLATES-0330 : plan de chargement', () => {
  it('exemple d’Ali : 82,5 kg, barre 20 kg → par côté 20 + 10 + 1,25, exact', () => {
    const plan = planPlates(82.5, bar('olympic', 20), HOME);
    expect(plan?.status).toBe('exact');
    expect(side(plan)).toEqual([20, 10, 1.25]);
    expect(plan?.loading?.loadedKg).toBe(82.5);
    expect(plan?.standard).toBe(false);
    expect(plan?.toVerify).toBe(false);
  });

  it('nombre de disques respecté : 2 × 20 par côté au plus → 110 kg impossible, au plus près 107,5 kg', () => {
    const plan = planPlates(150, bar('olympic', 20), HOME);
    // Disques par côté : 2 × (20 + 15 + 10 + 5 + 2,5 + 1,25) = 107,5 ; total atteignable 20 + 2 × 107,5 = 235 ≥ 150 : exact.
    expect(plan?.status).toBe('exact');
    const tight = inv({ platesPerSideKg: [{ weightKg: 20, count: 1 }, { weightKg: 5, count: 1 }] });
    const nearest = planPlates(82.5, bar('olympic', 20), tight);
    expect(nearest?.status).toBe('nearest');
    expect(nearest?.loading?.loadedKg).toBe(70);
    expect(side(nearest)).toEqual([20, 5]);
  });

  it('charge impossible au pas des disques → la plus grande en dessous (81 kg → 80 kg)', () => {
    const plan = planPlates(81, bar('olympic', 20), HOME);
    expect(plan?.status).toBe('nearest');
    expect(plan?.loading?.loadedKg).toBe(80);
  });

  it('aucun disque déclaré → jeu standard, dit (standard: true)', () => {
    const plan = planPlates(60, bar('olympic', 20), inv({}));
    expect(plan?.standard).toBe(true);
    expect(plan?.status).toBe('exact');
    expect(side(plan)).toEqual([20]);
    expect(planPlates(60, bar('olympic', 20), null)?.standard).toBe(true);
  });

  it('charge sous la barre → below-bar ; barre seule → exact sans disque', () => {
    expect(planPlates(15, bar('olympic', 20), HOME)?.status).toBe('below-bar');
    const only = planPlates(20, bar('olympic', 20), HOME);
    expect(only?.status).toBe('exact');
    expect(only?.loading?.perSide).toEqual([]);
  });

  it('Smith sans poids à vide → bar-unknown, aucun calcul rendu', () => {
    const plan = planPlates(60, { kind: 'smith', name: null, weightKg: null, source: 'unknown', toVerify: true }, HOME);
    expect(plan).toEqual({ status: 'bar-unknown', loading: null, standard: false, toVerify: true });
  });

  it('Smith avec poids à vide → calcul avec ce poids', () => {
    const plan = planPlates(55, bar('smith', 15), HOME);
    expect(plan?.status).toBe('exact');
    expect(side(plan)).toEqual([20]);
  });

  it('barre ou disques à vérifier → toVerify (jamais présenté comme exact sans réserve)', () => {
    expect(planPlates(60, { ...bar('ez', 8.5), toVerify: true }, HOME)?.toVerify).toBe(true);
    expect(planPlates(60, bar('olympic', 20), { ...HOME, toVerify: ['plates'] })?.toVerify).toBe(true);
    expect(planPlates(60, bar('olympic', 20), { ...HOME, toVerify: ['dumbbells'] })?.toVerify).toBe(false);
  });

  it('charge invalide → null ; déterministe', () => {
    expect(planPlates(Number.NaN, bar('olympic', 20), HOME)).toBeNull();
    expect(planPlates(-5, bar('olympic', 20), HOME)).toBeNull();
    expect(planPlates(97.5, bar('olympic', 20), HOME)).toEqual(planPlates(97.5, bar('olympic', 20), HOME));
  });
});
