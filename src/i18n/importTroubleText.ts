import type { ImportTrouble } from '../domain/recovery/importTrouble';
import { utcToLocal } from '../domain/timeZone';
import { catalogText } from './catalogText';
import { formatDayLabel } from './format';
import { importTroubleFr } from './fr.importTrouble';

const tImportTrouble = catalogText(importTroubleFr);

/** D-1443 : une des phrases de l'échec dit déjà « Les valeurs peuvent être dépassées » (import entier ou calcul en échec ; un import incomplet ne le dit pas). */
export const troubleSaysOutdated = (trouble: ImportTrouble | null): boolean => trouble !== null && (trouble.whole !== null || trouble.recomputeAt !== null);

/** Phrases de l'échec gardé, une par cause et par essai, avec le jour et l'heure locale (24 h) de cette cause. */
export function importTroubleLines(trouble: ImportTrouble | null, timeZone: string): readonly string[] {
  if (trouble === null) return [];
  const instants = [trouble.whole?.at, trouble.recomputeAt, ...trouble.files.map((f) => f.at)].filter((at) => typeof at === 'string');
  const latest = Math.max(...instants.map((at) => Date.parse(at)));
  const when = (at: string): string => {
    const local = utcToLocal(at, timeZone);
    return `${formatDayLabel(local.date)}, ${local.time.slice(0, 5)}`;
  };
  const params = (at: string) => ({ import: tImportTrouble(Date.parse(at) === latest ? 'latest' : 'earlier'), when: when(at) });
  const groups = new Map<string, { readonly cause: 'unread' | 'absent'; readonly at: string; readonly names: string[] }>();
  for (const { type, cause, at } of trouble.files) {
    const group = groups.get(`${cause} ${at}`) ?? { cause, at, names: [] };
    group.names.push(tImportTrouble(`type_${type}`));
    groups.set(`${cause} ${at}`, group);
  }
  return [
    ...(trouble.whole === null ? [] : [tImportTrouble(trouble.whole.cause, params(trouble.whole.at))]),
    ...[...groups.values()].map((g) => tImportTrouble(g.cause, { ...params(g.at), files: g.names.join(', ') })),
    ...(trouble.recomputeAt === null ? [] : [tImportTrouble('recompute', { when: when(trouble.recomputeAt) })]),
  ];
}
