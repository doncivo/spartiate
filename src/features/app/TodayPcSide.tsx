import { tPlural } from '../../i18n/plural';
import { useEffect, useState, type ReactNode } from 'react';
import { todayLocal } from '../../domain/clock';
import type { PersonalRecord } from '../../domain/training/closure';
import type { LocalDate, Weekday } from '../../domain/types';
import { formatStamp } from '../../i18n/format';
import { getFirstWeekday } from '../../i18n/formatPrefs';
import { daysFromWeekStart, type FirstWeekday } from '../../domain/week';
import { logFailure } from '../../platform/desktop/log';
import { tToday } from '../../i18n/todayText';
import { tTodayPc } from '../../i18n/todayPcText';
import { formatExerciseLoad } from '../../i18n/trainingText';
import { MissingValue } from '../../ui/MissingValue';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { useSyncedData } from '../sync/remoteChanges';
import { heldLookup } from '../training/loadDisplay';
import { readTrainingData } from '../training/trainingState';
import { useAppContainer } from './AppContainerContext';
import './TodayScreen.css';
import { INTL_LOCALE, SEP } from '../../i18n/units';

/**
 * Colonne de droite d'Aujourd'hui sur PC (ERGO-02, PC-Aujourdhui-apres.dc.html) : macros du jour sous la carte Nutrition, la carte Poids de
 * l'écran (`weight`), la dépense, la semaine (jours de séance) et les derniers records. Lectures déjà employées ailleurs (instantané de
 * Nutrition, séances closes, records de la clôture) ; aucune règle neuve. Module à part, chargé à la demande par son hôte
 * (`lazyScreens.TodayPcSide`) : l'écran du départ ne l'importe jamais. Donnée manquante : « — » et sa raison, jamais un zéro.
 */
const DAY_MS = 86_400_000;

/** Date locale de l'appareil d'un instant (comme `localDayOf` du cycle, recopiée : importer le cycle créerait un bloc partagé de plus). */
function localDayOf(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const WEEK = 7;
const RECENT = 10;
const RECORD_WORKOUTS = 3;
const RECORDS_SHOWN = 3;

interface RecordRow {
  readonly exerciseId: string;
  readonly name: string;
  readonly text: string;
}
interface Ready {
  readonly status: 'ready';
  /** Jours locaux des dernières séances closes (la semaine affichée en retient 7). */
  readonly doneDays: ReadonlySet<string>;
  /** 'failed' : lecture impossible, dite comme une erreur (jamais « pas encore de record »). */
  readonly records: readonly RecordRow[] | 'failed';
}
type Load = { readonly status: 'loading' | 'failed' } | Ready;

/** Les sept jours de la semaine de `today` (premier jour : réglage « Début de semaine »), avec leur nom (« mardi ») et son abrégé (« mar »). */
function weekOf(today: LocalDate, first: FirstWeekday): readonly { readonly day: string; readonly name: string; readonly short: string }[] {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const base = Date.UTC(y, m - 1, d);
  const startMs = base - daysFromWeekStart((new Date(base).getUTCDay() || 7) as Weekday, first) * DAY_MS;
  const names = new Intl.DateTimeFormat(INTL_LOCALE, { weekday: 'long', timeZone: 'UTC' });
  return Array.from({ length: WEEK }, (_, i) => {
    const at = new Date(startMs + i * DAY_MS);
    const name = names.format(at);
    return { day: at.toISOString().slice(0, 10), name, short: name.slice(0, 3) };
  });
}

/**
 * Records de charge des `RECORD_WORKOUTS` dernières séances closes : exactement ceux du résumé de séance (`summary`, même règle que la
 * clôture, comparée à tout l'historique de l'exercice). Le catalogue n'est lu que s'il y a un record à nommer.
 */
async function readRecords(container: ReturnType<typeof useAppContainer>, closedIds: readonly string[]): Promise<readonly RecordRow[]> {
  const workouts = await container.data.repos.workouts();
  const found: PersonalRecord[] = [];
  for (const id of closedIds.slice(0, RECORD_WORKOUTS)) {
    for (const record of (await workouts.summary(id)).records) {
      if (record.kind === 'load' && !found.some((f) => f.exerciseId === record.exerciseId)) found.push(record);
    }
  }
  if (found.length === 0) return [];
  const heldOf = heldLookup(await readTrainingData(container.data));
  return found.slice(0, RECORDS_SHOWN).map((record) => ({ exerciseId: record.exerciseId, name: record.exerciseName, text: formatExerciseLoad(record.value, heldOf(record.exerciseId)) }));
}

export interface TodayPcSideProps {
  /** Carte « État » : ligne de synchro déjà formulée, dernière sauvegarde (undefined : indisponible ici ; null : jamais). */
  readonly state: { readonly sync: string; readonly backupMs: number | null | undefined; readonly nowMs: number };
}

/** ERGO-02 (D-262) : carte « État » (synchro, signature, Apple Santé, sauvegarde, dernier export) ; une donnée absente dit sa raison. */
function StateCard({ sync, backupMs, nowMs }: TodayPcSideProps['state']) {
  const backup = backupMs === undefined ? <MissingValue reason={tTodayPc('backupUnknown')} /> : backupMs === null ? tToday('never') : formatStamp(new Date(backupMs).toISOString(), nowMs);
  const rows: readonly (readonly [string, ReactNode])[] = [
    [tToday('sync'), sync],
    [tToday('signature'), <MissingValue key="signature" reason={tTodayPc('signatureMissing')} />],
    [tToday('healthKit'), <MissingValue key="healthKit" reason={tTodayPc('healthKitMissing')} />],
    [tToday('backup'), backup],
    [tToday('lastExport'), <MissingValue key="lastExport" reason={tTodayPc('lastExportMissing')} />],
  ];
  return (
    <section className="ct-today__card ct-today__kv ct-today__state" aria-labelledby="ct-today-state">
      <h2 id="ct-today-state" className="ct-today__eyebrow ct-section-title">
        {tToday('stateEyebrow')}
      </h2>
      <dl className="ct-today__rows">
        {rows.map(([label, value]) => (
          <div key={label} className="ct-today__row ct-today__row--kv">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * TODAY-0321 (D-1031, décision d'Ali du 08/12 : provisoire jusqu'à la refonte de Progrès et Plus) : « Cette semaine », « Derniers records » et la
 * carte « État » restent sur PC, derrière la ligne › « Semaine, records et état », tant que PROG-0322 (Progrès › Séances et Force) et PLUS-0324
 * (Plus › État de l'app) ne les accueillent pas. Les macros et la dépense sont passées dans « Macros et dépense » de la carte Nutrition.
 */
function PcSideBody({ state }: TodayPcSideProps) {
  const container = useAppContainer();
  const { data, clock } = container;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const synced = useSyncedData(['workout', 'workout_set']);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const workouts = await data.repos.workouts();
        const closed = await workouts.listClosed(RECENT);
        // Jours de toutes les séances récentes : la semaine affichée (réglage « Début de semaine ») filtre au rendu, sans relecture au changement du réglage.
        const doneDays = new Set(closed.flatMap((w) => (w.endedAt === null ? [] : [localDayOf(Date.parse(w.endedAt))])));
        let records: readonly RecordRow[] | 'failed';
        try {
          records = await readRecords(container, closed.map((w) => w.id));
        } catch (error) {
          logFailure('today-records', error);
          records = 'failed';
        }
        if (live) setLoad({ status: 'ready', doneDays, records });
      } catch (error) {
        logFailure('today-side', error);
        if (live) setLoad({ status: 'failed' });
      }
    })();
    return () => {
      live = false;
    };
  }, [data, clock, container, synced]);

  const stateCard = <StateCard key="state" {...state} />;
  if (load.status !== 'ready')
    return (
      <>
        {load.status === 'failed' ? (
          <p key="failed" className="ct-today__text" role="alert">
            {tTodayPc('sideFailed')}
          </p>
        ) : null}
        {stateCard}
      </>
    );
  const { doneDays, records } = load;
  const today = todayLocal(clock);
  const week = weekOf(today, getFirstWeekday());
  const count = week.filter((d) => doneDays.has(d.day)).length;

  return (
    <>
      <section className="ct-today__card ct-today__card--flat" aria-label={tTodayPc('weekEyebrow')}>
        <h3 className="ct-today__eyebrow ct-section-title">
          {tTodayPc('weekEyebrow')}
          {count === 0 ? '' : `${SEP}${tPlural(tTodayPc, count, 'weekCountOne', 'weekCount')}`}
        </h3>
        <ul className="ct-today__week">
          {week.map((d) => {
            const done = doneDays.has(d.day);
            return (
              <li key={d.day} className={['ct-today__week-day', done ? 'ct-today__week-day--done' : '', d.day === today ? 'ct-today__week-day--today' : ''].filter(Boolean).join(' ')} aria-label={`${d.name} : ${tTodayPc(done ? 'weekDone' : 'weekNone')}`}>
                <span className="ct-today__week-mark" aria-hidden="true" />
                <span className="ct-today__muted" aria-hidden="true">
                  {d.short}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="ct-today__card ct-today__card--flat" aria-labelledby="ct-today-records">
        <h3 id="ct-today-records" className="ct-today__eyebrow ct-section-title">
          {tTodayPc('recordsEyebrow')}
        </h3>
        {records === 'failed' || records.length === 0 ? (
          <p className="ct-today__text">
            <MissingValue reason={tTodayPc(records === 'failed' ? 'recordsFailed' : 'recordsMissing')} />
          </p>
        ) : (
          <ul className="ct-today__records">
            {records.map((r) => (
              <li key={r.exerciseId} className="ct-today__record">
                <span>{r.name}</span>
                <b className="ct-today__record-value">{r.text}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
      {stateCard}
    </>
  );
}

/** Ligne › « Semaine, records et état » (PC) ; le contenu ne se lit qu'à l'ouverture. */
export function TodayPcSide(props: TodayPcSideProps) {
  return (
    <DisclosureRow title={tTodayPc('detailsTitle')}>
      <PcSideBody {...props} />
    </DisclosureRow>
  );
}
