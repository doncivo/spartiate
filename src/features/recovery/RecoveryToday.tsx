import { isSingular } from '../../i18n/plural';
import { useEffect, useState, type ReactElement } from 'react';
import { todayLocal } from '../../domain/clock';
import { RECOVERY_CONFIG, recoveryZoneTier, unusualValues, type RecoveryExplanationKey, type RecoveryZoneTier, type UnusualValues } from '../../domain/recovery';
import { parseImportTrouble, type ImportTrouble, type ImportTroubleType } from '../../domain/recovery/importTrouble';
import type { AbstainReason } from '../../domain/recovery';
import type { LocalDate } from '../../domain/types';
import type { RecoveryDayRecord } from '../../db/repositories';
import { formatDetailDate } from '../../i18n/format';
import { importTroubleLines, troubleSaysOutdated } from '../../i18n/importTroubleText';
import { detectTimeZone } from '../../platform/timeZone';
import { tRecovery, type RecoveryPlainKey } from '../../i18n/recoveryText';
import { Button } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { allEmpty, EmptyLine } from '../../ui/EmptyLine';
import { InfoTip } from '../../ui/InfoTip';
import { useAppContainer } from '../app/AppContainerContext';
import { lazyScreen } from '../app/lazyScreens';
import type { AppContainer } from '../app/container';
import { useNavigationStore } from '../app/navigation';
import { useSyncedData } from '../sync/remoteChanges';
import { UnusualValuesCard } from './UnusualValuesCard';
import { contributorTone, exertionDial, formatDuration, formatScore, recoveryDial, ringFraction, sleepDial, stalenessOf } from './display';
import './RecoveryToday.css';
import { NONE } from '../../i18n/units';

/**
 * Récupération d'Aujourd'hui (TODAY-0321, D-1012, D-1013, D-1030), lecture seule des résumés `recovery_day` (iPhone : calculés ici ; PC :
 * reçus par la synchro, jamais recalculés). Le score sur 100 et sa phrase courte ; trois cases HRV, FC au repos et Sommeil (masquées quand tout
 * est vide) ; les explications derrière ⓘ « Récupération » et ⓘ « Sommeil » ; Exertion et zone cible derrière › ; l'alerte « valeurs
 * inhabituelles » en tête, ses textes explicatifs derrière ⓘ. Les pas et le journal de facteurs ont rejoint le check-in du matin (RecoverySteps,
 * FactorJournalSection). Bloc chargé à la demande avec son catalogue de textes.
 */
type Ready = {
  readonly status: 'ready';
  readonly record: RecoveryDayRecord | null;
  readonly phone: boolean;
  readonly importedAt: string | null;
  readonly hasImport: boolean;
  /** SF-4 : échec gardé du dernier import de cet iPhone (null : aucun, ou PC). */
  readonly trouble: ImportTrouble | null;
  /** I6-01 : deux nuits inhabituelles de suite (alerte « repos conseillé »), sinon `null`. */
  readonly unusual: UnusualValues | null;
};
type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | Ready;

/** CARTE-0340 (D-1243) : carte du corps chargée à l'ouverture de « Par muscle », avec son catalogue (jamais au premier affichage). */
const TodayMuscleMap = lazyScreen<{ readonly day: LocalDate }>(() => import('../bodymap/TodayMuscleMap').then((m) => ({ default: m.TodayMuscleMap })), undefined, { onDemand: true });

const DAY_MS = 86_400_000;
/** Jours relus pour l'alerte « valeurs inhabituelles » : le jour le plus récent, sa veille et une marge. */
const UNUSUAL_LOOKBACK_DAYS = 3;
const shift = (day: string, delta: number): LocalDate => new Date(Date.parse(`${day}T00:00:00.000Z`) + delta * DAY_MS).toISOString().slice(0, 10) as LocalDate;

async function read(container: AppContainer, today: LocalDate): Promise<Ready> {
  const { repos } = container.data;
  const phone = container.platform.os === 'ios';
  // Dernier résumé sans borne basse : un résumé ancien reste affiché, avec son avis périmé.
  const recovery = await repos.recovery();
  const record = await recovery.latestDay();
  const unusual = unusualValues((await recovery.listDays(shift(today, -UNUSUAL_LOOKBACK_DAYS), today)).map((r) => r.summary), { today });
  if (!phone) return { status: 'ready', record, phone, importedAt: null, hasImport: false, trouble: null, unusual };
  const states = await (await repos.recoverySamples()).listImportStates();
  const importedAt = states.reduce<string | null>((best, s) => (best === null || s.importedAt > best ? s.importedAt : best), null);
  const trouble = parseImportTrouble(await repos.settings.get('recovery.importTrouble'));
  return { status: 'ready', record, phone, importedAt, hasImport: states.length > 0, trouble, unusual };
}

function Dial({ fraction, children, label }: { readonly fraction: number | null; readonly children: ReactElement | string; readonly label: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="ct-recovery__dial">
      <svg viewBox="0 0 100 100" role="img" aria-label={label} className="ct-recovery__ring">
        <circle className="ct-recovery__track" cx="50" cy="50" r={r} />
        {fraction !== null && fraction > 0 ? <circle className="ct-recovery__arc" cx="50" cy="50" r={r} strokeDasharray={`${String(fraction * c)} ${String(c)}`} transform="rotate(-90 50 50)" /> : null}
      </svg>
      <span className="ct-recovery__center" aria-hidden="true">
        {children}
      </span>
    </div>
  );
}

const TONE_MARK = { up: '▲', flat: '▬', down: '▼' } as const;
const TONE_TEXT = { up: 'toneUp', flat: 'toneFlat', down: 'toneDown' } as const;
/** C-070 : la portée affichée suit la configuration (D-220 : le cardio saisi compte), jamais un texte figé. */
const EXERTION_SCOPE_KEY: RecoveryPlainKey = RECOVERY_CONFIG.exertion.cardioCounted ? 'exertionScope' : 'exertionScopeStrengthOnly';
const ZONE_TEXT: Readonly<Record<RecoveryZoneTier, RecoveryPlainKey>> = { high: 'zoneHigh', mid: 'zoneMid', low: 'zoneLow' };
const PHRASE: Readonly<Record<RecoveryZoneTier, RecoveryPlainKey>> = { high: 'phrase_high', mid: 'phrase_mid', low: 'phrase_low' };

/** SF-4 : mesure absente parce que son fichier n'a pas été lu (et non parce qu'elle n'a pas été prise). */
const UNREAD: Readonly<Partial<Record<AbstainReason, { readonly type: ImportTroubleType; readonly key: RecoveryPlainKey }>>> = {
  measure_missing_hrv: { type: 'hrv', key: 'unread_measure_missing_hrv' },
  measure_missing_rhr: { type: 'fc-repos', key: 'unread_measure_missing_rhr' },
  measure_missing_sleep: { type: 'sommeil', key: 'unread_measure_missing_sleep' },
};

/** SF-4 : échec gardé du dernier import, une phrase par cause ; rien tant qu'aucun import n'a jamais réussi (la carte dit alors « jamais importé »). */
const troubleLinesOf = (load: Ready): readonly string[] => (!load.hasImport && load.record === null ? [] : importTroubleLines(load.trouble, detectTimeZone() ?? 'Europe/Paris'));

/** D-1427 (Q-240 B) : l'échec d'import et l'ancienneté des valeurs dans un seul encadré. */
function Notice({ troubles, stale }: { readonly troubles: readonly string[]; readonly stale: string | null }) {
  if (troubles.length === 0 && stale === null) return null;
  return (
    <div className="ct-recovery__notice">
      {troubles.map((line) => (
        <p key={line} role="alert">
          {line}
        </p>
      ))}
      {stale === null ? null : <p>{stale}</p>}
    </div>
  );
}

function Header({ info }: { readonly info: string | null }) {
  return (
    <div className="ct-today__title-row">
      <h2 id="ct-recovery-title" className="ct-today__eyebrow ct-section-title">
        {tRecovery('title')}
      </h2>
      {info === null ? null : <InfoTip subject={tRecovery('title')} text={info} />}
    </div>
  );
}

/** Écart maximal entre l'enregistrement d'un type et la fin du même import. */
const SAME_IMPORT_MS = 10 * 60_000;

function Cards({ load, today, nowMs }: { readonly load: Ready; readonly today: string; readonly nowMs: number }) {
  const { record, phone } = load;
  const s = record?.summary ?? null;
  const navigate = useNavigationStore((st) => st.navigate);
  const goHealth = (): void => navigate({ tab: 'more', screen: 'health' });
  const troubles = troubleLinesOf(load);

  if (s === null) {
    const never = phone ? !load.hasImport : true;
    return (
      <section className="ct-today__card ct-recovery" aria-labelledby="ct-recovery-title">
        <Header info={tRecovery(phone ? (never ? 'neverImportedPhoneHint' : 'noSummaryPhoneHint') : 'neverReceivedPcHint')} />
        <Notice troubles={troubles} stale={null} />
        <EmptyLine>{tRecovery(phone ? (never ? 'neverImportedPhone' : 'noSummaryPhone') : 'neverReceivedPc')}</EmptyLine>
        {phone ? (
          <Button variant="secondary" fullWidth onClick={goHealth}>
            {tRecovery('neverImportedAction')}
          </Button>
        ) : null}
      </section>
    );
  }

  const stale = stalenessOf(phone ? (load.importedAt ?? s.computedAt) : s.computedAt, nowMs);
  const recovery = recoveryDial(s);
  const exertion = exertionDial(s);
  const zoneTier = recoveryZoneTier(s.recovery);
  const sleep = sleepDial(s);
  const quality = tRecovery(`quality_${s.quality}`);
  // D-1443 (Q-256 B) : « réussi » seulement à côté d'un échec, et si l'âge vient d'un import enregistré (pas du calcul du résumé).
  const one = isSingular(stale.days);
  // Un fichier non lu pendant le dernier import lui-même : cet import est incomplet, pas réussi.
  const lastIncomplete = !troubleSaysOutdated(load.trouble) && load.trouble?.files.some((x) => Date.parse(x.at) - Date.parse(load.importedAt ?? x.at) < SAME_IMPORT_MS) === true;
  const importOk = troubles.length > 0 && load.importedAt !== null && !lastIncomplete;
  const importOkKey = troubleSaysOutdated(load.trouble) ? (one ? 'staleImportOkOne' : 'staleImportOk') : one ? 'staleImportOkOutdatedOne' : 'staleImportOkOutdated';
  const staleKey = importOk ? importOkKey : one ? (phone ? 'staleImportOne' : 'staleSummaryOne') : phone ? 'staleImport' : 'staleSummary';
  const unread = (type: ImportTroubleType): boolean => s.day === today && load.trouble?.files.some((f) => f.type === type) === true;
  const abstained = (reason: AbstainReason): string => {
    const missing = UNREAD[reason];
    return tRecovery(missing !== undefined && unread(missing.type) ? missing.key : `abstain_${reason}`);
  };
  const noSleep = tRecovery(unread('sommeil') ? 'sleepUnread' : 'sleepUnmeasured');
  const need = tRecovery('sleepNeed', { d: formatDuration(sleep.needMinutes) });

  const recoveryLabel =
    recovery.kind === 'value'
      ? `${tRecovery('recoveryLabel')} : ${String(recovery.value)} ${tRecovery('outOf100')}. ${quality}.`
      : recovery.kind === 'learning'
        ? `${tRecovery('recoveryLabel')} : ${tRecovery('learning').toLowerCase()} ${tRecovery('learningProgress', { x: recovery.nights })}. ${quality}.`
        : `${tRecovery('recoveryLabel')} : ${tRecovery('noScore')}. ${abstained(recovery.reason)} ${quality}.`;

  // Explications derrière ⓘ « Récupération » : apprentissage, qualité, zone, raisons, avertissement, méthode du score.
  const info = [
    // D-1425 : le jour du résumé n'y est plus, il est en clair sous le titre.
    recovery.kind === 'learning' ? tRecovery('learningHint') : null,
    recovery.kind === 'value' && s.learningNights < 14 ? tRecovery('learningCaption', { x: s.learningNights }) : null,
    quality,
    zoneTier === null ? null : tRecovery(ZONE_TEXT[zoneTier]),
    ...s.explanationKeys.filter((k) => k !== 'hrv_night_excluded').map((k: RecoveryExplanationKey) => tRecovery(`explain_${k}`)),
    tRecovery('disclaimer'),
    // D-1412 (Q-226 B) : un seul ⓘ, la méthode du score (D-1334) à la suite ; D-1367 (Q-215 B) : puis la nuit écartée de la moyenne sur 7 jours, seulement dans ce cas.
    tRecovery('recoveryMethodInfo'),
    s.explanationKeys.includes('hrv_night_excluded') ? tRecovery('explain_hrv_night_excluded') : null,
  ]
    .filter((x): x is string => x !== null)
    .join(' ');

  const tone = (key: 'hrv' | 'resting_hr' | 'sleep'): ReactElement | null => {
    const c = s.contributors.find((x) => x.key === key);
    if (c === undefined) return null;
    const t = contributorTone(c);
    return (
      <p className="ct-today__muted">
        <span aria-hidden="true" className="ct-recovery__mark">
          {TONE_MARK[t]}{' '}
        </span>
        {tRecovery(`${key}_${t}` as RecoveryPlainKey)}
        <span className="ct-recovery__sr"> ({tRecovery(TONE_TEXT[t])})</span>
      </p>
    );
  };
  const sleepValue = sleep.kind === 'value' ? formatDuration(sleep.minutes) : null;
  // Trois cases HRV, FC au repos et Sommeil : masquées quand rien n'est mesuré (D-1013), l'état vide tient en une ligne.
  const cellsEmpty = allEmpty([s.hrvMs, s.restingHr, sleep.kind === 'value' ? sleep.minutes : null]);

  return (
    <>
      <section className="ct-today__card ct-recovery" aria-labelledby="ct-recovery-title">
        <Header info={info} />
        {/* D-1425 (Q-238 B) : date en clair seulement quand le résumé n'est pas celui du jour. */}
        {s.day === today ? null : <p className="ct-today__muted">{tRecovery('summaryOfDay', { date: formatDetailDate(s.day) })}</p>}
        <Notice troubles={troubles} stale={stale.stale ? tRecovery(staleKey, { n: stale.days }) : null} />
        {/* D-1426 (Q-239 B) : un seul bouton, dès qu'un échec d'import est affiché ou après 48 h. */}
        {phone && (stale.stale || troubles.length > 0) ? (
          <Button variant="secondary" fullWidth onClick={goHealth}>
            {tRecovery('neverImportedAction')}
          </Button>
        ) : null}
        <section className="ct-recovery__score" aria-label={tRecovery('recoveryLabel')}>
          <Dial fraction={recovery.kind === 'value' ? ringFraction(recovery.value, 100) : recovery.kind === 'learning' ? ringFraction(recovery.nights, recovery.of) : null} label={recoveryLabel}>
            {recovery.kind === 'value' ? String(recovery.value) : recovery.kind === 'learning' ? tRecovery('learningProgress', { x: recovery.nights }) : NONE}
          </Dial>
          <div className="ct-recovery__score-text">
            <p className="ct-recovery__name">
              {tRecovery('recoveryLabel')}
              {recovery.kind === 'value' ? <span className="ct-today__muted"> {tRecovery('outOf100')}</span> : null}
            </p>
            <p className="ct-today__text">
              {recovery.kind === 'value' ? (zoneTier === null ? '' : tRecovery(PHRASE[zoneTier])) : recovery.kind === 'learning' ? tRecovery('learning') : abstained(recovery.reason)}
            </p>
          </div>
        </section>
        {cellsEmpty ? (
          <EmptyLine>{noSleep}</EmptyLine>
        ) : (
          <ul className="ct-recovery__cases" aria-label={tRecovery('contributors')}>
            <li className="ct-recovery__case">
              <p className="ct-recovery__name">{tRecovery('hrvLabel')}</p>
              <p className="ct-recovery__figure">{s.hrvMs === null ? NONE : `${String(Math.round(s.hrvMs))} ${tRecovery('hrvUnit')}`}</p>
              {tone('hrv')}
            </li>
            <li className="ct-recovery__case">
              <p className="ct-recovery__name">{tRecovery('restingHrLabel')}</p>
              <p className="ct-recovery__figure">{s.restingHr === null ? NONE : `${String(Math.round(s.restingHr))} ${tRecovery('restingHrUnit')}`}</p>
              {tone('resting_hr')}
            </li>
            <li className="ct-recovery__case">
              <p className="ct-recovery__name">
                {tRecovery('sleepLabel')}
                <InfoTip subject={tRecovery('sleepLabel')} text={need} />
              </p>
              <p className="ct-recovery__figure">{sleepValue ?? NONE}</p>
              {sleep.kind === 'value' && sleep.scorePct !== null ? <p className="ct-today__muted">{tRecovery('sleepShare', { n: sleep.scorePct })}</p> : null}
              {sleep.kind === 'unmeasured' ? <p className="ct-today__muted">{noSleep}</p> : null}
              {tone('sleep')}
            </li>
          </ul>
        )}
        <DisclosureRow title={tRecovery('detailsTitle')}>
          <div className="ct-recovery__details">
            <p className="ct-today__text">
              {tRecovery('exertionLabel')}
              {exertion.kind === 'value' ? ` : ${formatScore(exertion.value)} ${tRecovery('outOf10')}` : ''}
            </p>
            <p className="ct-today__muted">{exertion.kind === 'value' ? tRecovery(EXERTION_SCOPE_KEY) : tRecovery('exertionNone')}</p>
            {/* PROGRES-c (§ 16.3) : zone cible stockée avec le résumé, et son sens en texte (jamais la couleur seule). */}
            {s.targetZone !== null ? <p className="ct-today__text">{tRecovery('targetZone', { from: s.targetZone.from, to: s.targetZone.to })}</p> : null}
          </div>
        </DisclosureRow>
        <DisclosureRow title={tRecovery('muscleMapRow')}>
          <TodayMuscleMap day={s.day as LocalDate} />
        </DisclosureRow>
      </section>
    </>
  );
}

export function RecoveryToday() {
  const container = useAppContainer();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // UI-3 et SF-4 : l'import local annonce le résumé calculé, et son échec gardé (`recovery-import`, signal local).
  const synced = useSyncedData(['recovery_day', 'recovery-import']);
  const today = todayLocal(container.clock);

  useEffect(() => {
    let live = true;
    read(container, today).then(
      (result) => {
        if (live) setLoad(result);
      },
      () => {
        if (live) setLoad({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, today, synced, attempt]);

  if (load.status === 'loading') {
    return (
      <p role="status" className="ct-today__muted">
        {tRecovery('loading')}
      </p>
    );
  }
  if (load.status === 'failed') {
    return (
      <section className="ct-today__card ct-recovery" role="alert">
        <p className="ct-today__text">{tRecovery('loadFailed')}</p>
        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            setLoad({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          {tRecovery('retry')}
        </Button>
      </section>
    );
  }
  return (
    <>
      {load.unusual !== null ? <UnusualValuesCard values={load.unusual} /> : null}
      <Cards load={load} today={today} nowMs={container.clock.nowMs()} />
    </>
  );
}
