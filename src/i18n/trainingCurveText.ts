import type { CatalogTranslator } from './catalogText';
import { trainingCurveFr } from './fr.trainingCurve';
import { INTL_LOCALE } from './units';

/** COURBE-0330 : textes de la courbe d'un exercice ; importé seulement par le bloc à la demande et par ses deux points d'accès. */
export type TrainingCurveTextKey = keyof typeof trainingCurveFr;

function translate(key: TrainingCurveTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = trainingCurveFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tCurve: CatalogTranslator<typeof trainingCurveFr> = translate;

/** Nombre de kilogrammes à une décimale au plus, séparateur de milliers (« 1 000 », « 62,5 »). */
export const formatCurveNumber = (n: number): string => n.toLocaleString(INTL_LOCALE, { maximumFractionDigits: 1 });
