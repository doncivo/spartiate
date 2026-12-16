import type { LoadField } from '../domain/training/assisted';
import type { WeekSummary, WeekSummaryRecord, WeekSummarySession, WeekSummarySet } from '../domain/review/weekSummary';
import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import { frFirst } from './format';
import { weekSummaryFr } from './fr.weekSummary';
import { tPlural } from './plural';
import { formatLocaleNumber, formatQuantity, INTL_LOCALE, upperFirst } from './units';

/**
 * RESUME-0340 (BL-226, D-1054, D-1151) : texte copié du résumé de la semaine, rendu depuis le modèle pur `weekSummary` (seules les valeurs du
 * modèle y entrent : aucune donnée corporelle). Catalogue à part, importé seulement par le bloc du bilan (à la demande). Nombres par
 * `formatLocaleNumber`, dates par `Intl` (fr).
 */
export type WeekSummaryTextKey = keyof typeof weekSummaryFr;
export type WeekSummaryPlainKey = PlainCatalogKey<typeof weekSummaryFr>;

function translate(key: WeekSummaryTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = weekSummaryFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
export const tWeekSummary: CatalogTranslator<typeof weekSummaryFr> = translate;

const utc = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
const DAY_MONTH = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_ONLY = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', timeZone: 'UTC' });
const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat(INTL_LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const num = (n: number): string => formatLocaleNumber(n, { maximumFractionDigits: 2 });
/** Mètres groupés par milliers (U+202F), même formateur que trainingText (formatMeters = formatQuantity), sans importer son catalogue. */
const formatMeters = formatQuantity;

/** « du 9 au 15 décembre 2026 », « du 30 novembre au 6 décembre 2026 », « du 26 décembre 2026 au 1er janvier 2027 ». */
function rangeParams(start: string, end: string): { start: string; end: string } {
  const endText = frFirst(DAY_MONTH_YEAR.format(utc(end)));
  if (start.slice(0, 4) !== end.slice(0, 4)) return { start: frFirst(DAY_MONTH_YEAR.format(utc(start))), end: endText };
  if (start.slice(0, 7) !== end.slice(0, 7)) return { start: frFirst(DAY_MONTH.format(utc(start))), end: endText };
  const day = DAY_ONLY.format(utc(start));
  return { start: day === '1' ? '1er' : day, end: endText };
}

const LOAD_KEY: Readonly<Record<LoadField, 'load' | 'ballast' | 'assistance'>> = { load: 'load', ballast: 'ballast', assistance: 'assistance' };
const KIND_KEY: Partial<Readonly<Record<WeekSummarySet['kind'], WeekSummaryPlainKey>>> = { drop: 'kind_drop', partial: 'kind_partial', warmup: 'kind_warmup' };

/** Une série : « 80 kg × 8 (RIR 2) », « +10 kg × 6 », « assistance 20 kg × 10 », « 12 rép. », « 60 s », « 2 000 m en 480 s ». */
export function weekSummarySetText(set: WeekSummarySet, field: LoadField): string {
  // Lest ou assistance à 0 : rien à dire (le poids de corps n'est jamais lu) ; une charge de 0 kg est une charge saisie, dite telle quelle.
  const load = set.loadKg === null || (field !== 'load' && set.loadKg === 0) ? null : tWeekSummary(LOAD_KEY[field], { kg: num(set.loadKg) });
  const parts: string[] = [];
  if (set.reps !== null) parts.push(load === null ? tWeekSummary('reps', { reps: num(set.reps) }) : tWeekSummary('loadReps', { load, reps: num(set.reps) }));
  else if (load !== null) parts.push(load);
  const duration = set.durationSec === null ? null : tWeekSummary('duration', { sec: num(set.durationSec) });
  const distance = set.distanceM === null ? null : tWeekSummary('distance', { m: formatMeters(set.distanceM) });
  if (distance !== null && duration !== null) parts.push(tWeekSummary('distanceDuration', { distance, duration }));
  else if (distance !== null) parts.push(distance);
  else if (duration !== null) parts.push(duration);
  const text = parts.join(' ');
  const notes: string[] = [];
  if (set.rir !== null) notes.push(tWeekSummary('rir', { rir: num(set.rir) }));
  const kind = KIND_KEY[set.kind];
  if (kind !== undefined) notes.push(tWeekSummary(kind));
  return notes.length === 0 ? text : tWeekSummary('annotations', { text, notes: notes.join(', ') });
}

const recordText = (r: WeekSummaryRecord): string =>
  tWeekSummary(r.kind === 'load' ? 'recordLoad' : 'recordSetVolume', { name: r.exerciseName, value: num(r.value), previous: num(r.previous) });

function sessionLines(session: WeekSummarySession): string[] {
  const title = tWeekSummary('sessionTitle', { day: upperFirst(frFirst(WEEKDAY_DAY_MONTH.format(utc(session.day)))), name: session.name });
  const lines = [session.deload ? tWeekSummary('deload', { title }) : title];
  for (const x of session.exercises) {
    lines.push(tWeekSummary('exerciseLine', { name: x.name, sets: x.sets.map((s) => weekSummarySetText(s, x.loadField)).join(tWeekSummary('setSeparator')) }));
  }
  if (session.records.length > 0) lines.push(tWeekSummary('records', { list: session.records.map(recordText).join(tWeekSummary('setSeparator')) }));
  return lines;
}

/** Texte complet copié dans le presse-papiers. */
export function weekSummaryText(summary: WeekSummary): string {
  const lines = [tWeekSummary('header', rangeParams(summary.start, summary.end))];
  if (summary.sessions.length === 0) lines.push(tWeekSummary('none'));
  else {
    const sessions = tPlural(tWeekSummary, summary.sessions.length, 'sessionsOne', 'sessions');
    const sets = tPlural(tWeekSummary, summary.setCount, 'setsOne', 'sets');
    lines.push(tWeekSummary('counts', { sessions, sets }));
    for (const session of summary.sessions) lines.push('', ...sessionLines(session));
  }
  lines.push('', tWeekSummary('footer'));
  return lines.join('\n');
}
