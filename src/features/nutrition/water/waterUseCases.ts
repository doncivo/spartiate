import type { DataAccess } from '../../../db/repositories';
import { parseWaterSettings, validateWaterSettings, waterDayTotal, type WaterIntake, type WaterSettings } from '../../../domain/nutrition/water';
import type { LocalDate } from '../../../domain/types';

/**
 * Cas d'usage du suivi de l'eau (EAU-0330, D-1026) : lecture du jour, ajout et annulation d'un verre, réglage local. Aucune règle ici : le total et
 * les bornes viennent de `src/domain/nutrition/water`, l'accès base du dépôt `waterIntakes`.
 */
export async function loadWaterSettings(data: DataAccess): Promise<WaterSettings> {
  return parseWaterSettings(await data.repos.settings.get('nutrition.water'));
}

/** Refuse (false) un réglage hors bornes sans rien écrire ; sinon l'écrit (réglage local, jamais publié). */
export async function saveWaterSettings(data: DataAccess, settings: WaterSettings): Promise<boolean> {
  if (validateWaterSettings(settings).length > 0) return false;
  await data.repos.settings.set('nutrition.water', { v: 1, targetMl: settings.targetMl, glassMl: settings.glassMl });
  return true;
}

export interface WaterDayView {
  readonly settings: WaterSettings;
  /** Total du jour, ou null : aucun verre saisi (jamais 0). */
  readonly totalMl: number | null;
  /** Le dernier verre du jour (celui que « Annuler » retire), ou null. */
  readonly last: WaterIntake | null;
}

export async function loadWaterDay(data: DataAccess, today: LocalDate): Promise<WaterDayView> {
  const [settings, glasses] = await Promise.all([loadWaterSettings(data), data.repos.waterIntakes().then((repo) => repo.listBetween(today, today))]);
  return { settings, totalMl: waterDayTotal(glasses, today), last: glasses[glasses.length - 1] ?? null };
}
