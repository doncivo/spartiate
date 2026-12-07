import { catalogText } from './catalogText';

/**
 * UI-0320b (BL-191, D-1013) : textes des composants d'explication repliée (ⓘ, ⋯, lignes dépliables). Catalogue à part, chargé avec les
 * écrans à la demande qui s'en servent, jamais avec le départ.
 */
export const uiDisclosureFr = {
  infoLabel: 'Explication : {subject}',
  moreActionsLabel: 'Plus d’actions : {subject}',
  close: 'Fermer',
} as const;

export type UiDisclosureKey = keyof typeof uiDisclosureFr;

export const tDisclosure = catalogText(uiDisclosureFr);
