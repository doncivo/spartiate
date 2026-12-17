/**
 * CARTE-0340 (D-1052, D-1238 à D-1240) : textes de la carte du corps (Aujourd'hui › Récupération › Par muscle, Progrès › Volume par muscle).
 * Catalogue chargé à la demande avec la carte, jamais dans le départ. Paliers et lignes validés par Ali le 15/12 (Q-103 à Q-105, A).
 */
export const bodyMapFr = {
  front: 'Avant',
  back: 'Arrière',
  zone_chest: 'Pectoraux',
  zone_shoulders: 'Épaules',
  zone_biceps: 'Biceps',
  zone_forearms: 'Avant-bras',
  zone_abs: 'Abdominaux',
  zone_quadriceps: 'Quadriceps',
  zone_back: 'Dos',
  zone_triceps: 'Triceps',
  zone_glutes: 'Fessiers',
  zone_hamstrings: 'Ischio-jambiers',
  zone_calves: 'Mollets',
  recovery_spare: 'à ménager',
  recovery_recovering: 'en récupération',
  recovery_recovered: 'récupéré',
  /** « Pectoraux : 61 %, en récupération, 100 % jeudi 14:00 » (D-1239). */
  muscleLine: '{muscle} : {percent} %, {tier}',
  muscleLineReady: '{muscle} : {percent} %, {tier}, 100 % {weekday} {time}',
  zoneNoSession: '{zone} : pas de séance récente',
  volume_below: 'sous la plage',
  volume_within: 'dans la plage',
  volume_above: 'au-dessus de la plage',
  /** « Pectoraux : 12 séries, dans la plage (10 à 20) » (D-1240). */
  volumeZoneLine: '{zone} : {n} séries, {tier} ({min} à {max})',
  volumeZoneLineOne: '{zone} : {n} série, {tier} ({min} à {max})',
  volumeZoneNone: '{zone} : aucune série',
  volumeListLabel: 'Carte du volume',
} as const;
