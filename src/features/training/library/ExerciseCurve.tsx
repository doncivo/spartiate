import { useEffect, useId, useMemo, useState } from 'react';
import {
  CURVE_PERIODS,
  CURVE_SESSIONS_LOADED,
  DEFAULT_CURVE_PERIOD,
  curvePoints,
  exerciseCurve,
  inCurvePeriod,
  type CurveMetric,
  type CurvePeriod,
  type CurvePoint,
  type CurveSession,
} from '../../../domain/training/exerciseCurve';
import type { Exercise, ExerciseSession } from '../../../domain/training/types';
import type { IsoDateTime, LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { tPlural } from '../../../i18n/plural';
import { ballastOf } from '../../../domain/training/exerciseSheet';
import { formatCurveNumber, tCurve } from '../../../i18n/trainingCurveText';
import { formatExerciseLoad, formatShortDay } from '../../../i18n/trainingText';
import { SectionTitle, SegmentedControl } from '../../../ui';
import { periodCurveGeometry } from '../../bodyProgress/bodyZone';
import type { Held } from '../loadDisplay';
import { useBodyweight } from './useBodyweight';
import './ExerciseCurve.css';
import { reportRead } from '../historyReport';

/**
 * COURBE-0330 (BL-209, D-1025) : courbe d'un exercice, dans la fiche de la Bibliothèque (onglet Historique sur l'iPhone, colonne de droite
 * sur le PC) et dans la séance (menu « … » de l'exercice). Bloc à la demande avec son catalogue de textes. Trois courbes (1RM estimé du
 * moteur, meilleure série, volume), records marqués par une forme (point cerclé, pas la couleur seule), périodes, tableau des séances de
 * la période sous la courbe. Calculs dans `src/domain/training/exerciseCurve.ts` ; tracé par la géométrie de la courbe de Corps
 * (`periodCurveGeometry`) ; lecture par le dépôt de progression (séances closes seulement). SVG maison (D-394), tokens de couleur.
 */

export interface ExerciseCurveProps {
  readonly access: DataAccess;
  readonly exercise: Exercise;
  readonly held: Held;
  /** Jour local d'aujourd'hui (fin des périodes). */
  readonly today: LocalDate;
}

type HistoryState = 'loading' | 'error' | readonly ExerciseSession[];

const pad = (n: number): string => String(n).padStart(2, '0');
/** Jour local (fuseau de l'appareil) de la fin d'une séance. */
const localDay = (iso: IsoDateTime): LocalDate => {
  const d = new Date(iso);
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` as LocalDate;
};

const METRIC_KEY = { e1rm: 'metric_e1rm', bestSet: 'metric_bestSet', volume: 'metric_volume' } as const satisfies Record<CurveMetric, string>;
const PERIOD_KEY = { '3m': 'period_3m', '6m': 'period_6m', '1y': 'period_1y', all: 'period_all' } as const satisfies Record<CurvePeriod, string>;
const PHRASE_KEY = { '3m': 'periodPhrase_3m', '6m': 'periodPhrase_6m', '1y': 'periodPhrase_1y', all: 'periodPhrase_all' } as const satisfies Record<CurvePeriod, string>;
const RECORD_KEY = { e1rm: 'record_e1rm', bestSet: 'record_bestSet', volume: 'record_volume' } as const satisfies Record<CurveMetric, string>;
const UNAVAILABLE_KEY = { notLoad: 'unavailable_notLoad', bodyweight: 'unavailable_bodyweight', assisted: 'unavailable_assisted' } as const;

/** 1RM estimé au kilo près (comme le chiffre héros de la fiche), « 2 × … » pour une paire d'haltères ; autres valeurs : kg soulevés. */
function valueText(metric: CurveMetric, value: number, held: Held): string {
  if (metric === 'e1rm') return tCurve(held === 2 ? 'pairKg' : 'kg', { n: formatCurveNumber(Math.round(value)) });
  return tCurve('kg', { n: formatCurveNumber(value) });
}

/** Q-222 B (D-1408) : exercice lesté, « 133,3 kg au total, soit 53,3 kg de lest » ; sinon la valeur ordinaire. */
function fullText(metric: CurveMetric, value: number, held: Held, baseKg: number | null): string {
  if (metric !== 'e1rm' || baseKg === null) return valueText(metric, value, held);
  const tenth = (kg: number) => formatCurveNumber(Math.round(kg * 10) / 10);
  return tCurve('totalKg', { total: tenth(value), ballast: tenth(ballastOf(value, baseKg)) });
}

function useCurveHistory(access: DataAccess, exerciseId: string): HistoryState {
  const [state, setState] = useState<{ readonly id: string; readonly history: HistoryState }>({ id: exerciseId, history: 'loading' });
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const history = await (await access.repos.progression()).history(exerciseId, CURVE_SESSIONS_LOADED, reportRead);
        if (live) setState({ id: exerciseId, history });
      } catch {
        if (live) setState({ id: exerciseId, history: 'error' });
      }
    })();
    return () => {
      live = false;
    };
  }, [access, exerciseId]);
  return state.id === exerciseId ? state.history : 'loading';
}

const W = 400;
const H = 160;
const LEFT = 64;
const RIGHT = 12;
const TOP = 10;
const BOTTOM = 28;
const PAD = 8;

function Chart({ points, label, held, metric, endedAt }: { readonly points: readonly CurvePoint[]; readonly label: string; readonly held: Held; readonly metric: CurveMetric; readonly endedAt: ReadonlyMap<string, IsoDateTime> }) {
  const geometry = periodCurveGeometry(points.map((p) => ({ date: p.date, value: p.value })), [], W - LEFT - RIGHT, H - TOP - BOTTOM, PAD);
  if (geometry === null) return null;
  const first = points[0];
  const last = points.at(-1);
  const flat = geometry.max === geometry.min;
  const yMax = TOP + (flat ? (H - TOP - BOTTOM) / 2 : PAD);
  const yMin = TOP + (flat ? (H - TOP - BOTTOM) / 2 : H - TOP - BOTTOM - PAD);
  const dateOf = (p: CurvePoint | undefined): string => (p === undefined ? '' : formatShortDay(endedAt.get(p.workoutId) ?? p.date));
  return (
    <svg className="ct-curve__chart" viewBox={`0 0 ${String(W)} ${String(H)}`} role="img" aria-label={label}>
      <g className="ct-curve__axis" aria-hidden="true">
        <line className="ct-curve__base" x1={LEFT} y1={TOP} x2={LEFT} y2={H - BOTTOM} />
        <line className="ct-curve__base" x1={LEFT} y1={H - BOTTOM} x2={W - RIGHT} y2={H - BOTTOM} />
        <text x={LEFT - 8} y={yMax} textAnchor="end" dominantBaseline="middle">
          {valueText(metric, geometry.max, held)}
        </text>
        {flat ? null : (
          <text x={LEFT - 8} y={yMin} textAnchor="end" dominantBaseline="middle">
            {valueText(metric, geometry.min, held)}
          </text>
        )}
        <text x={LEFT} y={H - 8} textAnchor="start">
          {dateOf(first)}
        </text>
        <text x={W - RIGHT} y={H - 8} textAnchor="end">
          {dateOf(last)}
        </text>
      </g>
      <g transform={`translate(${String(LEFT)} ${String(TOP)})`} aria-hidden="true">
        <path className="ct-curve__line" d={geometry.path} />
        {geometry.dots.map((dot, i) =>
          points[i]?.record === true ? <circle key={points[i].workoutId} className="ct-curve__record" cx={dot.x} cy={dot.y} r={6} /> : <circle key={points[i]?.workoutId ?? i} className="ct-curve__dot" cx={dot.x} cy={dot.y} r={3.5} />,
        )}
      </g>
    </svg>
  );
}

function Row({ session, held, baseKg }: { readonly session: CurveSession; readonly held: Held; readonly baseKg: number | null }) {
  const none = tCurve('none');
  const first = session.excluded === 'deload' ? tCurve('deload') : session.excluded === 'noSet' ? tCurve('noSet') : session.e1rmKg === null ? tCurve('noE1rm') : fullText('e1rm', session.e1rmKg, held, baseKg);
  return (
    <tr>
      <td>{formatShortDay(session.endedAt)}</td>
      <td>{first}</td>
      {baseKg !== null ? null : (
        <>
          <td>{session.bestSet === null ? none : tCurve('setValue', { load: formatExerciseLoad(session.bestSet.loadKg, held), reps: session.bestSet.reps })}</td>
          <td>{session.volumeKg === null ? none : valueText('volume', session.volumeKg, held)}</td>
        </>
      )}
      <td>{session.records.map((r) => tCurve(RECORD_KEY[r])).join(tCurve('recordJoin'))}</td>
    </tr>
  );
}

export function ExerciseCurve({ access, exercise, held, today }: ExerciseCurveProps) {
  const titleId = useId();
  const history = useCurveHistory(access, exercise.id);
  const bodyweight = useBodyweight(access, exercise);
  const bodyweightKg = typeof bodyweight === 'number' ? bodyweight : null;
  const [metric, setMetric] = useState<CurveMetric>('e1rm');
  const [period, setPeriod] = useState<CurvePeriod>(DEFAULT_CURVE_PERIOD);
  const curve = useMemo(() => (typeof history === 'string' ? null : exerciseCurve(history, exercise, localDay, bodyweightKg)), [history, exercise, bodyweightKg]);
  const shown = useMemo(() => (curve?.kind === 'value' ? inCurvePeriod(curve.sessions, period, today) : []), [curve, period, today]);
  const points = useMemo(() => curvePoints(shown, metric), [shown, metric]);

  let body: React.ReactNode;
  if (history === 'loading' || bodyweight === 'loading') body = <p className="ct-training__muted" role="status">{tCurve('loading')}</p>;
  else if (history === 'error') body = <p className="ct-training__muted" role="alert">{tCurve('readError')}</p>;
  else if (curve === null || curve.kind === 'none') body = <p className="ct-training__muted">{tCurve(bodyweight === 'error' ? 'unavailable_bodyweightError' : UNAVAILABLE_KEY[curve?.kind === 'none' ? curve.reason : 'notLoad'])}</p>;
  else if (curve.sessions.length === 0) body = <p className="ct-training__muted">{tCurve('noSession')}</p>;
  else {
    const endedAt = new Map(shown.map((s) => [s.workoutId, s.endedAt] as const));
    const first = points[0];
    const last = points.at(-1);
    const records = points.filter((p) => p.record).length;
    const { metrics, baseKg } = curve;
    const label =
      first === undefined || last === undefined
        ? ''
        : tCurve('chartLabel', {
            metric: tCurve(METRIC_KEY[metric]),
            period: tCurve(PHRASE_KEY[period]),
            first: fullText(metric, first.value, held, baseKg),
            firstDate: formatShortDay(endedAt.get(first.workoutId) ?? first.date),
            last: fullText(metric, last.value, held, baseKg),
            lastDate: formatShortDay(endedAt.get(last.workoutId) ?? last.date),
            sessions: tPlural(tCurve, points.length, 'sessionsOne', 'sessionsMany'),
            records: records === 0 ? tCurve('recordsNone') : tPlural(tCurve, records, 'recordsOne', 'recordsMany'),
          });
    body = (
      <>
        {metrics.length < 2 ? null : <SegmentedControl label={tCurve('metricLabel')} value={metric} onChange={setMetric} options={metrics.map((value) => ({ value, label: tCurve(METRIC_KEY[value]) }))} />}
        <SegmentedControl label={tCurve('periodLabel')} value={period} onChange={setPeriod} columns={2} options={CURVE_PERIODS.map((value) => ({ value, label: tCurve(PERIOD_KEY[value]) }))} />
        {points.length >= 2 ? (
          <figure className="ct-curve__box">
            <Chart points={points} label={label} held={held} metric={metric} endedAt={endedAt} />
            <figcaption className="ct-training__muted">{tCurve('legend')}</figcaption>
          </figure>
        ) : first !== undefined ? (
          <p className="ct-training__muted">{tCurve('singleValue', { value: fullText(metric, first.value, held, baseKg), date: formatShortDay(endedAt.get(first.workoutId) ?? first.date) })}</p>
        ) : (
          <p className="ct-training__muted">{tCurve('emptyPeriod')}</p>
        )}
        <p className="ct-training__muted">{tCurve(baseKg === null ? 'hint' : 'hintTotal')}</p>
        {shown.length > 0 ? (
          <div className="ct-curve__table-box">
            <table className="ct-curve__table" aria-label={tCurve('tableLabel')}>
              <thead>
                <tr>
                  <th scope="col">{tCurve('colDate')}</th>
                  <th scope="col">{tCurve('colE1rm')}</th>
                  {baseKg !== null ? null : (
                    <>
                      <th scope="col">{tCurve('colBestSet')}</th>
                      <th scope="col">{tCurve('colVolume')}</th>
                    </>
                  )}
                  <th scope="col">{tCurve('colRecord')}</th>
                </tr>
              </thead>
              <tbody>
                {[...shown].reverse().map((s) => (
                  <Row key={s.workoutId} session={s} held={held} baseKg={baseKg} />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {history.length >= CURVE_SESSIONS_LOADED ? <p className="ct-training__muted">{tCurve('truncated', { n: CURVE_SESSIONS_LOADED })}</p> : null}
      </>
    );
  }
  return (
    <section className="ct-curve" aria-labelledby={titleId}>
      <SectionTitle level={3} id={titleId}>
        {tCurve('title')}
      </SectionTitle>
      {body}
    </section>
  );
}

export default ExerciseCurve;
