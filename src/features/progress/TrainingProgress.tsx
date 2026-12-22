import { useEffect, useState, type ReactNode } from 'react';
import { todayLocal } from '../../domain/clock';
import { DEFAULT_PROGRESS_CONFIG } from '../../domain/training/config';
import {
  adherence,
  constancy,
  monthCalendar,
  prescriptionAdherence,
  trailingWeeks,
  volumeRangeStatus,
  weeklyMuscleVolume,
  type Adherence,
  type Constancy,
  type MonthCalendar,
  type PrescriptionAdherence,
  type WeeklyVolume,
} from '../../domain/training/progressStats';
import { volumeZones, type BodyZone } from '../../domain/training/bodyMap';
import { balanceRatio, balanceWindow, movementBalance, movementCategoryOf, type MovementBalance, type MovementCategory } from '../../domain/training/movementBalance';
import type { MuscleWeight } from '../../domain/training/types';
import type { IsoDateTime, LocalDate } from '../../domain/types';
import type { FirstWeekday } from '../../domain/week';
import { tBodyMap } from '../../i18n/bodyMapText';
import { isSingular, tPlural } from '../../i18n/plural';
import { formatDayMonth, formatTenth, tTrainingProgress } from '../../i18n/trainingProgressText';
import { Button } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { CONSTANCY_TABLES, localDayOf, readConstancy, type ConstancyData } from './constancyData';
import { StreakLines } from './TodayStreak';
import './TrainingProgress.css';
import { formatLocaleNumber, INTL_LOCALE, NONE, SEP } from '../../i18n/units';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { InfoTip } from '../../ui/InfoTip';
import { BodyMapFigure } from '../bodymap/BodyMapFigure';
import './progressBlocks.css';

/**
 * Progrès › Entraînement (PROGRES, § 17.1) : volume par muscle et par semaine. Lecture seule des séances closes (repository), calcul dans le
 * domaine (`progressStats`). Valeurs écrites ; barres en SVG décoratif doublées d'une étiquette textuelle (Recharts non importé, C-167 :
 * aucune dépendance de plus pour huit barres). Bloc chargé à la demande avec son catalogue de textes (jamais dans le départ).
 */

const READ_TABLES = [...new Set(['workout', 'workout_set', 'exercise', ...CONSTANCY_TABLES])];

interface Loaded {
  readonly volume: WeeklyVolume;
  /** CARTE-0340 (D-1241, D-1242) : poussée / tirage et haut / bas sur les 4 dernières semaines complètes. */
  readonly balance: MovementBalance;
  readonly muscleName: (id: string) => string;
  readonly constancy: ConstancyData;
  readonly streak: Constancy;
  readonly adherence: Adherence | null;
  /** BL-115 (D-449) : prescriptions respectées, `null` sans série proposée. */
  readonly prescription: PrescriptionAdherence | null;
  readonly calendar: MonthCalendar;
  readonly firstWeekday: FirstWeekday;
}
type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | ({ readonly status: 'ready' } & Loaded);

/** Instant (ISO) du début local du jour `day`. */
const localMidnightIso = (day: LocalDate): IsoDateTime => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toISOString() as IsoDateTime;
};

async function load(access: ReturnType<typeof useAppContainer>['data'], today: LocalDate, first: FirstWeekday): Promise<Loaded> {
  const weeks = trailingWeeks(today, DEFAULT_PROGRESS_CONFIG.volumeWeeks, first);
  // Catalogue embarqué lu directement (comme le Strength Score) : passer par l'état de l'Entraînement partageait des blocs avec la carte Séance
  // et allongeait la liste de préchargement du départ (mesure du bundle). Personnalisés supprimés compris : un exercice supprimé reste compté (P-09).
  const [exercisesModule, musclesModule, customsRepo, workoutsRepo, constancyData] = await Promise.all([
    import('../../../content/exercises/exercises.json'),
    import('../../../content/exercises/muscles.json'),
    access.repos.exercises(),
    access.repos.workouts(),
    readConstancy(access),
  ]);
  const [customs, workouts] = await Promise.all([customsRepo.list({ includeDeleted: true }), workoutsRepo.closedSince(localMidnightIso(weeks[0] ?? today))]);
  const catalog = exercisesModule.default.exercises as readonly { readonly id: string; readonly muscles: readonly MuscleWeight[]; readonly pattern: string; readonly group?: string }[];
  const muscles = new Map<string, readonly MuscleWeight[]>();
  const categories = new Map<string, MovementCategory>();
  for (const x of [...catalog, ...customs]) {
    muscles.set(x.id, x.muscles.map((m) => ({ id: m.id, weight: m.weight })));
    categories.set(x.id, movementCategoryOf({ pattern: x.pattern, group: 'group' in x ? x.group : null }));
  }
  const names = new Map((musclesModule.default as { readonly muscles: readonly { readonly id: string; readonly nameFr: string }[] }).muscles.map((m) => [m.id, m.nameFr]));
  const closed = workouts.map((w) => ({ day: localDayOf(Date.parse(w.startedAt)), sets: w.sets }));
  // Revue : la fenêtre lue (volumeWeeks, 8) couvre les 4 semaines complètes de l'adhérence ; garde dans progressStats.prescription.test.ts.
  const prescription = prescriptionAdherence({ workouts: closed, today, firstWeekday: first });
  const volume = weeklyMuscleVolume({
    workouts: closed,
    musclesOf: (id) => muscles.get(id) ?? null,
    today,
    firstWeekday: first,
  });
  const balance = movementBalance({ workouts: closed, categoryOf: (id) => categories.get(id) ?? null, ...balanceWindow(today, first) });
  return {
    volume,
    balance,
    prescription,
    muscleName: (id) => names.get(id) ?? id,
    constancy: constancyData,
    streak: constancy({ ...constancyData, today, firstWeekday: first }),
    adherence: adherence({ ...constancyData, today, firstWeekday: first }),
    calendar: monthCalendar({ today, days: constancyData.days, pauses: constancyData.pauses, firstWeekday: first }),
    firstWeekday: first,
  };
}

function VolumeBars({ perWeek, label }: { readonly perWeek: readonly number[]; readonly label: string }) {
  const max = Math.max(...perWeek, 1);
  const width = 8 * perWeek.length;
  return (
    <svg className="ct-tprogress__bars" viewBox={`0 0 ${String(width)} 20`} preserveAspectRatio="none" role="img" aria-label={label}>
      {perWeek.map((n, i) => {
        const h = n === 0 ? 0.5 : Math.max(1.5, (n / max) * 20);
        return <rect key={i} className={i === perWeek.length - 1 ? 'ct-tprogress__bar ct-tprogress__bar--current' : 'ct-tprogress__bar'} x={i * 8 + 1} y={20 - h} width={6} height={h} />;
      })}
    </svg>
  );
}

/*
 * Dates écrites ici avec Intl plutôt qu'avec i18n/format.ts : ses fonctions inutilisées au départ (calendrier) y entreraient (mesure du bundle).
 */
const DAY_LONG = new Intl.DateTimeFormat(INTL_LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat(INTL_LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const WEEKDAY_NARROW = new Intl.DateTimeFormat(INTL_LOCALE, { weekday: 'narrow', timeZone: 'UTC' });
const FIRST_ISO: Readonly<Record<FirstWeekday, number>> = { monday: 1, saturday: 6, sunday: 7 };
const utcOf = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
/** Initiales des jours dans l'ordre de la semaine réglée (1er janvier 2024 : lundi). */
const weekdayInitials = (first: FirstWeekday): string[] => Array.from({ length: 7 }, (_, i) => WEEKDAY_NARROW.format(new Date(Date.UTC(2024, 0, ((FIRST_ISO[first] - 1 + i) % 7) + 1))));
const dayAria = (day: string): string => DAY_LONG.format(utcOf(day)).replace(/^1 /, '1er ');
const monthTitle = (month: string): string => {
  const text = MONTH.format(utcOf(`${month}-01`));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function dayLabel(cell: NonNullable<MonthCalendar['cells'][number]>): string {
  const date = dayAria(cell.date);
  const base =
    cell.sessions > 0
      ? tPlural(tTrainingProgress, cell.sessions, 'calendarDayOne', 'calendarDay', { date })
      : cell.paused
        ? tTrainingProgress('calendarDayPaused', { date })
        : tTrainingProgress('calendarDayNone', { date });
  return cell.today ? `${base} ${tTrainingProgress('calendarToday')}` : base;
}

/** PROG-0322 (D-1013) : série et semaine en cours ; règle derrière ⓘ, calendrier du mois derrière « › ». */
function ConstancyCard({ constancy: data, streak, calendar, firstWeekday }: Loaded) {
  const month = monthTitle(calendar.month);
  const title = tTrainingProgress('constancyTitle');
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-constancy">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-constancy" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        <InfoTip subject={title} text={data.target === null ? tTrainingProgress('streakRuleDefault') : tTrainingProgress('streakRuleProgram', { target: data.target.perWeek })} />
      </div>
      <StreakLines result={streak} sessions={data.days.length} />
      <DisclosureRow title={tTrainingProgress('calendarTitle', { month })}>
        <div className="ct-tprogress__calendar" aria-hidden="true">
          {weekdayInitials(firstWeekday).map((w, i) => (
            <span key={i} className="ct-tprogress__weekday">
              {w}
            </span>
          ))}
        </div>
        <ul className="ct-tprogress__calendar" aria-label={tTrainingProgress('calendarTitle', { month })}>
          {calendar.cells.map((cell, i) =>
            cell === null ? (
              <li key={`blank-${String(i)}`} aria-hidden="true" />
            ) : (
              <li
                key={cell.date}
                aria-label={dayLabel(cell)}
                className={['ct-tprogress__day', cell.sessions > 0 ? 'ct-tprogress__day--done' : '', cell.paused ? 'ct-tprogress__day--paused' : '', cell.today ? 'ct-tprogress__day--today' : ''].filter(Boolean).join(' ')}
              >
                <span aria-hidden="true">{String(Number(cell.date.slice(8)))}</span>
              </li>
            ),
          )}
        </ul>
      </DisclosureRow>
    </section>
  );
}

function Case({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <li className="ct-pblock__case ct-tprogress__case">
      <span className="ct-pblock__case-label">{label}</span>
      <span className="ct-pblock__case-value">{value}</span>
    </li>
  );
}

/**
 * PROG-0322 (D-1013, D-1030) : Adhérence et Prescriptions respectées en 4 cases (Adhérence, Séries faites, Ajoutées / retirées, Charges tenues) ;
 * règles derrière ⓘ, phrases détaillées derrière « › » ; rien à mesurer : une ligne (la raison), le reste derrière ⓘ.
 */
function AdherenceCard({ adherence: a, constancy: data, prescription: p }: Pick<Loaded, 'adherence' | 'constancy' | 'prescription'>) {
  const title = tTrainingProgress('adherenceTitle');
  const prescriptionTitle = tTrainingProgress('prescriptionTitle');
  const reason = tTrainingProgress(data.target === null ? 'adherenceNone' : 'adherenceWait');
  const setsLine = p === null ? null : tPlural(tTrainingProgress, p.setsProposed, 'prescriptionSetsOne', 'prescriptionSets', { percent: p.setsPercent, done: p.setsDone, proposed: p.setsProposed });
  const loadsLine = p === null ? null : p.loadsPercent === null ? tTrainingProgress('prescriptionNoLoads') : tPlural(tTrainingProgress, p.loadsProposed, 'prescriptionLoadsOne', 'prescriptionLoads', { percent: p.loadsPercent, held: p.loadsHeld, proposed: p.loadsProposed });
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-adherence">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-adherence" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        <span>
          <InfoTip subject={title} text={a === null ? reason : tTrainingProgress('adherenceRule')} />
          <InfoTip subject={prescriptionTitle} text={p === null ? tTrainingProgress('prescriptionNone') : tTrainingProgress('prescriptionRule')} />
        </span>
      </div>
      {a === null && p === null ? (
        <p className="ct-today__text">{reason}</p>
      ) : (
        <>
          <ul className="ct-pblock__cases" aria-label={`${title}${SEP}${prescriptionTitle}`}>
            <Case label={title} value={a === null ? NONE : tTrainingProgress('casePercent', { percent: a.percent })} />
            <Case label={tTrainingProgress('caseSets')} value={p === null ? NONE : tTrainingProgress('casePercent', { percent: p.setsPercent })} />
            <Case label={tTrainingProgress('caseAddedRemoved')} value={p === null ? NONE : tTrainingProgress('caseAddedRemovedValue', { added: p.setsAdded, removed: p.setsRemoved })} />
            <Case label={tTrainingProgress('caseLoads')} value={p === null || p.loadsPercent === null ? NONE : tTrainingProgress('casePercent', { percent: p.loadsPercent })} />
          </ul>
          <DisclosureRow title={tTrainingProgress('adherenceDetailsTitle')}>
            <p className="ct-today__text">{a === null ? reason : tTrainingProgress('adherenceValue', { percent: a.percent })}</p>
            {a === null ? null : <p className="ct-today__text">{tTrainingProgress('adherenceDetail', { done: a.done, planned: a.planned, weeks: a.weeks })}</p>}
            {p === null ? (
              <p className="ct-today__text">{tTrainingProgress('prescriptionNone')}</p>
            ) : (
              <>
                <p className="ct-today__text">{setsLine}</p>
                <p className="ct-today__text">{tTrainingProgress('prescriptionAddedRemoved', { added: p.setsAdded, removed: p.setsRemoved })}</p>
                <p className="ct-today__text">{loadsLine}</p>
              </>
            )}
          </DisclosureRow>
        </>
      )}
    </section>
  );
}

const RANGE_KEY = { below: 'volumeRangeBelow', within: 'volumeRangeWithin', above: 'volumeRangeAbove' } as const;

/** BL-114 (D-448, D-455) : position de la dernière semaine complète dans la plage cible, dite en toutes lettres (jamais par la couleur seule). */
function RangeLine({ muscle }: { readonly muscle: WeeklyVolume['muscles'][number] }) {
  const range = volumeRangeStatus(muscle);
  if (range === null) return null;
  return <span className={`ct-tprogress__range ct-tprogress__range--${range.status}`}>{tTrainingProgress(RANGE_KEY[range.status], { n: formatTenth(range.sets) })}</span>;
}

/** Muscles montrés en tête du bloc (D-1013) ; les autres, les barres et la moyenne sur 8 semaines derrière « › ». */
const VOLUME_TOP = 5;

function Volume({ volume, muscleName }: Pick<Loaded, 'volume' | 'muscleName'>) {
  const weeks = volume.weekStarts.length;
  const title = tTrainingProgress('volumeTitle');
  const explanation = [tTrainingProgress('volumeSubtitle', { weeks }), tTrainingProgress('volumeRangeRule', { min: DEFAULT_PROGRESS_CONFIG.volumeRange.min, max: DEFAULT_PROGRESS_CONFIG.volumeRange.max })].join(SEP);
  // Muscles les plus travaillés d'abord (dernière semaine, puis total) : les 5 premiers en tête.
  const ranked = [...volume.muscles].sort((x, y) => (y.perWeek.at(-1) ?? 0) - (x.perWeek.at(-1) ?? 0) || y.total - x.total);
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-volume">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-volume" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        <InfoTip subject={title} text={explanation} />
      </div>
      {volume.muscles.length === 0 ? (
        <p className="ct-today__text">{tTrainingProgress('volumeEmpty')}</p>
      ) : (
        <>
          <VolumeMap volume={volume} />
          <ul className="ct-tprogress__list ct-tprogress__top">
            {ranked.slice(0, VOLUME_TOP).map((m) => (
              <li key={m.muscleId} className="ct-tprogress__row" aria-label={muscleName(m.muscleId)}>
                <span className="ct-tprogress__name">{muscleName(m.muscleId)}</span>
                <span className="ct-tprogress__value">{tTrainingProgress('volumeLineShort', { n: formatTenth(m.perWeek.at(-1) ?? 0) })}</span>
                <RangeLine muscle={m} />
              </li>
            ))}
          </ul>
          <DisclosureRow title={tTrainingProgress('volumeMoreTitle')}>
            <ul className="ct-tprogress__list">
              {ranked.map((m) => {
                const name = muscleName(m.muscleId);
                const id = `ct-tprogress-muscle-${m.muscleId}`;
                const values = m.perWeek.map((n, i) => tTrainingProgress('volumeWeek', { date: formatDayMonth(volume.weekStarts[i] ?? ''), n: formatTenth(n) })).join(' ; ');
                return (
                  <li key={m.muscleId} className="ct-tprogress__row" aria-labelledby={id}>
                    <span id={id} className="ct-tprogress__name">
                      {name}
                    </span>
                    <VolumeBars perWeek={m.perWeek} label={tTrainingProgress('volumeChart', { muscle: name, values })} />
                    <span className="ct-tprogress__value">{tTrainingProgress('volumeLine', { n: formatTenth(m.perWeek.at(-1) ?? 0), mean: formatTenth(m.total / weeks), weeks })}</span>
                    <RangeLine muscle={m} />
                  </li>
                );
              })}
            </ul>
            {volume.unknownSets > 0 ? <p className="ct-today__muted">{tPlural(tTrainingProgress, volume.unknownSets, 'volumeUnknownOne', 'volumeUnknown')}</p> : null}
          </DisclosureRow>
        </>
      )}
    </section>
  );
}

const sets = (n: number): string => tTrainingProgress(isSingular(n) ? 'balanceSetsOne' : 'balanceSets', { n: formatLocaleNumber(n) });

/**
 * CARTE-0340 (D-1238, D-1240) : carte du volume en tête du bloc, une ligne par zone (muscle le plus travaillé de la dernière semaine
 * complète face à la plage) : le palier est dit en mots, jamais par la couleur seule (§ 18.6).
 */
function VolumeMap({ volume }: Pick<Loaded, 'volume'>) {
  const zones = volumeZones(volume.muscles);
  const tiers: Partial<Record<BodyZone, string>> = Object.fromEntries(zones.map((z) => [z.zone, z.tier ?? 'none']));
  const { min, max } = DEFAULT_PROGRESS_CONFIG.volumeRange;
  return (
    <>
      <BodyMapFigure tiers={tiers} />
      <ul className="ct-bodymap__list" aria-label={tBodyMap('volumeListLabel')}>
        {zones.map((z) => {
          const zone = tBodyMap(`zone_${z.zone}`);
          if (z.tier === null || z.sets === null) return <li key={z.zone}>{tBodyMap('volumeZoneNone', { zone })}</li>;
          const params = { zone, n: formatTenth(z.sets), tier: tBodyMap(`volume_${z.tier}`), min, max };
          return <li key={z.zone}>{tBodyMap(isSingular(z.sets) ? 'volumeZoneLineOne' : 'volumeZoneLine', params)}</li>;
        })}
      </ul>
    </>
  );
}

/** CARTE-0340 (D-1052, D-1241, D-1242) : « Équilibre des mouvements », chiffres et parts sans jugement, juste après « Volume par muscle ». */
function BalanceCard({ balance }: Pick<Loaded, 'balance'>) {
  const line = (a: number, b: number, key: 'balancePushPull' | 'balanceUpperLower', pair: 'balancePairPushPull' | 'balancePairUpperLower'): string => {
    const ratio = balanceRatio(a, b);
    if (ratio === null) return tTrainingProgress('balanceTooFew', { pair: tTrainingProgress(pair) });
    return tTrainingProgress(key, { a: sets(ratio.a), b: sets(ratio.b), pa: formatLocaleNumber(ratio.shares[0]), pb: formatLocaleNumber(ratio.shares[1]) });
  };
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-balance">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-balance" className="ct-today__eyebrow ct-section-title">
          {tTrainingProgress('balanceTitle')}
        </h2>
      </div>
      <p className="ct-today__text">{line(balance.push, balance.pull, 'balancePushPull', 'balancePairPushPull')}</p>
      <p className="ct-today__text">{line(balance.upper, balance.lower, 'balanceUpperLower', 'balancePairUpperLower')}</p>
    </section>
  );
}

/** PROGRES-b : la carte d'Aujourd'hui est servie par ce bloc (un seul bloc à la demande : en ajouter un scindait des blocs du départ). */
export { TodayStreak } from './TodayStreak';

/**
 * `firstWeekday` : réglage « Début de semaine », lu par l'hôte (SectionNotice) : le lire ici scinderait un bloc du départ (mesure du bundle).
 * `afterConstancy` (SUCCES-0340) : bloc placé sous la constance par l'hôte (« Succès », bloc à part : ce module sert aussi la carte d'Aujourd'hui).
 */
export function TrainingProgress({ firstWeekday = 'monday', afterConstancy = null }: { readonly firstWeekday?: FirstWeekday; readonly afterConstancy?: ReactNode }) {
  const container = useAppContainer();
  const synced = useSyncedData(READ_TABLES);
  const today = todayLocal(container.clock);
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    load(container.data, today, firstWeekday).then(
      (data) => {
        if (live) setState({ status: 'ready', ...data });
      },
      () => {
        if (live) setState({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, today, synced, attempt, firstWeekday]);

  if (state.status === 'loading') {
    return (
      <p className="ct-today__muted" role="status">
        {tTrainingProgress('loading')}
      </p>
    );
  }
  if (state.status === 'failed') {
    return (
      <section className="ct-today__card ct-tprogress ct-flat" role="alert">
        <p className="ct-today__text">{tTrainingProgress('loadFailed')}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setState({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          {tTrainingProgress('retry')}
        </Button>
      </section>
    );
  }
  return (
    <>
      <ConstancyCard {...state} />
      {afterConstancy}
      <AdherenceCard adherence={state.adherence} constancy={state.constancy} prescription={state.prescription} />
      <Volume volume={state.volume} muscleName={state.muscleName} />
      <BalanceCard balance={state.balance} />
    </>
  );
}
