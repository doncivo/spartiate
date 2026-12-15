import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { trainingPlatesFr } from './fr.trainingPlates';

/** PLATES-0330 : textes du calculateur de disques ; importé seulement par des blocs chargés à la demande. */
export type TrainingPlatesTextKey = keyof typeof trainingPlatesFr;
/** CLEAN-0297 (C-085) : clés sans paramètre `{x}` (tables de libellés passées sans paramètre). */
export type TrainingPlatesPlainKey = PlainCatalogKey<typeof trainingPlatesFr>;

function translate(key: TrainingPlatesTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = trainingPlatesFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
/** CLEAN-0297 (C-085) : paramètres typés comme par `catalogText` ; corps d'origine gardé ici (départ inchangé, import de type seul). */
export const tPlates: CatalogTranslator<typeof trainingPlatesFr> = translate;
