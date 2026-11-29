import type { CatalogTranslator } from './catalogText';
import { trainingTuningFr } from './fr.trainingTuning';

/** MOTEUR-0307 : textes des réglages du moteur ; importé seulement par le bloc à la demande de la fiche. */
export type TrainingTuningTextKey = keyof typeof trainingTuningFr;

function translate(key: TrainingTuningTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = trainingTuningFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tTuning: CatalogTranslator<typeof trainingTuningFr> = translate;
