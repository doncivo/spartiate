/**
 * Textes de Réglages › Synchronisation (Y-01, Y-08) : choix du dossier (`sync.folder`) et clé (`sync.key`), en français : source de
 * vérité ; `en.syncFolder.ts` suit la même forme. Les autres sous-sections de `sync` (état, restauration, conflits, appairage)
 * arrivent avec les lots Y2 et Y3. Les textes des boîtes natives ouvertes par Rust sont dans `native/fr.json`.
 */
export const syncFolderFr = {
  sectionTitle: 'SYNCHRONISATION',
  rowLabel: 'Dossier de synchro',
  /** Libellé d'un dossier iCloud Drive (Reglages.html) ; `{name}` : nom du dossier rendu par Rust. */
  icloudLabel: 'iCloud Drive / {name}',
  notConfigured: 'Non configurée',
  choose: 'Choisir le dossier',
  chooseLabel: 'Choisir le dossier de synchronisation',
  choosing: 'Choix du dossier…',
  chosen: 'Dossier choisi',
  notIcloud: 'Ce dossier n’est pas dans iCloud Drive : tes appareils ne le partageront pas',
  forget: 'Oublier',
  forgetLabel: 'Oublier le dossier de synchronisation',
  forgetTitle: 'Oublier le dossier de synchro ?',
  forgetDescription:
    'Cet appareil ne se synchronisera plus ; ses données restent sur l’appareil. Pour retirer aussi la clé de synchronisation, choisis « Oublier le dossier et la clé ». Sans elle, les données d’iCloud Drive deviennent illisibles ici (garde ta clé de secours).',
  forgetFolder: 'Oublier le dossier',
  forgetFolderAndKey: 'Oublier le dossier et la clé',
  errorUnsafe: 'Ce dossier ne peut pas servir à la synchronisation : choisis-en un autre',
  errorRecord: 'Le réglage du dossier de synchro est abîmé sur cet appareil : choisis de nouveau le même dossier, celui de tes autres appareils',
  // Y-IOS-02 (audit des impasses) : erreur du dossier lié relue à la demande.
  retry: 'Réessayer',
  retryLabel: 'Relire l’état du dossier de synchronisation',
  errorUnreachable: 'Le dossier de synchro est introuvable',
  errorUnreachableIos: 'Dossier iCloud Drive inaccessible : choisis de nouveau le dossier iCloud Drive / Spartiate',
  errorTooLarge: 'Le dossier de synchro est trop volumineux',
  errorProviderStopped: 'Ouvre iCloud pour Windows',
  errorVault: 'Le coffre de Windows est indisponible',
  errorVaultIos: 'Le Trousseau de l’iPhone est indisponible : déverrouille l’iPhone, la synchro reprendra',
  errorDenied: 'Action annulée',
  errorForeign: 'Ce dossier appartient à CircleTasks : Spartiate ne le lie jamais. Choisis un autre dossier (par exemple « Spartiate » dans iCloud Drive).', // ancien-ok: nom de l'autre app dans le message de refus (ADR 0017)
  errorRateLimited: 'Trop de tentatives : réessaie dans quelques minutes',
  errorGeneric: 'La synchronisation a rencontré une erreur',
} as const;

export const syncKeyFr = {
  needsPairing: 'Ce dossier contient déjà des données chiffrées : associe cet appareil',
  mismatch: 'Ce dossier a été chiffré avec une autre clé : associe cet appareil',
  // Y-IOS-02 (ADR 0011 §23 point 9) : l'iPhone ne crée jamais de clé au choix du dossier.
  needsPairingIos: 'Cet iPhone n’a pas la clé de chiffrement : associe-le au PC',
  startNew: 'Nouvelle synchronisation',
  startNewHint: 'Seulement si aucun autre appareil ne synchronise encore dans ce dossier',
  startNewAction: 'Commencer',
  startNewLabel: 'Commencer une nouvelle synchronisation sur cet iPhone',
  startNewTitle: 'Commencer une nouvelle synchronisation sur cet iPhone ?',
  startNewDescription:
    'Cet iPhone créera sa propre clé de chiffrement. Si ton PC synchronise déjà dans ce dossier, iCloud ne l’a peut-être pas encore téléchargé : tes appareils ne se verraient plus. Dans ce cas, annule, attends qu’iCloud ait téléchargé le dossier et choisis « Associer au PC ».',
  startNewConfirm: 'Commencer quand même',
} as const;
