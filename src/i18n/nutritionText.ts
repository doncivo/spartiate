import type { FormattedNumber } from './types';
import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { formatDayMonth as formatDayMonthFr, frFirst } from './format';
import { nutritionFr } from './fr.nutrition';

/** Textes de l'onglet Nutrition (I4-03) ; importé seulement par les blocs à la demande de Nutrition et de la carte d'Aujourd'hui. */
export type NutritionTextKey = keyof typeof nutritionFr;
/** CLEAN-0297 (C-085) : clés sans paramètre `{x}` (tables de libellés passées sans paramètre). */
export type NutritionPlainKey = PlainCatalogKey<typeof nutritionFr>;

function translate(key: NutritionTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = nutritionFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
/** CLEAN-0297 (C-085) : paramètres typés comme par `catalogText` ; corps d'origine gardé ici (départ inchangé, import de type seul). */
export const tNutrition: CatalogTranslator<typeof nutritionFr> = translate;

const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const TENTH = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const HUNDREDTH = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** Entier lisible (« 2 650 », espace fine insécable des milliers). */
export const formatInt = (n: number): FormattedNumber => NUMBER.format(n) as FormattedNumber;
/** Au dixième (« 7,5 »). */
export const formatTenth = (n: number): FormattedNumber => TENTH.format(n) as FormattedNumber;
/** Au centième, pour les kilos de pente (« −0,35 »). */
export const formatKgDelta = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${HUNDREDTH.format(Math.abs(n))}`;
/** Écart signé en kcal (« −310 », « +50 »). */
export const formatSigned = (n: number): FormattedNumber => (`${n > 0 ? '+' : n < 0 ? '−' : ''}${NUMBER.format(Math.abs(n))}`) as FormattedNumber;
/** Valeur inconnue : « — », jamais 0. */
export const orDash = <F extends string = FormattedNumber>(n: number | null, format: (x: number) => F = formatTenth as unknown as (x: number) => F): F | FormattedNumber => (n === null ? (tNutrition('unknown') as FormattedNumber) : format(n));

const toUtc = (date: string): Date => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};

/** « lun. 9 nov. » */
export const formatDayShort = (date: string): string => frFirst(new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(toUtc(date)));
/** « lundi 9 novembre » */
export const formatDayLong = (date: string): string => frFirst(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(toUtc(date)));
/** « lundi 9 » */
export const formatWeekdayDay = (date: string): string => `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' }).format(toUtc(date))} ${frFirst(String(toUtc(date).getUTCDate()))}`;
/** « 9 novembre » */
export const formatDayMonth = (date: string): string => formatDayMonthFr(date, 'long');

export const weekdayNames = (): readonly string[] => nutritionFr.weekdays.split('|');
/** ERGO-03 : « lundi 16/11 » (jour de la semaine en toutes lettres, jour et mois sur deux chiffres). */
export const formatWeekdayDate = (date: string): string => {
  const d = toUtc(date);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${weekdayNames()[(d.getUTCDay() + 6) % 7] ?? ''} ${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}`;
};
/** ERGO-03 : jours en toutes lettres, « le mercredi et le dimanche » (1 = lundi … 7 = dimanche). */
export const formatWeekdayList = (days: readonly number[]): string =>
  new Intl.ListFormat('fr-FR', { type: 'conjunction' }).format(days.map((n) => tNutrition('restDayArticle', { day: weekdayNames()[n - 1] ?? '' })));
