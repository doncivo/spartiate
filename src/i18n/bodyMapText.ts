import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { bodyMapFr } from './fr.bodyMap';

/** CARTE-0340 : textes de la carte du corps, à part du catalogue principal ; importé seulement par des modules chargés à la demande. */
export type BodyMapTextKey = keyof typeof bodyMapFr;
export type BodyMapPlainKey = PlainCatalogKey<typeof bodyMapFr>;

function translate(key: BodyMapTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = bodyMapFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tBodyMap: CatalogTranslator<typeof bodyMapFr> = translate;
