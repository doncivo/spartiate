import type { CatalogTranslator, PlainCatalogKey } from './catalogText';

/**
 * PLUS-0324 (lot 0.32, D-1022, D-1030) : textes de l'accueil refondu de Plus (carte « État de l'app », six lignes, zone « Avancé »),
 * chargés avec l'écran Plus, hors du bundle de départ.
 */
const fr = {
  stateTitle: 'État de l’app',
  stateSync: 'Synchro',
  stateBackup: 'Dernière sauvegarde',
  stateVersion: 'Version',
  rowEquipment: 'Matériel',
  rowSources: 'Sources et synchro',
  rowSettings: 'Réglages',
  rowData: 'Données',
  rowAbout: 'À propos',
  equipmentSummaryNone: 'Aucun profil',
  advancedTitle: 'Avancé',
  forgetFolder: 'Oublier le dossier iCloud Drive',
  forgetFolderAndKey: 'Oublier le dossier et la clé',
  forgetTitle: 'Oublier le dossier de synchronisation ?',
  forgetFolderBody: 'Cet appareil ne synchronise plus. La clé est gardée sur cet appareil.',
  forgetFolderAndKeyBody: 'Cet appareil ne synchronise plus et sa clé est effacée.',
  forgetPrompt: 'Pour confirmer, tape OUBLIER',
  forgetConfirm: 'Oublier',
  resetSyncPrompt: 'Pour confirmer, tape RÉINITIALISER',
  back: 'Retour à {parent}',
  backHome: 'Retour',
  languageRow: 'Langue',
  languageValue: 'Français',
} as const;
export type PlusHomeKey = keyof typeof fr;
export type PlusHomePlainKey = PlainCatalogKey<typeof fr>;

function translate(key: PlusHomeKey, params: Readonly<Record<string, string | number>> = {}): string {
  let text: string = fr[key];
  for (const [name, value] of Object.entries(params)) text = text.replace(`{${name}}`, String(value));
  return text;
}
export const tPlusHome: CatalogTranslator<typeof fr> = translate;
