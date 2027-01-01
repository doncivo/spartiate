/** AUDIT-0.34 (SF-4) : échec gardé de l'import Raccourcis, dit sur la carte Récupération et dans Apple Santé. Chargé avec ces écrans. */
export const importTroubleFr = {
  /** Début des phrases : la cause la plus récente, puis les plus anciennes. */
  latest: 'Dernier import',
  earlier: 'Import',
  folder: '{import} en échec ({when}) : dossier iCloud inaccessible. Les valeurs peuvent être dépassées.',
  failed: '{import} en échec ({when}). Les valeurs peuvent être dépassées.',
  none: '{import} en échec ({when}) : aucun fichier trouvé. Les valeurs peuvent être dépassées.',
  unread: '{import} incomplet ({when}). Non lu : {files}.',
  absent: '{import} incomplet ({when}). Non trouvé : {files}.',
  recompute: 'Import fait, mais le calcul de la récupération a échoué ({when}). Les valeurs peuvent être dépassées.',
  type_hrv: 'HRV',
  'type_fc-repos': 'FC au repos',
  type_sommeil: 'sommeil',
  type_pas: 'pas',
} as const;
