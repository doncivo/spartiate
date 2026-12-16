import { catalogText, type PlainCatalogKey } from './catalogText';
import { maxEffortFr } from './fr.maxEffort';

/** Textes de la séance effort maximal (MAX-0340) ; importé seulement par les blocs à la demande. */
export type MaxEffortTextKey = keyof typeof maxEffortFr;
export type MaxEffortPlainKey = PlainCatalogKey<typeof maxEffortFr>;

export const tMaxEffort = catalogText(maxEffortFr);
