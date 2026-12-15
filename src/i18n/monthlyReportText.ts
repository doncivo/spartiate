import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { monthlyReportFr } from './fr.monthlyReport';
import { formatTime } from '../domain/timeFormat';
import { getTimeFormat } from './formatPrefs';
import { INTL_LOCALE, upperFirst } from './units';

/** PDF-0330 : textes du bilan mensuel (catalogue à part, importé seulement par le bloc de Progrès › Séances et le générateur à la demande). */
export type MonthlyReportTextKey = keyof typeof monthlyReportFr;
export type MonthlyReportPlainKey = PlainCatalogKey<typeof monthlyReportFr>;

function translate(key: MonthlyReportTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = monthlyReportFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tMonthlyReport: CatalogTranslator<typeof monthlyReportFr> = translate;

const MONTH = new Intl.DateTimeFormat(INTL_LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_SHORT = new Intl.DateTimeFormat(INTL_LOCALE, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const LOCAL_DAY = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

const utc = (day: string): Date => new Date(`${day}T00:00:00.000Z`);

/** « Novembre 2026 » (mois `AAAA-MM`). */
export const formatReportMonth = (month: string): string => upperFirst(MONTH.format(utc(`${month}-01`)));
/** « 1er novembre 2026 », « 30 novembre 2026 ». */
export const formatReportDay = (day: string): string => DAY.format(utc(day)).replace(/^1 /, '1er ');
/** « 03/11 ». */
export const formatReportShortDay = (day: string): string => DAY_SHORT.format(utc(day));
/** Date et heure locales de création ; heure par le formateur unique (`formatTime`, réglage de format d'heure, 24 h par défaut). */
export const formatReportCreated = (ms: number): { readonly date: string; readonly time: string } => {
  const d = new Date(ms);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { date: LOCAL_DAY.format(d).replace(/^1 /, '1er '), time: formatTime(hhmm, getTimeFormat()) };
};
/** Nombre en français, au plus `digits` décimales (« 81,4 », « 0,45 »). */
export const formatReportNumber = (n: number, digits = 1): string => n.toLocaleString(INTL_LOCALE, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
/** Signe toujours écrit (« +0,4 », « −1,2 », « 0 »). */
export const formatReportSigned = (n: number, digits = 1): string => (n > 0 ? `+${formatReportNumber(n, digits)}` : n < 0 ? `−${formatReportNumber(-n, digits)}` : formatReportNumber(0, digits));
