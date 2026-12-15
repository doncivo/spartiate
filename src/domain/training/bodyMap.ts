/**
 * CARTE-0340 (D-1052, BL-224) : calculs purs de la carte du corps (récupération du jour, volume de la semaine). Les zones sont celles de la
 * silhouette déjà dessinée (onboarding, bibliothèque : face puis dos). La table muscle → zone et les seuils des paliers sont fournis par
 * l'appelant : ils attendent les réponses d'Ali (Q-CARTE-1 à 3, docs/CARTE-0340.md ; D-1110, D-1140).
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
