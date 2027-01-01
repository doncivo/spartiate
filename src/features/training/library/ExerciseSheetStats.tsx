import { tPlural } from '../../../i18n/plural';
import { formatLocaleNumber } from '../../../i18n/units';
import type { Exercise, ExerciseSession } from '../../../domain/training/types';
import type { IsoDateTime } from '../../../domain/types';
import { confidencePercent } from '../../../domain/training/explain';
import { formatExerciseLoad, formatNumber, formatShortDay, tTraining, type TrainingTextKey, type TrainingPlainKey } from '../../../i18n/trainingText';
import { HeroFigure, SectionTitle } from '../../../ui';
import type { Held } from '../loadDisplay';
import { exerciseRating } from '../../../domain/training/exerciseRating';
import { InfoTip } from '../../../ui/InfoTip';
import type { SheetBodyweight } from './useBodyweight';
import { sheetStats, type SheetOneRm, type SheetSession, type SheetTrend } from '../../../domain/training/exerciseSheet';

/**
 * ERGO-02 : blocs chiffrés de la fiche exercice (aperçu Fiche-apres, PC-Fiche-apres), chargés à la demande avec la fiche : 1RM estimé en chiffre
 * héros, record, évolution sur 8 semaines, séances récentes. Une donnée absente s'écrit « — » avec sa raison, jamais un chiffre inventé.
 * Charge de deux haltères en « 2 × 26 kg » (D-261) ; la valeur lue reste celle d'un haltère.
 */

/** Historique de l'exercice tel que la fiche l'a lu : en cours, illisible, ou les séances closes. */
export type SheetHistory = 'loading' | 'error' | readonly ExerciseSession[];

interface StatsProps {
  readonly history: SheetHistory;
  readonly exercise: Exercise;
  readonly held: Held;
  readonly now: IsoDateTime;
  /** Q-222 B (D-1408) : poids de corps d'un exercice lesté ; absent : aucun. */
  readonly bodyweight?: SheetBodyweight;
}

const REASON_KEY: Readonly<Record<Extract<SheetOneRm, { kind: 'none' }>['reason'], TrainingPlainKey>> = {
  noHistory: 'sheetNoHistory',
  noValid: 'sheetNoValid',
  notLoad: 'sheetNotLoad',
  bodyweight: 'sheetBodyweight',
  assisted: 'sheetAssisted',
};
const DIFFICULTY_KEY = { easy: 'sheetEasy', ok: 'sheetOk', hard: 'sheetHard' } as const satisfies Readonly<Record<string, TrainingTextKey>>;

function Loading() {
  return (
    <p className="ct-training__muted" role="status">
      {tTraining('loading')}
    </p>
  );
}

/**
 * Tracé du 1RM estimé (8 semaines). SEANCE-0307 (§ 14.2 a, D-394 : SVG maison) : axe des charges (repères mini et maxi en kg) et axe du temps
 * (première et dernière séance), points placés à leur date ; image nommée par une phrase (de … à …) et tableau des valeurs pour VoiceOver,
 * masqué à l'œil (D-883). Pas de `preserveAspectRatio="none"` : les repères écrits ne sont jamais déformés.
 */
function Trend({ points, held }: { readonly points: SheetTrend['points']; readonly held: Held }) {
  const W = 400;
  const H = 140;
  const LEFT = 60;
  const RIGHT = 12;
  const TOP = 12;
  const BOTTOM = 28;
  const kgs = points.map((p) => p.kg);
  const lo = Math.floor(Math.min(...kgs));
  const hi = Math.max(Math.ceil(Math.max(...kgs)), lo + 1);
  const times = points.map((p) => Date.parse(p.endedAt));
  const t0 = Math.min(...times);
  const tSpan = Math.max(...times) - t0 || 1;
  const x = (t: number): number => Math.round(LEFT + ((t - t0) / tSpan) * (W - LEFT - RIGHT));
  const y = (kg: number): number => Math.round(TOP + ((hi - kg) / (hi - lo)) * (H - TOP - BOTTOM));
  const coords = points.map((p, i) => `${String(x(times[i] ?? t0))},${String(y(p.kg))}`);
  const kgText = (kg: number, step: number): string => {
    const n = formatNumber(Math.round(kg / step) * step);
    return tTraining('sheetTrendKg', { n: held === 2 ? `2 × ${n}` : n });
  };
  const first = points[0];
  const last = points.at(-1);
  const label =
    first === undefined || last === undefined
      ? tTraining('sheetTrendChart')
      : tTraining('sheetTrendChartLabel', { n: points.length, first: kgText(first.kg, 1), firstDate: formatShortDay(first.endedAt), last: kgText(last.kg, 1), lastDate: formatShortDay(last.endedAt) });
  const lastPoint = coords.at(-1)?.split(',') ?? ['0', '0'];
  return (
    <>
      <svg className="ct-sheet__chart" viewBox={`0 0 ${String(W)} ${String(H)}`} role="img" aria-label={label}>
        <g className="ct-sheet__axis ct-sheet__axis--y" aria-hidden="true">
          <line className="ct-sheet__chart-base" x1={LEFT} y1={TOP} x2={LEFT} y2={H - BOTTOM} />
          <text x={LEFT - 8} y={y(hi)} textAnchor="end" dominantBaseline="middle">
            {kgText(hi, 1)}
          </text>
          <text x={LEFT - 8} y={y(lo)} textAnchor="end" dominantBaseline="middle">
            {kgText(lo, 1)}
          </text>
        </g>
        <g className="ct-sheet__axis ct-sheet__axis--x" aria-hidden="true">
          <line className="ct-sheet__chart-base" x1={LEFT} y1={H - BOTTOM} x2={W - RIGHT} y2={H - BOTTOM} />
          <text x={LEFT} y={H - 8} textAnchor="start">
            {first === undefined ? '' : formatShortDay(first.endedAt)}
          </text>
          <text x={W - RIGHT} y={H - 8} textAnchor="end">
            {last === undefined ? '' : formatShortDay(last.endedAt)}
          </text>
        </g>
        <polyline className="ct-sheet__chart-line" points={coords.join(' ')} aria-hidden="true" />
        <circle className="ct-sheet__chart-dot" cx={lastPoint[0]} cy={lastPoint[1]} r="4" aria-hidden="true" />
      </svg>
      <table className="ct-visually-hidden" aria-label={tTraining('sheetTrendChart')}>
        <thead>
          <tr>
            <th scope="col">{tTraining('sheetTrendColSession')}</th>
            <th scope="col">{tTraining('sheetTrendColValue')}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.endedAt}>
              <td>{formatShortDay(p.endedAt)}</td>
              <td>{kgText(p.kg, 0.5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** SUCCES-0340 (D-1256, D-1257, D-1333) : note de l'exercice sur 10 sous le 1RM estimé (somme des parties affichées) ; calcul derrière ⓘ. */
function Rating({ history, now }: { readonly history: readonly ExerciseSession[]; readonly now: IsoDateTime }) {
  const rating = exerciseRating(history, now);
  return (
    <div className="ct-sheet__rating">
      <p className="ct-sheet__rating-value">
        {rating.kind === 'value' ? tTraining('sheetRatingValue', { score: formatLocaleNumber(rating.score) }) : tTraining('sheetRatingNone', { n: rating.sessions })}
      </p>
      <InfoTip subject={tTraining('sheetRating')} text={tTraining('sheetRatingInfo')} />
      {rating.kind === 'value' ? (
        <p className="ct-training__muted ct-sheet__rating-parts">{tTraining('sheetRatingParts', { stability: formatLocaleNumber(rating.stability), progression: formatLocaleNumber(rating.progression) })}</p>
      ) : null}
    </div>
  );
}

const tenth = (kg: number): string => formatNumber(Math.round(kg * 10) / 10);

/** 1RM estimé (chiffre héros), record, 8 semaines. */
export function SheetFigures({ history, exercise, held, now, bodyweight = null }: StatsProps) {
  if (history === 'loading' || bodyweight === 'loading') return <Loading />;
  if (history === 'error')
    return (
      <div className="ct-sheet__figures">
        <div className="ct-sheet__figure">
          <SectionTitle level={3}>{tTraining('sheetOneRm')}</SectionTitle>
          <p className="ct-sheet__none">{tTraining('sheetNone')}</p>
          <p className="ct-training__muted">{tTraining('sheetReadError')}</p>
        </div>
      </div>
    );
  const stats = sheetStats(history, exercise, now, bodyweight === 'error' ? null : bodyweight);
  const { oneRm, record, trend } = stats;
  const pair = held === 2;
  const deltaText =
    trend === null
      ? null
      : Math.round(trend.deltaKg * 2) === 0
        ? tTraining('sheetTrendFlat')
        : tTraining(trend.deltaKg > 0 ? (pair ? 'sheetTrendUpPair' : 'sheetTrendUp') : pair ? 'sheetTrendDownPair' : 'sheetTrendDown', { n: formatNumber(Math.round(Math.abs(trend.deltaKg) * 2) / 2) });
  return (
    <>
      <div className="ct-sheet__figures">
        <div className="ct-sheet__figure">
          <SectionTitle level={3}>{tTraining('sheetOneRm')}</SectionTitle>
          {oneRm.kind === 'value' ? (
            <>
              <HeroFigure className="ct-sheet__hero" value={pair ? `2 × ${formatNumber(Math.round(oneRm.kg))}` : formatNumber(Math.round(oneRm.kg))} unit="kg" />
              <p className="ct-training__muted">
                {tPlural(tTraining, oneRm.sessions, 'sheetOneRmMetaOne', 'sheetOneRmMeta', { percent: confidencePercent(oneRm.confidence) })}
              </p>
              {/* Lesté : total et lest équivalent (D-1408) ; la note sur 10 se calcule sur la charge saisie seule, elle reste absente comme avant. */}
              {oneRm.ballastKg === undefined ? <Rating history={history} now={now} /> : <p className="ct-training__muted">{tTraining('sheetOneRmBallast', { total: tenth(oneRm.kg), ballast: tenth(oneRm.ballastKg) })}</p>}
            </>
          ) : (
            <>
              <p className="ct-sheet__none">{tTraining('sheetNone')}</p>
              <p className="ct-training__muted">{tTraining(oneRm.reason === 'bodyweight' && bodyweight === 'error' ? 'sheetBodyweightError' : REASON_KEY[oneRm.reason])}</p>
            </>
          )}
        </div>
        <div className="ct-sheet__figure ct-sheet__figure--side">
          <SectionTitle level={3}>{tTraining('sheetRecord')}</SectionTitle>
          {record === null ? (
            <>
              <p className="ct-sheet__none">{tTraining('sheetNone')}</p>
              <p className="ct-training__muted">{tTraining('sheetNoRecord')}</p>
            </>
          ) : (
            <>
              <p className="ct-sheet__record">{tTraining('sheetRecordValue', { load: formatExerciseLoad(record.loadKg, held), reps: record.reps })}</p>
              <p className="ct-training__muted">{formatShortDay(record.endedAt)}</p>
            </>
          )}
        </div>
      </div>
      <div className="ct-sheet__trend">
        <div className="ct-sheet__trend-head">
          <SectionTitle level={3}>{tTraining('sheetTrend')}</SectionTitle>
          {deltaText === null ? null : <span className={trend !== null && trend.deltaKg > 0 ? 'ct-sheet__delta ct-sheet__delta--up' : 'ct-sheet__delta'}>{deltaText}</span>}
        </div>
        {trend === null ? (
          <p className="ct-training__muted">{tTraining('sheetTrendNone')}</p>
        ) : (
          <figure className="ct-sheet__chart-box">
            <Trend points={trend.points} held={held} />
          </figure>
        )}
      </div>
    </>
  );
}

function sessionLine(session: SheetSession, held: Held): string {
  return session.groups
    .map((g) => {
      const reps = g.reps.join(tTraining('sheetRepsJoin'));
      const line = g.loadKg === null ? reps : tTraining('sheetLine', { load: formatExerciseLoad(g.loadKg, held), reps });
      // Q-152 A (D-1327) : « + 2 mini-séries (8 reps) » après l'activation.
      return g.minis === undefined ? line : `${line} ${tPlural(tTraining, g.minis.count, 'sheetMinisOne', 'sheetMinis', { reps: formatLocaleNumber(g.minis.reps) })}`;
    })
    .join(tTraining('sheetGroupJoin'));
}

/** Séances récentes (5, « Dernières séances ») ou toutes (« Historique ») : date, séries, ressenti. */
export function SheetSessions({ history, exercise, held, now, limit, label }: StatsProps & { readonly limit: number | null; readonly label: string }) {
  if (history === 'loading') return <Loading />;
  if (history === 'error') return <p className="ct-training__muted">{tTraining('sheetReadError')}</p>;
  const sessions = sheetStats(history, exercise, now).sessions;
  const shown = limit === null ? sessions : sessions.slice(0, limit);
  if (shown.length === 0)
    return (
      <p className="ct-training__muted">
        {tTraining('sheetNone')} {tTraining('sheetNoHistory')}
      </p>
    );
  return (
    <ul className="ct-sheet__sessions" aria-label={label}>
      {shown.map((s) => (
        <li key={s.workoutId} className="ct-sheet__session">
          <span className="ct-training__muted">{formatShortDay(s.endedAt)}</span>
          <span className="ct-sheet__session-sets">{sessionLine(s, held)}</span>
          <span className="ct-training__muted ct-sheet__session-feel">{s.deload ? tTraining('sheetDeload') : s.difficulty === null ? '' : tTraining(DIFFICULTY_KEY[s.difficulty])}</span>
        </li>
      ))}
    </ul>
  );
}
