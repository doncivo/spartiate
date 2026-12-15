import { DEFAULT_BAR_KG, STANDARD_PLATES_KG, type BarKind } from './config';
import type { BarbellSpec, EquipmentInventory, PlateSpec } from './types';

/**
 * SESS-01c (§ 13.2 « calculateur de disques ») : disques à charger de chaque côté de la barre pour une charge totale. Module pur.
 *
 * Recherche exacte sur les disques disponibles (nombre par côté) : la plus grande charge atteignable sans dépasser la cible ; à égalité, le moins
 * de disques, puis les plus lourds d'abord. Le reste non atteignable est rendu (jamais une charge impossible annoncée comme faite).
 */

export interface PlateLoading {
  readonly barKg: number;
  /** Disques d'UN côté, du plus lourd au plus léger. */
  readonly perSide: readonly PlateSpec[];
  /** Charge totale réellement chargée (barre comprise). */
  readonly loadedKg: number;
  /** Cible moins charge chargée (≥ 0). */
  readonly remainderKg: number;
}

/** Jeu standard (aucun disque déclaré dans le profil) : 10 disques de chaque masse par côté. */
export function standardPlates(): PlateSpec[] {
  return STANDARD_PLATES_KG.map((weightKg) => ({ weightKg, count: 10 }));
}

const UNIT = 0.05;
const MAX_UNITS = 20_000;
const toUnits = (kg: number): number => Math.round(kg / UNIT);
const round = (kg: number): number => Math.round(kg * 100) / 100;

interface Best {
  readonly plates: number;
  /** Masses (en unités) dans l'ordre décroissant, pour départager. */
  readonly list: readonly number[];
}

/** a meilleur que b : moins de disques, puis les plus lourds d'abord. */
function better(a: Best, b: Best | undefined): boolean {
  if (b === undefined) return true;
  if (a.plates !== b.plates) return a.plates < b.plates;
  for (let i = 0; i < a.list.length; i += 1) {
    const x = a.list[i] ?? 0;
    const y = b.list[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function platesPerSide(totalKg: number, barKg: number, plates: readonly PlateSpec[]): PlateLoading | null {
  if (!Number.isFinite(totalKg) || !Number.isFinite(barKg) || barKg < 0 || totalKg < barKg) return null;
  const target = Math.min(MAX_UNITS, Math.floor(toUnits((totalKg - barKg) / 2) + 1e-9));
  // Disques en unités, du plus lourd au plus léger, chacun autant de fois que disponible par côté.
  const items = plates
    .filter((p) => Number.isFinite(p.weightKg) && p.weightKg > 0 && Number.isInteger(p.count) && p.count > 0)
    .flatMap((p) => Array.from({ length: Math.min(p.count, 50) }, () => toUnits(p.weightKg)))
    .filter((w) => w > 0)
    .sort((a, b) => b - a);
  // reach[s] : meilleure combinaison de somme s.
  const reach: (Best | undefined)[] = new Array<Best | undefined>(target + 1);
  reach[0] = { plates: 0, list: [] };
  for (const w of items) {
    for (let s = target; s >= w; s -= 1) {
      const from = reach[s - w];
      if (from === undefined) continue;
      const candidate: Best = { plates: from.plates + 1, list: [...from.list, w].sort((a, b) => b - a) };
      if (better(candidate, reach[s])) reach[s] = candidate;
    }
  }
  let sum = target;
  while (sum > 0 && reach[sum] === undefined) sum -= 1;
  const best = reach[sum] ?? { plates: 0, list: [] };
  const perSide: PlateSpec[] = [];
  for (const w of best.list) {
    const kg = round(w * UNIT);
    const last = perSide.at(-1);
    if (last !== undefined && last.weightKg === kg) perSide[perSide.length - 1] = { weightKg: kg, count: last.count + 1 };
    else perSide.push({ weightKg: kg, count: 1 });
  }
  const loadedKg = round(barKg + 2 * sum * UNIT);
  return { barKg, perSide, loadedKg, remainderKg: round(Math.max(0, totalKg - loadedKg)) };
}

// -----------------------------------------------------------------------------------------------------------------------------------
// PLATES-0330 (D-1024, D-1075) : barre du profil actif par type, masse par défaut dite, barre guidée Smith, charge la plus proche en dessous.
// -----------------------------------------------------------------------------------------------------------------------------------

/** Matériel de l'exercice qui se charge en disques, dans l'ordre de recherche, et type de barre par défaut. */
const BAR_EQUIPMENT: Readonly<Record<string, BarKind>> = Object.freeze({ barbell: 'olympic', 'ez-bar': 'ez', 'trap-bar': 'hex', 'smith-machine': 'smith' });
const STRAIGHT_NAME = /\b(droite|straight)\b/;
const normalize = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Type d'une barre du profil, par son matériel (`barbell` : droite si son nom le dit, sinon olympique) ; barre non reliée : null. */
export function barKindOf(bar: BarbellSpec): BarKind | null {
  const kind = bar.equipmentId === undefined ? undefined : BAR_EQUIPMENT[bar.equipmentId];
  if (kind === undefined) return null;
  return kind === 'olympic' && STRAIGHT_NAME.test(normalize(bar.type)) ? 'straight' : kind;
}

export interface BarOption {
  readonly kind: BarKind;
  /** Nom de la barre dans le profil ; null : barre par défaut ou inconnue (nommée par son type). */
  readonly name: string | null;
  /** Masse à vide (kg) ; null : barre guidée sans poids à vide renseigné. */
  readonly weightKg: number | null;
  /** `profile` : barre du profil ; `default` : masse par défaut (dite) ; `unknown` : poids à vide à vérifier en salle. */
  readonly source: 'profile' | 'default' | 'unknown';
  /** Valeur marquée « à vérifier en salle » (profil) ou inconnue. */
  readonly toVerify: boolean;
}

/**
 * Barres utilisables pour un exercice : pour chaque matériel à barre de l'exercice (barre, EZ, hexagonale, Smith), les barres du profil de ce
 * matériel (sans doublon de masse), sinon la masse par défaut du type (Smith : inconnue). Aucun matériel à barre : liste vide (pas de calculateur).
 */
export function barOptions(equipment: readonly string[], inventory: EquipmentInventory | null): BarOption[] {
  const verify = new Set(inventory?.toVerify ?? []);
  const options: BarOption[] = [];
  for (const id of new Set(equipment)) {
    const kind = BAR_EQUIPMENT[id];
    if (kind === undefined) continue;
    const own = (inventory?.barbells ?? []).filter((b) => b.equipmentId === id && Number.isFinite(b.weightKg) && b.weightKg > 0);
    const found: BarOption[] = [];
    for (const b of own) {
      if (found.some((o) => o.weightKg === b.weightKg)) continue;
      found.push({ kind: barKindOf(b) ?? kind, name: b.type, weightKg: b.weightKg, source: 'profile', toVerify: verify.has(`barbell:${b.type}`) });
    }
    if (found.length > 0) options.push(...found);
    else if (kind === 'smith') options.push({ kind, name: null, weightKg: null, source: 'unknown', toVerify: true });
    else options.push({ kind, name: null, weightKg: DEFAULT_BAR_KG[kind], source: 'default', toVerify: false });
  }
  return options;
}

export type PlatePlanStatus = 'exact' | 'nearest' | 'below-bar' | 'bar-unknown';

export interface PlatePlan {
  /** `exact` : charge faite ; `nearest` : la plus grande en dessous (`loading.loadedKg`) ; `below-bar` : sous la barre ; `bar-unknown` : aucun calcul. */
  readonly status: PlatePlanStatus;
  readonly loading: PlateLoading | null;
  /** Jeu standard (aucun disque déclaré dans le profil). */
  readonly standard: boolean;
  /** Barre ou disques « à vérifier en salle » : jamais présenté comme exact sans réserve. */
  readonly toVerify: boolean;
}

/** Plan de chargement d'une charge totale sur une barre, avec les disques du profil (nombre par côté) sinon le jeu standard. Charge invalide : null. */
export function planPlates(totalKg: number, bar: BarOption, inventory: EquipmentInventory | null): PlatePlan | null {
  if (!Number.isFinite(totalKg) || totalKg <= 0) return null;
  const declared = inventory?.platesPerSideKg ?? [];
  const standard = declared.length === 0;
  const toVerify = bar.toVerify || (!standard && (inventory?.toVerify ?? []).includes('plates'));
  if (bar.weightKg === null) return { status: 'bar-unknown', loading: null, standard: false, toVerify: true };
  const loading = platesPerSide(totalKg, bar.weightKg, standard ? standardPlates() : declared);
  if (loading === null) return { status: 'below-bar', loading: null, standard, toVerify };
  return { status: loading.remainderKg > 0 ? 'nearest' : 'exact', loading, standard, toVerify };
}
