import type { ProgressionConfig } from './config';
import type { ProgressionEquipment, StackRange } from './types';

/**
 * Charges disponibles et arrondi au matériel (PRD § 11.2 point 7, § 11.3 « Snap », § 14.3 ; D-72 point 6). Module pur.
 *
 * Arrondi : charge disponible juste en dessous de la cible ; si l'écart rapporté à cette charge dépasse strictement 3 %, une répétition
 * de plus par série. Une grille vient du premier matériel de l'exercice qui en fournit une (barre, haltères, kettlebells, machine ou
 * poulie déclarée) ; un matériel sans palier connu n'en a pas (`null`) : barre non reliée à ce matériel (`BarbellSpec.equipmentId`),
 * kettlebells « à vérifier », machine ou poulie sans plage.
 */

export type LoadSource = 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'cable';

export interface LoadGrid {
  readonly source: LoadSource;
  /** Charges totales disponibles, croissantes, sans doublon. */
  readonly loads: readonly number[];
}

const BARBELL_IDS: ReadonlySet<string> = new Set(['barbell', 'ez-bar', 'trap-bar']);
const CABLE_IDS: ReadonlySet<string> = new Set(['low-pulley', 'high-pulley', 'cable-machine']);
const MAX_LOADS = 2000;
const EPS = 1e-9;

/** Arrondi au centième (charges en kg, sans bruit de virgule flottante). */
export const roundKg = (kg: number): number => Math.round(kg * 100) / 100;

function stepped(min: number, max: number, step: number): number[] {
  const loads: number[] = [];
  // C-029 : bornes ou pas illisibles (NaN, infini : ligne synchronisée abîmée) : aucune grille, jamais 2 000 charges.
  if (!(step > 0) || !(min > 0) || !Number.isFinite(step) || !Number.isFinite(min) || !Number.isFinite(max) || max < min) return loads;
  for (let i = 0; loads.length < MAX_LOADS; i += 1) {
    const kg = roundKg(min + i * step);
    if (kg > max + EPS) break;
    loads.push(kg);
  }
  return loads;
}

const fromRange = (r: StackRange): number[] => {
  const extra = (r.extraKg ?? []).filter((kg) => Number.isFinite(kg) && kg > 0);
  return [...new Set([...stepped(r.minKg, r.maxKg, r.stepKg), ...extra])].sort((a, b) => a - b);
};

/** Barre reliée au matériel de l'exercice (première déclarée pour ce matériel) ; aucune barre reliée : aucune grille. */
function barbellLoads(profile: ProgressionEquipment, equipmentId: string): number[] {
  const inv = profile.inventory;
  const bar = inv.barbells.find((b) => b.equipmentId === equipmentId);
  if (bar === undefined) return [];
  const smallestPlate = Math.min(...inv.platesPerSideKg.map((p) => p.weightKg));
  const step = profile.increments.barbell ?? (Number.isFinite(smallestPlate) ? 2 * smallestPlate : Number.NaN);
  const platesKg = 2 * inv.platesPerSideKg.reduce((sum, p) => sum + p.weightKg * p.count, 0);
  const grid = stepped(bar.weightKg, platesKg > 0 ? bar.weightKg + platesKg : 1000, step);
  if (!(platesKg > 0)) return grid;
  // C-007 (§ 11.2.7) : seules les charges montables (barre + deux fois une combinaison des disques d'un côté) restent, au pas déclaré.
  const mountable = new Set([...sideSums(inv.platesPerSideKg)].map((side) => roundKg(bar.weightKg + 2 * side)));
  return grid.filter((kg) => mountable.has(kg));
}

/** Sommes atteignables d'un côté de la barre avec les disques déclarés (0 compris), bornées à `MAX_LOADS`. */
function sideSums(plates: ProgressionEquipment['inventory']['platesPerSideKg']): Set<number> {
  let sums = new Set<number>([0]);
  for (const p of plates) {
    if (!(p.weightKg > 0) || !(p.count > 0)) continue;
    for (let i = 0; i < Math.floor(p.count); i += 1) {
      const next = new Set(sums);
      for (const s of sums) if (next.size < MAX_LOADS) next.add(roundKg(s + p.weightKg));
      sums = next;
    }
  }
  return sums;
}

/** Grille et clé « à vérifier » (`inventory.toVerify`) du matériel qui la fournit. */
function selectGrid(equipment: readonly string[], profile: ProgressionEquipment): { readonly grid: LoadGrid; readonly verifyKey: string | null } | null {
  const inv = profile.inventory;
  for (const id of equipment) {
    // C-029 : un matériel interdit dans le profil ne fournit jamais la grille.
    if (inv.forbidden.includes(id)) continue;
    let grid: LoadGrid | null = null;
    let verifyKey: string | null = null;
    if (BARBELL_IDS.has(id)) {
      grid = { source: 'barbell', loads: barbellLoads(profile, id) };
      const bar = inv.barbells.find((b) => b.equipmentId === id);
      verifyKey = bar === undefined ? null : `barbell:${bar.type}`;
    } else if (id === 'dumbbell' && inv.dumbbells !== null) {
      grid = { source: 'dumbbell', loads: fromRange(inv.dumbbells) };
      verifyKey = 'dumbbells';
    }
    // Kettlebells « à vérifier » (pas inconnu : seules les bornes sont connues) : aucune grille plutôt qu'une liste trompeuse.
    else if (id === 'kettlebell' && !(inv.toVerify ?? []).includes('kettlebells')) grid = { source: 'kettlebell', loads: [...new Set(inv.kettlebellsKg.filter((k) => k > 0))].sort((a, b) => a - b) };
    else if (CABLE_IDS.has(id) && inv.cables[0] !== undefined) {
      // C-029 : plusieurs poulies (sans identifiant) : seules les charges disponibles sur toutes ; aucune commune : aucune grille.
      const [first, ...others] = inv.cables.map(fromRange);
      grid = { source: 'cable', loads: (first ?? []).filter((kg) => others.every((loads) => loads.some((x) => Math.abs(x - kg) < EPS))) };
      verifyKey = 'cables';
    } else {
      const machine = inv.machines.find((m) => m.equipmentId === id);
      if (machine) {
        grid = { source: 'machine', loads: stepped(machine.stackMinKg, machine.stackMaxKg, machine.stepKg) };
        verifyKey = 'machines';
      }
    }
    if (grid !== null && grid.loads.length > 0) return { grid, verifyKey };
  }
  return null;
}

/** Grille de charges de l'exercice avec ce profil ; null sans profil ou sans matériel à palier connu. */
export function loadGrid(equipment: readonly string[], profile: ProgressionEquipment | null): LoadGrid | null {
  return profile === null ? null : (selectGrid(equipment, profile)?.grid ?? null);
}

/**
 * I2-04 : la grille de l'exercice repose sur du matériel marqué « à vérifier » dans le profil (barre EZ, hexagonale…, haltères, machines ou
 * poulies). Les disques (`plates`, nombre par masse inconnu) ne sont pas signalés : ils ne changent pas le pas de la grille. Sans grille : false.
 */
export function gridToVerify(equipment: readonly string[], profile: ProgressionEquipment | null): boolean {
  if (profile === null) return false;
  const key = selectGrid(equipment, profile)?.verifyKey ?? null;
  return key !== null && (profile.inventory.toVerify ?? []).includes(key);
}

/** Plus grande charge ≤ cible ; sous le minimum, le minimum. Grille vide : la cible. */
export function snapDown(targetKg: number, loads: readonly number[]): number {
  let best: number | null = null;
  for (const kg of loads) if (kg <= targetKg + EPS && (best === null || kg > best)) best = kg;
  return best ?? (loads.length > 0 ? Math.min(...loads) : targetKg);
}

/**
 * Lest pour une charge TOTALE (C-030 ; Q-175 A, D-1355) : total moins le corps (`baseKg`), arrondi vers le bas à la grille ; sous le premier
 * lest disponible (négatif compris), corps seul (0).
 */
export function snapDownBallast(totalKg: number, baseKg: number, loads: readonly number[]): number {
  const wanted = totalKg - baseKg;
  return wanted < Math.min(...loads) - EPS ? 0 : snapDown(wanted, loads);
}

/** Plus petite charge strictement au-dessus ; null au maximum du matériel. */
export function nextLoadAbove(loadKg: number, loads: readonly number[]): number | null {
  let best: number | null = null;
  for (const kg of loads) if (kg > loadKg + EPS && (best === null || kg < best)) best = kg;
  return best;
}

/** FIX-ASSIST : plus grande charge strictement en dessous (assistance d'un cran plus faible) ; null au minimum du matériel. */
export function nextLoadBelow(loadKg: number, loads: readonly number[]): number | null {
  let best: number | null = null;
  for (const kg of loads) if (kg < loadKg - EPS && kg > EPS && (best === null || kg > best)) best = kg;
  return best;
}

/**
 * I4-08 : décote d'inactivité seule, arrondie au cran du matériel (`loads` contient la référence). Cran = écart entre la référence et la
 * charge disponible juste en dessous. Décote < demi-cran : la charge reste la référence. Sinon : la charge disponible la plus proche de la
 * cible, sous la référence (à égalité, la plus basse) : un cran pour une petite décote, jamais un cran entier annoncé comme « −1 % ». Écart
 * à la cible > tolérance quand la charge est en dessous : +1 rep par série (même règle que `snapToEquipment`).
 */
export function snapDiscount(referenceKg: number, targetKg: number, reps: readonly number[], loads: readonly number[], config: ProgressionConfig): SnapResult {
  const below = loads.filter((kg) => kg < referenceKg - EPS);
  const keep: SnapResult = { loadKg: referenceKg, reps: [...reps], extraRep: false };
  if (below.length === 0) return keep;
  const step = referenceKg - Math.max(...below);
  if (referenceKg - targetKg < step / 2 - EPS) return keep;
  const loadKg = below.reduce((best, kg) => {
    const d = Math.abs(kg - targetKg);
    const bestD = Math.abs(best - targetKg);
    return d < bestD - EPS || (Math.abs(d - bestD) <= EPS && kg < best) ? kg : best;
  });
  const extraRep = loadKg > 0 && loadKg < targetKg - EPS && (targetKg - loadKg) / loadKg > config.snapTolerance + EPS;
  return { loadKg, reps: extraRep ? reps.map((r) => r + 1) : [...reps], extraRep };
}

export interface SnapResult {
  readonly loadKg: number;
  readonly reps: readonly number[];
  /** Écart > tolérance : une répétition ajoutée à chaque série. */
  readonly extraRep: boolean;
}

/**
 * Journée rouge acceptée (D-170) : cible arrondie au matériel VERS LE BAS (plus grande charge disponible ≤ cible), jamais sous la charge
 * minimale (la plus petite charge disponible ; sans grille, le demi-kilo, ou la référence si elle est plus petite). Aucune répétition
 * ajoutée : la séance est allégée, pas compensée.
 */
export function snapDownAtLeastMin(targetKg: number, reps: readonly number[], loads: readonly number[] | null, referenceKg: number, config: ProgressionConfig): SnapResult {
  const unit = config.unknownGridRoundingKg;
  const loadKg = loads === null ? Math.max(roundKg(Math.floor(targetKg / unit + EPS) * unit), Math.min(unit, referenceKg)) : snapDown(targetKg, loads);
  return { loadKg, reps: [...reps], extraRep: false };
}

/**
 * Arrondit la cible au matériel (charges `loads`, ou demi-kilo inférieur sans grille) ; écart au cran inférieur > tolérance : +1 rep par
 * série. Égalité à 3 % : pas de répétition ajoutée (règle stricte du § 11.3).
 */
export function snapToEquipment(targetKg: number, reps: readonly number[], loads: readonly number[] | null, config: ProgressionConfig): SnapResult {
  const unit = config.unknownGridRoundingKg;
  const loadKg = loads === null ? roundKg(Math.floor(targetKg / unit + EPS) * unit) : snapDown(targetKg, loads);
  const extraRep = loadKg > 0 && (targetKg - loadKg) / loadKg > config.snapTolerance + EPS;
  return { loadKg, reps: extraRep ? reps.map((r) => r + 1) : [...reps], extraRep };
}

/** ERGO-01b P3 (D-238, D-244) : cran de « − / + » sans grille de matériel connue (profil absent, matériel sans palier). Révisable par Ali. */
export const FALLBACK_LOAD_STEP_KG = 2.5;

/**
 * ERGO-01b P3 : charge après un tap sur « + » (`dir` 1) ou « − » (`dir` -1). Avec la grille du matériel : la charge disponible suivante ou
 * précédente (aux bornes, la charge reste ; vide, « + » rend la plus petite). Sans grille : ± 2,5 kg, jamais sous zéro ; vide, « + » rend 2,5 et
 * « − » rien.
 */
export function stepLoad(kg: number | null, loads: readonly number[] | null, dir: 1 | -1): number | null {
  if (loads !== null && loads.length > 0) {
    if (kg === null) return dir === 1 ? Math.min(...loads) : null;
    if (dir === 1) return nextLoadAbove(kg, loads) ?? kg;
    let below: number | null = null;
    for (const load of loads) if (load < kg - EPS && (below === null || load > below)) below = load;
    return below ?? kg;
  }
  if (kg === null) return dir === 1 ? FALLBACK_LOAD_STEP_KG : null;
  return Math.max(0, roundKg(kg + dir * FALLBACK_LOAD_STEP_KG));
}
