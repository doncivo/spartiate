import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { achievementsFr } from './fr.achievements';
import { formatLocaleNumber, INTL_LOCALE } from './units';

/** SUCCES-0340 : textes des succès, à part du catalogue principal ; importé seulement par des blocs chargés à la demande. */
export type AchievementsTextKey = keyof typeof achievementsFr;
export type AchievementsPlainKey = PlainCatalogKey<typeof achievementsFr>;

function translate(key: AchievementsTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = achievementsFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tAchievements: CatalogTranslator<typeof achievementsFr> = translate;

const DATE = new Intl.DateTimeFormat(INTL_LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
/** Jour local « 12/11/2026 ». */
export const formatAchievementDay = (day: string): string => DATE.format(new Date(`${day}T00:00:00.000Z`));
/** Charge d'un palier, « 100 kg » ou « 2 × 25 kg » (deux haltères, D-261). */
export const formatAchievementLoad = (kg: number, pair: boolean): string => tAchievements(pair ? 'kgPair' : 'kg', { kg: formatLocaleNumber(kg) });
