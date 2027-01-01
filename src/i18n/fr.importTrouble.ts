/** AUDIT-0.34 (SF-4) : échec gardé du dernier import Raccourcis, dit sur la carte Récupération et dans Apple Santé. Chargé avec ces écrans. */
export const importTroubleFr = {
  folder: 'Dernier import en échec ({when}) : dossier iCloud inaccessible. Les valeurs peuvent être dépassées.',
  failed: 'Dernier import en échec ({when}). Les valeurs peuvent être dépassées.',
  files: 'Dernier import incomplet ({when}). Non lu : {files}.',
  recompute: 'Import fait, mais le calcul de la récupération a échoué ({when}). Les valeurs peuvent être dépassées.',
  type_hrv: 'HRV',
  'type_fc-repos': 'FC au repos',
  type_sommeil: 'sommeil',
  type_pas: 'pas',
} as const;
