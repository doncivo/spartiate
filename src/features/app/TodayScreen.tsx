import { t } from '../../i18n';
import { tPlural } from '../../i18n/plural';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { BodyWeight, Profile } from '../../domain/bodyProfile';
import { isTrendLearning } from '../../domain/nutrition/trendLearning';
import { formatDetailDate, formatStamp } from '../../i18n/format';
import { getFirstWeekday } from '../../i18n/formatPrefs';
import type { FirstWeekday } from '../../domain/week';
import { formatKg } from '../../i18n/bodyText';
import { formatTodayEyebrow, tToday, type TodayPlainKey } from '../../i18n/todayText';
import { Button, Icon, useLayout } from '../../ui';
import { useSyncedData } from '../sync/remoteChanges';
import { statusLineShort } from '../sync/syncText';
import { useAppContainer } from './AppContainerContext';
import { lazyScreen, NutritionRemainingCard, RecoveryToday, SupplementsTodayCard, TodaySessionCard } from './lazyScreens';
import { useLocalDay } from './useLocalDay';
import type { TodayPcSideProps } from './TodayPcSide';
import { useNavigationStore, type Route } from './navigation';
import './TodayScreen.css';

/**
 * ERGO-02 : colonne de droite d'Aujourd'hui sur PC (macros, dépense, semaine, records, carte « État »), bloc à la demande. Déclaré ici et non dans
 * lazyScreens.tsx : Aujourd'hui est lui-même chargé à la demande, ainsi l'import dynamique et ses dépendances n'entrent pas dans le départ.
 */
const TodayPcSide = lazyScreen<TodayPcSideProps>(() => import('./TodayPcSide').then((m) => ({ default: m.TodayPcSide })), 'todaypcside', { onDemand: true });
/** PROGRES-b (§ 18.2) : carte « Constance » (streak), bloc à la demande déclaré ici comme TodayPcSide : rien n'entre dans le départ. */
const TodayStreak = lazyScreen<{ readonly firstWeekday?: FirstWeekday }>(() => import('../progress/TrainingProgress').then((m) => ({ default: m.TodayStreak })), undefined, { onDemand: true });
/** SUIVIS-029 : carte « Suivis du jour » (objectif de pas, notes du matin), bloc à la demande déclaré ici comme TodayStreak : rien n'entre dans le départ. */
const TrackingTodayCard = lazyScreen<object>(() => import('../tracking/TrackingTodayCard').then((m) => ({ default: m.TrackingTodayCard })), undefined, { onDemand: true });


const CHART_POINTS = 6;
const subscribeNone = (): (() => void) => () => undefined;

interface Loaded {
  readonly profile: Profile | null;
  readonly weights: readonly BodyWeight[];
  /** Instant de la sauvegarde la plus récente ; null : aucune ; undefined : plateforme sans sauvegarde ou lecture impossible. */
  readonly backupMs: number | null | undefined;
}

/** Courbe des pesées récentes (du plus ancien au plus récent), tracée avec les jetons (bronze). */
function WeightChart({ weights }: { readonly weights: readonly BodyWeight[] }) {
  const series = weights
    .slice(0, CHART_POINTS)
    .map((w) => w.kg)
    .reverse();
  const width = 612;
  const height = 120;
  const pad = 20;
  const min = Math.min(...series);
  const span = Math.max(...series) - min;
  const x = (i: number): number => (series.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (series.length - 1));
  const y = (kg: number): number => (span === 0 ? height / 2 : height - pad - ((kg - min) * (height - 2 * pad)) / span);
  const points = series.map((kg, i) => `${String(x(i))},${String(y(kg))}`);
  return (
    <svg className="ct-today__chart" viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label={tToday('chartLabel')}>
      <line className="ct-today__chart-base" x1={pad} x2={width - pad} y1={height - 4} y2={height - 4} />
      {series.length > 1 ? <polyline className="ct-today__chart-line" points={points.join(' ')} /> : null}
      {series.map((kg, i) => (
        <circle key={i} className="ct-today__chart-dot" cx={x(i)} cy={y(kg)} r={i === series.length - 1 ? 5 : 3} />
      ))}
    </svg>
  );
}

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

function WeightCard({ weights, nowMs, showActions }: { readonly weights: readonly BodyWeight[]; readonly nowMs: number; readonly showActions: boolean }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const goBody = (): void => navigate({ tab: 'more', screen: 'body' });
  const last = weights[0];
  const count = weights.length;
  return (
    <section className="ct-today__card ct-today__weight" aria-labelledby="ct-today-weight">
      <div className="ct-today__weight-head">
        <div>
          <h2 id="ct-today-weight" className="ct-today__eyebrow ct-section-title">
            {tToday('weightEyebrow')}
          </h2>
          {last ? (
            <>
              <p className="ct-today__weight-value">
                <span className="ct-today__weight-num">{formatKg(last.kg)}</span>
                <span className="ct-today__weight-unit">{tToday('weightUnit')}</span>
              </p>
              <p className="ct-today__muted">
                {`${tToday('weightLast', { when: last.measuredAt ? formatStamp(last.measuredAt, nowMs) : tToday('weightLastOnDate', { date: lowerFirst(formatDetailDate(last.date)) }) })} · ${tToday(last.source === 'health' ? 'weightSourceHealth' : 'weightSourceManual')}`}
              </p>
            </>
          ) : (
            <>
              <p className="ct-today__text">{tToday('weightEmpty')}</p>
              <p className="ct-today__muted">{tToday('weightEmptyHint')}</p>
            </>
          )}
        </div>
        {last ? (
          <div className="ct-today__trend">
            <p className="ct-today__muted">{tToday('trendLabel')}</p>
            <p className="ct-today__text">{tToday(isTrendLearning(count) ? 'trendLearning' : 'trendNotComputed')}</p>
            {isTrendLearning(count) ? <p className="ct-today__muted">{tPlural(tToday, count, 'weightsCountOne', 'weightsCount')}</p> : null}
          </div>
        ) : null}
      </div>
      {last ? <WeightChart weights={weights} /> : null}
      {showActions ? (
        <div className="ct-today__actions">
          <Button onClick={goBody}>{tToday('newWeight')}</Button>
          <Button variant="secondary" onClick={goBody}>
            {tToday('profileAndWeight')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

interface Step {
  readonly done: boolean;
  readonly title: TodayPlainKey;
  readonly hint: TodayPlainKey;
  readonly action: TodayPlainKey;
  readonly route: Route;
}

/**
 * Écran Aujourd'hui (I0) : planches iPhone-I0-Aujourdhui (accueil et trois réglages) et PC-I0-Aujourdhui (poids, profil, iPhone, données).
 * Seules des valeurs réellement lues sont affichées (profil, pesées, état de synchro, sauvegardes) ; le reste : « — », « jamais » ou
 * « non configurée », jamais un faux zéro.
 */
export function TodayScreen() {
  const container = useAppContainer();
  const layout = useLayout();
  const navigate = useNavigationStore((s) => s.navigate);
  const { sync, backups } = container;
  const status = useSyncExternalStore(sync ? sync.subscribe : subscribeNone, () => (sync ? sync.status() : null));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const today = useLocalDay(container.clock);
  const { repos } = container.data;
  // 0.1.4 (2) : un lot reçu de l'autre appareil (profil, pesée) relit l'écran sans changer d'onglet.
  const synced = useSyncedData(['profile', 'body_weight']);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [profiles, bodyWeights] = await Promise.all([repos.profile(), repos.bodyWeights()]);
        const [profile, weights] = await Promise.all([profiles.get(), bodyWeights.listRecent(30)]);
        let backupMs: number | null | undefined;
        if (backups.available()) {
          try {
            const listing = await backups.list();
            backupMs = listing.versions.reduce<number | null>((best, v) => (best === null || v.modifiedMs > best ? v.modifiedMs : best), null);
          } catch {
            backupMs = undefined;
          }
        }
        if (live) setLoaded({ profile, weights, backupMs });
      } catch {
        // Base fermée avant la fin de la lecture (écran quitté) : rien à afficher ; sinon l'échec est dit, jamais une valeur inventée.
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [repos, backups, synced, today, attempt]);

  const nowMs = container.clock.nowMs();
  const configured = status !== null && status.phase !== 'not-configured';
  // SYNC-0315 (D-1001 validée) : forme courte, comme la liste de Plus et la barre latérale.
  const syncText = status !== null && configured ? statusLineShort(status, nowMs) : null;
  const title = (
    <h1 id="ct-section-notice-title" className="ct-section-notice__title ct-today__title">
      {tToday('title')}
    </h1>
  );

  if (!loaded) {
    // FIX-0242 : pendant la lecture, même arbre de tête que l'écran lu (section de la même mise en page, titre au même endroit) : le titre n'est
    // jamais démonté puis remonté à la fin de la lecture (lecteur d'écran, et cause du test instable « sans profil : carte d'accueil »).
    const note = failed ? (
      <>
        <p className="ct-today__muted">{tToday('loadFailed')}</p>
        <Button variant="secondary" onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}>
          {t('files.retry')}
        </Button>
      </>
    ) : null;
    return layout === 'pc' ? (
      <section className="ct-section-notice ct-today ct-today--pc" aria-labelledby="ct-section-notice-title">
        {title}
        {note}
      </section>
    ) : (
      <section className="ct-section-notice ct-today ct-today--mobile" aria-labelledby="ct-section-notice-title">
        <div className="ct-today__head">
          <p className="ct-today__date">{formatTodayEyebrow(today)}</p>
          {title}
        </div>
        {note}
      </section>
    );
  }

  const { profile, weights, backupMs } = loaded;

  if (layout === 'pc') {
    return (
      <section className="ct-section-notice ct-today ct-today--pc" aria-labelledby="ct-section-notice-title">
        {title}
        <div className="ct-today__cols">
          {/* ERGO-02 (PC-Aujourdhui-apres.dc.html, D-262) : à gauche Récupération puis la séance du jour en tableau (et les compléments) ;
              à droite Nutrition et macros, Poids, Dépense, Semaine, Derniers records ; la carte « État » reste, petite, en dernier. */}
          <div className="ct-today__col">
            <RecoveryToday />
            <TrackingTodayCard />
            <TodaySessionCard />
            <TodayStreak firstWeekday={getFirstWeekday()} />
            <SupplementsTodayCard />
          </div>
          <aside className="ct-today__col">
            <NutritionRemainingCard />
            {/* La carte « État » (petite, en dernier) est rendue par le bloc à la demande, avec ses raisons de données manquantes. */}
            <TodayPcSide weight={<WeightCard weights={weights} nowMs={nowMs} showActions />} state={{ sync: syncText ?? tToday('notConfigured'), backupMs, nowMs }} />
          </aside>
        </div>
      </section>
    );
  }

  const body: Route = { tab: 'more', screen: 'body' };
  const steps: readonly Step[] = [
    { done: profile !== null, title: 'stepProfile', hint: 'stepProfileHint', action: 'actionProfile', route: body },
    { done: weights.length > 0, title: 'stepWeight', hint: 'stepWeightHint', action: 'actionWeight', route: body },
    { done: configured, title: 'stepPc', hint: 'stepPcHint', action: 'actionPc', route: { tab: 'more', screen: 'sync' } },
  ];
  const next = steps.find((s) => !s.done);

  return (
    <section className="ct-section-notice ct-today ct-today--mobile" aria-labelledby="ct-section-notice-title">
      <div className="ct-today__head">
        <p className="ct-today__date">{formatTodayEyebrow(today)}</p>
        {title}
      </div>
      {next ? (
        <>
          <section className="ct-today__card ct-today__hero" aria-label={tToday('welcomeEyebrow')}>
            <p className="ct-today__eyebrow ct-today__eyebrow--bronze">{tToday('welcomeEyebrow')}</p>
            <p className="ct-today__hero-title">{tToday('welcomeTitle')}</p>
            <p className="ct-today__muted">{tToday('welcomeText')}</p>
          </section>
          <section className="ct-today__card ct-today__steps" aria-label={tToday('stepsLabel')}>
            <ol className="ct-today__step-list">
              {steps.map((step, index) => (
                <li key={step.title} className="ct-today__step">
                  <button type="button" className="ct-today__step-button" onClick={() => navigate(step.route)}>
                    <span className={step.done ? 'ct-today__step-mark ct-today__step-mark--done' : 'ct-today__step-mark'}>
                      {step.done ? <Icon icon={Check} size="sm" label={tToday('stepDone')} /> : index + 1}
                    </span>
                    <span className="ct-today__step-text">
                      <span className="ct-today__step-title">{tToday(step.title)}</span>
                      <span className="ct-today__muted">{tToday(step.hint)}</span>
                    </span>
                    <Icon icon={ChevronRight} size="md" className="ct-today__chevron" />
                  </button>
                </li>
              ))}
            </ol>
            <div className="ct-today__step-action">
              <Button fullWidth onClick={() => navigate(next.route)}>
                {tToday(next.action)}
              </Button>
            </div>
          </section>
        </>
      ) : null}
      <TodaySessionCard />
      <TodayStreak firstWeekday={getFirstWeekday()} />
      <NutritionRemainingCard />
      <SupplementsTodayCard />
      {weights.length > 0 ? <WeightCard weights={weights} nowMs={nowMs} showActions={false} /> : null}
      <RecoveryToday />
      <TrackingTodayCard />
      <p className="ct-today__footer">{syncText ?? tToday('syncNotConfigured')}</p>
    </section>
  );
}
