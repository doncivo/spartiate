import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import type { FormattedNumber } from './types';
import { formatQuantity, NONE } from './units';
import { trainingFr } from './fr.training';

/** Textes de l'Entraînement, à part du catalogue principal ; importé seulement par des modules chargés à la demande. */
export type TrainingTextKey = keyof typeof trainingFr;
/** CLEAN-0297 (C-085) : clés sans paramètre `{x}` (tables de libellés passées sans paramètre). */
export type TrainingPlainKey = PlainCatalogKey<typeof trainingFr>;

function translate(key: TrainingTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = trainingFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
/** CLEAN-0297 (C-085) : paramètres typés comme par `catalogText` ; corps d'origine gardé ici (départ inchangé, import de type seul). */
export const tTraining: CatalogTranslator<typeof trainingFr> = translate;

/** Nombre affiché avec la virgule française : 2.5 → « 2,5 ». */
export const formatNumber = (n: number): string => String(n).replace('.', ',');


/** SHELL-0311b (C-084, D-809) : mètres d'un exercice de distance, « 1 250 », « 22,5 » (virgule française). */
export const formatMeters = formatQuantity;

/** Valeur absente : « — » (jamais 0), sinon la valeur par le formateur donné (I18N-0314). */
export const orNone = (n: number | null | undefined, format: (x: number) => FormattedNumber): FormattedNumber => (n == null ? (NONE as FormattedNumber) : format(n));

/** ERGO-02 (D-261) : charge d'exercice affichée, « 2 × 26 kg » pour deux haltères (`dumbbellsHeld` = 2), sinon « 26 kg ». */
export const formatExerciseLoad = (kg: number, held: 1 | 2 | null): string =>
  tTraining(held === 2 ? 'loadPair' : 'loadSingle', { load: formatNumber(kg) });

/** Lecture d'un nombre saisi (virgule ou point) ; vide ou illisible → null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '' || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** Chrono de séance : 95 000 ms → « 1:35 », 3 725 000 ms → « 1:02:05 ». */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${String(h)}:${String(m).padStart(2, '0')}:${s}` : `${String(m)}:${s}`;
}

/** FIX-0320a (D-1014) : chrono borné de la séance (`sessionClockMs`) : « 45:00 », « plus de 24 h » au-delà ; illisible : « 0:00 ». */
export const formatSessionClock = (clock: { readonly ms: number; readonly overCap: boolean } | null): string =>
  clock?.overCap === true ? tTraining('sessionClockOverCap') : formatClock(clock?.ms ?? 0);

/** FIX-0320a (D-1014) : jour et date courte d'une séance, « jeudi », « 3/12 » (heure locale). */
export function formatWeekdayDate(iso: string): { readonly weekday: string; readonly date: string } {
  const d = new Date(iso);
  const weekday = tTraining('weekdayNames').split('|')[(d.getDay() + 6) % 7] ?? '';
  return { weekday, date: `${String(d.getDate())}/${String(d.getMonth() + 1)}` };
}

/** Jour d'une séance passée : « 26 octobre » (heure locale). */
export const formatDay = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** ERGO-02 : jour court d'une séance passée, « ven. 30 oct. » (heure locale), comme la fiche de l'aperçu. */
export const formatShortDay = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Volume en kg, à la française : séparateur de milliers fine insécable, virgule décimale, au dixième (1417.5 → « 1 417,5 », 1000 → « 1 000 »).
 */
export function formatVolume(kg: number): string {
  const tenths = Math.round(kg * 10);
  const whole = Math.trunc(tenths / 10);
  const decimal = Math.abs(tenths % 10);
  const grouped = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${tenths < 0 ? '-' : ''}${grouped}${decimal === 0 ? '' : `,${String(decimal)}`}`;
}

/** Durée de repos : 150 → « 2 min 30 s », 90 → « 1 min 30 s », 120 → « 2 min », 45 → « 45 s ». */
export function formatRest(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return tTraining('seconds', { s });
  return s === 0 ? tTraining('minutes', { m }) : tTraining('minutesSeconds', { m, s });
}
