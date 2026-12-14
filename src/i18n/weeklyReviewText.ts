import type { CatalogTranslator, PlainCatalogKey } from './catalogText';
import type { Recommendation, RecommendationKind, RecommendationRule, RecommendationSource, RecommendationTheme } from '../domain/review/weeklyRecommendations';
import type { FactKey, ReviewSentence, ReviewSource, ReviewTheme, WeekReview } from '../domain/review/weeklyReview';
import type { LocalDate } from '../domain/types';
import { weeklyReviewFr } from './fr.weeklyReview';
import { tPlural } from './plural';
import type { FormattedNumber } from './types';

/**
 * BILAN-029 : rendu du bilan de la semaine (catalogue à part, importé seulement par le bloc à la demande de Progrès › Bilan). Les paramètres
 * d'une phrase ne viennent que de ses sources (§ 17.3 : aucun chiffre inventé) ; la mise en forme d'une valeur est la même dans la phrase
 * et dans la liste de ses sources (`reviewSourceValues`), ce que vérifie weeklyReviewText.test.ts.
 */
export type WeeklyReviewTextKey = keyof typeof weeklyReviewFr;
/** CLEAN-0297 (C-085) : clés sans paramètre `{x}` (tables de libellés passées sans paramètre). */
export type WeeklyReviewPlainKey = PlainCatalogKey<typeof weeklyReviewFr>;

function translate(key: WeeklyReviewTextKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = weeklyReviewFr[key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (params[name] === undefined ? match : String(params[name]))) : text;
}
/** CLEAN-0297 (C-085) : paramètres typés comme par `catalogText` ; corps d'origine gardé ici (départ inchangé, import de type seul). */
export const tWeeklyReview: CatalogTranslator<typeof weeklyReviewFr> = translate;

const SOURCE: Readonly<Record<ReviewTheme, WeeklyReviewPlainKey>> = {
  sessions: 'sourceSessions',
  records: 'sourceRecords',
  volume: 'sourceVolume',
  weight: 'sourceWeight',
  nutrition: 'sourceNutrition',
  sleep: 'sourceSleep',
  cycle: 'sourceCycle',
};
const THEME: Readonly<Record<ReviewTheme, WeeklyReviewPlainKey>> = {
  sessions: 'theme_sessions',
  records: 'theme_records',
  volume: 'theme_volume',
  weight: 'theme_weight',
  nutrition: 'theme_nutrition',
  sleep: 'theme_sleep',
  cycle: 'theme_cycle',
};
const INSUFFICIENT: Readonly<Record<Exclude<ReviewTheme, 'sleep'>, WeeklyReviewPlainKey>> = {
  sessions: 'insufficientSessions',
  records: 'insufficientRecords',
  volume: 'insufficientVolume',
  weight: 'insufficientWeight',
  nutrition: 'insufficientNutrition',
  cycle: 'insufficientCycle',
};

const KCAL = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const MINUS = String.fromCharCode(0x2212);
const decimal = (n: number): string => String(n).replace('.', ',');
const signed = (n: number): string => (n > 0 ? `+${decimal(n)}` : n < 0 ? `${MINUS}${decimal(-n)}` : '0');
const duration = (minutes: number): string => `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')}`;

/** Valeur d'une source mise en forme comme dans la phrase. */
function formatValue(source: ReviewSource, muscleName: (id: string) => string): string {
  const { fact, value } = source;
  if (typeof value === 'boolean') return '';
  if (typeof value === 'string') return fact === 'volume.muscle' ? muscleName(value) : value;
  if (fact === 'weight.rateKg') return signed(value);
  if (fact === 'sleep.meanMinutes') return duration(value);
  if (fact === 'nutrition.meanKcal' || fact === 'nutrition.targetKcal') return KCAL.format(value);
  return decimal(value);
}

/** Valeurs des sources d'une phrase, mises en forme (vérification « aucun chiffre inventé », export). */
export function reviewSourceValues(sentence: ReviewSentence, muscleName: (id: string) => string): string[] {
  return sentence.sources.map((s) => formatValue(s, muscleName));
}

function numberOf(sentence: ReviewSentence, fact: FactKey): number {
  const value = sentence.sources.find((s) => s.fact === fact)?.value;
  return typeof value === 'number' ? value : 0;
}

function sessionCount(n: number): string {
  return tPlural(tWeeklyReview, n, 'sessionCountOne', 'sessionCount');
}

function nightsText(n: number): string {
  return n === 0 ? tWeeklyReview('nightsNone') : tPlural(tWeeklyReview, n, 'nightsOne', 'nights');
}

function recordsText(sentence: ReviewSentence): string {
  const n = numberOf(sentence, 'records.count');
  const listed = sentence.sources.filter((s) => s.fact === 'records.exercise').map((s) => String(s.value)).join(', ');
  const others = numberOf(sentence, 'records.others');
  const names = others > 0 ? tPlural(tWeeklyReview, others, 'recordsOtherOne', 'recordsOther', { names: listed }) : listed;
  return tPlural(tWeeklyReview, n, 'recordsOne', 'records', { names });
}

function volumeText(sentence: ReviewSentence, muscleName: (id: string) => string): string {
  const items: string[] = [];
  for (let i = 0; i + 1 < sentence.sources.length; i += 2) {
    const muscle = sentence.sources[i];
    const sets = sentence.sources[i + 1];
    if (muscle === undefined || sets === undefined || typeof sets.value !== 'number') continue;
    items.push(tPlural(tWeeklyReview, sets.value, 'volumeItemOne', 'volumeItem', { muscle: formatValue(muscle, muscleName), n: formatValue(sets, muscleName) }));
  }
  return tWeeklyReview('volumeTop', { items: items.join(', ') });
}

/** Texte d'une phrase (sans sa source). */
export function reviewText(sentence: ReviewSentence, muscleName: (id: string) => string): string {
  const v = (fact: FactKey): string => {
    const source = sentence.sources.find((s) => s.fact === fact);
    return source === undefined ? '' : formatValue(source, muscleName);
  };
  /** Les faits en kcal sont mis en forme par KCAL dans formatValue (milliers, espace fine insécable) : valeur marquée (I18N-0314). */
  const vKcal = (fact: FactKey): FormattedNumber => v(fact) as FormattedNumber;
  switch (sentence.kind) {
    case 'insufficient':
      return sentence.theme === 'sleep' ? tWeeklyReview('insufficientSleep', { nights: nightsText(numberOf(sentence, 'sleep.nights')) }) : tWeeklyReview(INSUFFICIENT[sentence.theme]);
    case 'sessionsPlanned':
      return tPlural(tWeeklyReview, numberOf(sentence, 'sessions.planned'), 'sessionsPlannedOne', 'sessionsPlanned', { count: sessionCount(numberOf(sentence, 'sessions.done')), planned: v('sessions.planned') });
    case 'sessionsDone':
      return tPlural(tWeeklyReview, numberOf(sentence, 'sessions.done'), 'sessionsDoneOne', 'sessionsDone');
    case 'sessionsPaused':
      return tWeeklyReview('sessionsPaused', { count: sessionCount(numberOf(sentence, 'sessions.done')) });
    case 'recordsSome':
      return recordsText(sentence);
    case 'recordsNone':
      return tWeeklyReview('recordsNone');
    case 'volumeTop':
      return volumeText(sentence, muscleName);
    case 'weightTrend':
      return tWeeklyReview('weightTrend', { kg: v('weight.trendKg') });
    case 'weightTrendRate':
      return tWeeklyReview('weightTrendRate', { kg: v('weight.trendKg'), rate: v('weight.rateKg') });
    case 'nutritionDays':
    case 'nutritionTarget': {
      const days = tPlural(tWeeklyReview, numberOf(sentence, 'nutrition.completeDays'), 'daysCountOne', 'daysCount');
      return tWeeklyReview(sentence.kind, { days, kcal: vKcal('nutrition.meanKcal'), target: vKcal('nutrition.targetKcal') });
    }
    case 'sleepMean':
      return tWeeklyReview('sleepMean', { duration: v('sleep.meanMinutes'), nights: nightsText(numberOf(sentence, 'sleep.nights')) });
    case 'cycleWeek':
    case 'cycleDeload':
      return tWeeklyReview(sentence.kind, { week: v('cycle.week'), total: v('cycle.total') });
    case 'cycleNone':
      return tWeeklyReview('cycleNone');
  }
}

/** PROG-0322 : source lisible d'une phrase (« Séances : source : séances closes »), affichée derrière ⓘ. */
export function reviewSourceLine(sentence: ReviewSentence): string {
  return tWeeklyReview('sourceLabel', { label: tWeeklyReview(SOURCE[sentence.theme]) });
}

/** PROG-0322 : thème d'une phrase, en minuscules (« séances »), pour la ligne « Pas assez de données : <thèmes> ». */
export function reviewThemeName(theme: ReviewTheme): string {
  return tWeeklyReview(THEME[theme]);
}

/** Phrase et source lisible : « 4 séances sur 4 prévues · source : séances closes ». */
export function reviewLine(sentence: ReviewSentence, muscleName: (id: string) => string): string {
  return `${reviewText(sentence, muscleName)} · ${tWeeklyReview('sourceLabel', { label: tWeeklyReview(SOURCE[sentence.theme]) })}`;
}

/*
 * Dates écrites ici avec Intl plutôt qu'avec i18n/format.ts (même raison que Progrès › Entraînement : ses fonctions inutilisées entreraient
 * dans ce bloc).
 */
const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayText = (day: LocalDate, withYear: boolean): string => (withYear ? DAY_MONTH_YEAR : DAY_MONTH).format(new Date(`${day}T00:00:00.000Z`)).replace(/^1 /, '1er ');

/** « Semaine du 9 au 15 novembre », « Semaine du 26 octobre au 1er novembre » ; années écrites si elles diffèrent. */
export function reviewWeekLabel(weekStart: LocalDate, weekEnd: LocalDate): string {
  const years = weekStart.slice(0, 4) !== weekEnd.slice(0, 4);
  const sameMonth = weekStart.slice(0, 7) === weekEnd.slice(0, 7);
  const from = sameMonth ? (weekStart.slice(8) === '01' ? '1er' : String(Number(weekStart.slice(8)))) : dayText(weekStart, years);
  return tWeeklyReview('weekLabel', { from, to: dayText(weekEnd, years) });
}

/** FIX-0323 (BL-235) : « Semaine dernière (09/11 – 15/11) », jour et mois sur deux chiffres. */
export function reviewLastWeekTitle(weekStart: LocalDate, weekEnd: LocalDate): string {
  const dayMonth = (day: LocalDate): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return tWeeklyReview('lastWeekTitle', { from: dayMonth(weekStart), to: dayMonth(weekEnd) });
}

export function reviewFileName(weekStart: LocalDate): string {
  return tWeeklyReview('fileName', { date: weekStart });
}

// --- Recommandations (BL-125, D-452, D-457) ---------------------------------------------------------------------------------------------

const REC_THEME: Readonly<Record<RecommendationTheme, WeeklyReviewPlainKey>> = { training: 'recThemeTraining', nutrition: 'recThemeNutrition', recovery: 'recThemeRecovery' };
const REC_TEXT = {
  trainingSessions: 'recTrainingSessions',
  trainingLight: 'recTrainingLight',
  trainingDeload: 'recTrainingDeload',
  trainingVolumeHigh: 'recTrainingVolumeHigh',
  trainingVolumeLow: 'recTrainingVolumeLow',
  trainingKeep: 'recTrainingKeep',
  nutritionLog: 'recNutritionLog',
  nutritionAbove: 'recNutritionAbove',
  nutritionBelow: 'recNutritionBelow',
  nutritionKeep: 'recNutritionKeep',
  recoverySleep: 'recRecoverySleep',
  recoveryKeep: 'recRecoveryKeep',
} as const satisfies Readonly<Record<Exclude<RecommendationKind, 'none'>, WeeklyReviewTextKey>>;
const REC_RULE: Readonly<Record<RecommendationRule, WeeklyReviewPlainKey>> = {
  plannedSessions: 'rulePlannedSessions',
  lightWeek: 'ruleLightWeek',
  setRange: 'ruleSetRange',
  completeDays: 'ruleCompleteDays',
  targetGap: 'ruleTargetGap',
  sleepDuration: 'ruleSleepDuration',
};

/** Valeur d'une source de recommandation, mise en forme comme dans son texte. */
function formatRecValue(source: RecommendationSource, muscleName: (id: string) => string): string {
  if (source.fact === 'sleep.minMinutes' && typeof source.value === 'number') return duration(source.value);
  if (source.fact === 'nutrition.completeDays' && typeof source.value === 'number') return tPlural(tWeeklyReview, source.value, 'daysCountOne', 'daysCount');
  return formatValue(source as ReviewSource, muscleName);
}

/** Valeurs des sources d'une recommandation, mises en forme (vérification « aucun chiffre inventé »). */
export function recommendationSourceValues(rec: Recommendation, muscleName: (id: string) => string): string[] {
  return rec.sources.map((s) => formatRecValue(s, muscleName));
}

/** Texte d'une recommandation, thème compris, sans sa règle. */
export function recommendationText(rec: Recommendation, muscleName: (id: string) => string): string {
  const theme = tWeeklyReview(REC_THEME[rec.theme]);
  if (rec.kind === 'none') return tWeeklyReview('recLine', { theme, text: tWeeklyReview('recNone') });
  const v = (fact: RecommendationSource['fact']): string => {
    const source = rec.sources.find((s) => s.fact === fact);
    return source === undefined ? '' : formatRecValue(source, muscleName);
  };
  /** Les faits en kcal sont mis en forme par KCAL dans formatValue (milliers, espace fine insécable) : valeur marquée (I18N-0314). */
  const vKcal = (fact: RecommendationSource['fact']): FormattedNumber => v(fact) as FormattedNumber;
  const min = rec.theme === 'nutrition' ? v('nutrition.minDays') : rec.theme === 'recovery' ? v('sleep.minMinutes') : v('range.min');
  const text = tWeeklyReview(REC_TEXT[rec.kind], {
    done: v('sessions.done'),
    planned: v('sessions.planned'),
    muscle: v('volume.muscle'),
    sets: v('volume.sets'),
    min,
    max: v('range.max'),
    days: v('nutrition.completeDays'),
    kcal: vKcal('nutrition.meanKcal'),
    target: vKcal('nutrition.targetKcal'),
    pct: v('nutrition.tolerancePct'),
    duration: v('sleep.meanMinutes'),
    week: v('cycle.week'),
    total: v('cycle.total'),
  });
  return tWeeklyReview('recLine', { theme, text });
}

/** PROG-0322 : règle lisible d'une recommandation (« règle : … »), affichée derrière ⓘ ; sans règle, rien. */
export function recommendationRuleLine(rec: Recommendation): string | null {
  return rec.rule === null ? null : tWeeklyReview('ruleLabel', { rule: tWeeklyReview(REC_RULE[rec.rule]) });
}

/** Recommandation et sa règle lisible : « Nutrition : … · règle : … » ; sans règle (aucune donnée), le texte seul. */
export function recommendationLine(rec: Recommendation, muscleName: (id: string) => string): string {
  const text = recommendationText(rec, muscleName);
  return rec.rule === null ? text : `${text} · ${tWeeklyReview('ruleLabel', { rule: tWeeklyReview(REC_RULE[rec.rule]) })}`;
}

/** Fichier Markdown du bilan d'une semaine : titre, semaine, une ligne par phrase avec sa source, recommandations, mention locale. */
export function reviewMarkdown(review: WeekReview, muscleName: (id: string) => string, recommendations: readonly Recommendation[] = []): string {
  const recs = recommendations.length === 0 ? [] : ['', `### ${tWeeklyReview('recommendationsTitle')}`, '', ...recommendations.map((r) => `- ${recommendationLine(r, muscleName)}`)];
  return [`# ${tWeeklyReview('title')}`, '', `## ${reviewWeekLabel(review.weekStart, review.weekEnd)}`, '', ...review.sentences.map((s) => `- ${reviewLine(s, muscleName)}`), ...recs, '', tWeeklyReview('exportFoot'), ''].join('\n');
}
