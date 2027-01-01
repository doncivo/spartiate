import type { ImportTrouble } from '../domain/recovery/importTrouble';
import { utcToLocal } from '../domain/timeZone';
import { catalogText } from './catalogText';
import { formatDayLabel } from './format';
import { importTroubleFr } from './fr.importTrouble';

const tImportTrouble = catalogText(importTroubleFr);

/** Phrases de l'échec gardé (jour et heure locale 24 h de l'essai), une par cause. */
export function importTroubleLines(trouble: ImportTrouble | null, timeZone: string): readonly string[] {
  if (trouble === null) return [];
  const local = utcToLocal(trouble.at, timeZone);
  const when = `${formatDayLabel(local.date)}, ${local.time.slice(0, 5)}`;
  return [
    ...(trouble.whole === null ? [] : [tImportTrouble(trouble.whole, { when })]),
    ...(trouble.files.length === 0 ? [] : [tImportTrouble('files', { when, files: trouble.files.map((type) => tImportTrouble(`type_${type}`)).join(', ') })]),
    ...(trouble.recompute ? [tImportTrouble('recompute', { when })] : []),
  ];
}
