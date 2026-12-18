import { DEFAULT_PROGRESS_CONFIG, RECOVERY_SPLIT_CONFIG, type ProgressConfig } from './config';
import { volumeRangeStatus, type MuscleVolume, type VolumeRangeStatus } from './progressStats';

/**
 * CARTE-0340 (D-1052, BL-224) : calculs purs de la carte du corps (récupération du jour, volume de la semaine). Les zones sont celles de la
 * silhouette déjà dessinée (onboarding, bibliothèque : face puis dos). La table muscle → zone et les seuils des paliers sont fournis par
 * l'appelant de `groupByZone` et `tierOf` ; les règles d'Ali (D-1238 à D-1240) sont en bas du module.
 */

export const BODY_ZONES = ['chest', 'shoulders', 'biceps', 'forearms', 'abs', 'quadriceps', 'back', 'triceps', 'glutes', 'hamstrings', 'calves'] as const;
export type BodyZone = (typeof BODY_ZONES)[number];

export interface ZoneMuscles<T extends { readonly muscleId: string }> {
  readonly zone: BodyZone;
  /** Muscles de la zone, par identifiant (chacun garde sa valeur : le texte accessible reste par muscle). */
  readonly muscles: readonly T[];
}

export interface ZoneGrouping<T extends { readonly muscleId: string }> {
  /** Zones ayant au moins un muscle, dans l'ordre de `BODY_ZONES`. */
  readonly zones: readonly ZoneMuscles<T>[];
  /** Lignes d'un muscle sans zone : mises à part, jamais devinées. */
  readonly unplaced: readonly T[];
}

const byId = <T extends { readonly muscleId: string }>(a: T, b: T): number => (a.muscleId < b.muscleId ? -1 : a.muscleId > b.muscleId ? 1 : 0);

/** Répartit des lignes par muscle dans les zones de la silhouette ; les entrées ne sont pas modifiées. */
export function groupByZone<T extends { readonly muscleId: string }>(rows: readonly T[], zoneOf: (muscleId: string) => BodyZone | null): ZoneGrouping<T> {
  const byZone = new Map<BodyZone, T[]>();
  const unplaced: T[] = [];
  for (const row of rows) {
    const zone = zoneOf(row.muscleId);
    if (zone === null) {
      unplaced.push(row);
      continue;
    }
    const list = byZone.get(zone) ?? [];
    list.push(row);
    byZone.set(zone, list);
  }
  const zones = BODY_ZONES.filter((z) => byZone.has(z)).map((zone): ZoneMuscles<T> => ({ zone, muscles: [...(byZone.get(zone) ?? [])].sort(byId) }));
  return { zones, unplaced: unplaced.sort(byId) };
}

/**
 * Palier d'une valeur : nombre de seuils (croissants strictement) atteints, borne comprise. `[50, 100]` : 0–49 → 0, 50–99 → 1, 100 → 2.
 * Valeur non finie : `null` (jamais un palier inventé).
 */
export function tierOf(value: number, bounds: readonly number[]): number | null {
  for (let i = 1; i < bounds.length; i += 1) {
    if (!((bounds[i] ?? 0) > (bounds[i - 1] ?? 0))) throw new Error('tierOf : seuils non croissants');
  }
  if (!Number.isFinite(value)) return null;
  let tier = 0;
  for (const bound of bounds) if (value >= bound) tier += 1;
  return tier;
}

// --- Règles d'Ali du 15/12 (D-1238 à D-1240) -------------------------------------------------------------------------------------------

/** D-1238 (Q-103 A) : zone de chaque muscle du catalogue (content/exercises/muscles.json) ; un identifiant absent n'est pas deviné. */
export const MUSCLE_ZONE: Readonly<Record<string, BodyZone>> = Object.freeze({
  chest: 'chest',
  lats: 'back',
  'middle-traps': 'back',
  'upper-traps': 'back',
  trapezius: 'back',
  'erector-spinae': 'back',
  'lower-back': 'back',
  'front-delts': 'shoulders',
  'middle-delts': 'shoulders',
  'rear-delts': 'shoulders',
  deltoids: 'shoulders',
  'rotator-cuff': 'shoulders',
  shoulders: 'shoulders',
  biceps: 'biceps',
  brachialis: 'biceps',
  triceps: 'triceps',
  brachioradialis: 'forearms',
  forearms: 'forearms',
  'forearm-flexors': 'forearms',
  quads: 'quadriceps',
  adductors: 'quadriceps',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  'gluteus-medius': 'glutes',
  'gluteus-minimus': 'glutes',
  calves: 'calves',
  gastrocnemius: 'calves',
  soleus: 'calves',
  'tibialis-anterior': 'calves',
  'toe-extensors': 'calves',
  abs: 'abs',
  obliques: 'abs',
  'quadratus-lumborum': 'abs',
  'hip-flexors': 'abs',
});

export const zoneOfMuscle = (muscleId: string): BodyZone | null => (Object.prototype.hasOwnProperty.call(MUSCLE_ZONE, muscleId) ? (MUSCLE_ZONE[muscleId] ?? null) : null);

/** D-1239 (Q-104 A) : paliers de la récupération ; le seuil bas est celui de la Recovery Split (`spareBelowPercent`). */
export type RecoveryTier = 'spare' | 'recovering' | 'recovered';
const RECOVERY_TIERS: readonly RecoveryTier[] = ['spare', 'recovering', 'recovered'];

export function recoveryTier(percent: number): RecoveryTier | null {
  const tier = tierOf(percent, [RECOVERY_SPLIT_CONFIG.spareBelowPercent, 100]);
  return tier === null ? null : (RECOVERY_TIERS[tier] ?? null);
}

export interface RecoveryZone<T extends { readonly muscleId: string; readonly percent: number }> {
  readonly zone: BodyZone;
  /** `null` : aucune ligne pour la zone (« pas de séance récente », jamais 100 %). */
  readonly tier: RecoveryTier | null;
  /** Muscle le moins récupéré de la zone, qui lui donne son palier. */
  readonly lead: T | null;
  readonly muscles: readonly T[];
}

/** Les 11 zones, dans l'ordre du dessin ; une zone prend son muscle le moins récupéré (à égalité, le premier par identifiant). */
export function recoveryZones<T extends { readonly muscleId: string; readonly percent: number }>(rows: readonly T[]): readonly RecoveryZone<T>[] {
  const grouped = new Map(groupByZone(rows, zoneOfMuscle).zones.map((z) => [z.zone, z.muscles] as const));
  return BODY_ZONES.map((zone): RecoveryZone<T> => {
    const muscles = grouped.get(zone) ?? [];
    const lead = muscles.reduce<T | null>((best, m) => (best === null || m.percent < best.percent ? m : best), null);
    return { zone, tier: lead === null ? null : recoveryTier(lead.percent), lead, muscles };
  });
}

export interface VolumeZone {
  readonly zone: BodyZone;
  /** `null` : aucune série la dernière semaine complète (« aucune série »). */
  readonly tier: VolumeRangeStatus | null;
  /** Séries du muscle le plus travaillé la dernière semaine complète ; `null` sans semaine complète. */
  readonly sets: number | null;
  readonly lead: MuscleVolume | null;
  readonly muscles: readonly MuscleVolume[];
}

/**
 * D-1240 (Q-105 A) : dernière semaine complète (règle de `volumeRangeStatus`, D-455) face à la plage 10–20 (D-448) ; une zone prend son muscle
 * le plus travaillé, jamais la somme de ses muscles.
 */
export function volumeZones(volume: readonly MuscleVolume[], config: ProgressConfig = DEFAULT_PROGRESS_CONFIG): readonly VolumeZone[] {
  const grouped = new Map(groupByZone(volume, zoneOfMuscle).zones.map((z) => [z.zone, z.muscles] as const));
  return BODY_ZONES.map((zone): VolumeZone => {
    const muscles = grouped.get(zone) ?? [];
    let lead: MuscleVolume | null = null;
    let sets: number | null = null;
    for (const m of muscles) {
      const range = volumeRangeStatus(m, config);
      if (range !== null && (sets === null || range.sets > sets)) {
        lead = m;
        sets = range.sets;
      }
    }
    const tier = lead === null || sets === null || !(sets > 0) ? null : (volumeRangeStatus(lead, config)?.status ?? null);
    return { zone, tier, sets, lead, muscles };
  });
}
