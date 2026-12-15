import { catalogText, type PlainCatalogKey } from './catalogText';
import { nutritionWaterFr } from './fr.nutritionWater';

/** Textes du suivi de l'eau (EAU-0330) ; importé seulement par les blocs à la demande (carte d'Aujourd'hui, Plan, Bilan). */
export type NutritionWaterTextKey = keyof typeof nutritionWaterFr;
export type NutritionWaterPlainKey = PlainCatalogKey<typeof nutritionWaterFr>;

export const tWater = catalogText(nutritionWaterFr);
