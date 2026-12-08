import { t } from '../../i18n';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { BodyWeight, Profile } from '../../domain/bodyProfile';
import { formatTodayEyebrow, tToday } from '../../i18n/todayText';
import { Button, useLayout } from '../../ui';
import { useSyncedData } from '../sync/remoteChanges';
import { statusLineShort } from '../sync/syncText';
import { useAppContainer } from './AppContainerContext';
import { lazyScreen, NutritionRemainingCard, RecoveryToday, SupplementsTodayCard, TodaySessionCard } from './lazyScreens';
import { useLocalDay } from './useLocalDay';
import type { TodayPcSideProps } from './TodayPcSide';
import './TodayScreen.css';

/**
 * TODAY-0321 : tous les blocs d'Aujourd'hui autres que le titre sont à la demande, chacun avec son module et ses composants (ⓘ, ›, ⋯, état vide
 * d'une ligne) : le bundle de départ ne reçoit aucun module de plus. Déclarés ici et non dans lazyScreens.tsx : Aujourd'hui est lui-même chargé
 * à la demande, ainsi l'import dynamique et ses dépendances n'entrent pas dans le départ.
 */
/** D-1031 : « Semaine, records et état » (PC), derrière ›, jusqu'à la livraison de PROG-0322 et PLUS-0324. */
const TodayPcSide = lazyScreen<TodayPcSideProps>(() => import('./TodayPcSide').then((m) => ({ default: m.TodayPcSide })), 'todaypcside', { onDemand: true });
/** Check-in du matin, replié en une ligne de résumé ; son corps est chargé à l'ouverture. */
const TodayCheckin = lazyScreen<object>(() => import('./TodayCheckin').then((m) => ({ default: m.TodayCheckin })), undefined, { onDemand: true });
const TodayWeight = lazyScreen<{ readonly weights: readonly BodyWeight[]; readonly nowMs: number }>(() => import('./TodayBlocks').then((m) => ({ default: m.TodayWeight })), undefined, { onDemand: true });
const TodayWelcome = lazyScreen<{ readonly profile: Profile | null; readonly weights: readonly BodyWeight[]; readonly configured: boolean }>(() => import('./TodayBlocks').then((m) => ({ default: m.TodayWelcome })), undefined, { onDemand: true });

const subscribeNone = (): (() => void) => () => undefined;

interface Loaded {
  readonly profile: Profile | null;
  readonly weights: readonly BodyWeight[];
  /** Instant de la sauvegarde la plus récente ; null : aucune ; undefined : plateforme sans sauvegarde ou lecture impossible. */
  readonly backupMs: number | null | undefined;
}

/**
 * Écran Aujourd'hui (I0) : planches iPhone-I0-Aujourdhui (accueil et trois réglages) et PC-I0-Aujourdhui (poids, profil, iPhone, données).
 * Seules des valeurs réellement lues sont affichées (profil, pesées, état de synchro, sauvegardes) ; le reste : « — », « jamais » ou
 * « non configurée », jamais un faux zéro.
 */
export function TodayScreen() {
  const container = useAppContainer();
  const layout = useLayout();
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

  // TODAY-0321 : même ordre sur les deux dispositions (séance, récupération, nutrition, compléments, check-in, poids) ; la séance restée ouverte
  // remplace la carte Séance (FIX-0320a). Constance et Pas ont quitté l'écran (D-1020) ; sur PC, « Semaine, records et état » reste derrière ›
  // (D-1031).
  const blocks = (
    <>
      <TodaySessionCard />
      <RecoveryToday />
      <NutritionRemainingCard />
      <SupplementsTodayCard />
      <TodayCheckin />
      <TodayWeight weights={weights} nowMs={nowMs} />
    </>
  );

  if (layout === 'pc') {
    return (
      <section className="ct-section-notice ct-today ct-today--pc" aria-labelledby="ct-section-notice-title">
        {title}
        <div className="ct-today__col">
          {blocks}
          <TodayPcSide state={{ sync: syncText ?? tToday('notConfigured'), backupMs, nowMs }} />
        </div>
      </section>
    );
  }

  return (
    <section className="ct-section-notice ct-today ct-today--mobile" aria-labelledby="ct-section-notice-title">
      <div className="ct-today__head">
        <p className="ct-today__date">{formatTodayEyebrow(today)}</p>
        {title}
        {/* Synchro en ligne d'en-tête : « À jour » ou le retard. */}
        <p className="ct-today__muted ct-today__sync">{syncText ?? tToday('syncNotConfigured')}</p>
      </div>
      <TodayWelcome profile={profile} weights={weights} configured={configured} />
      {blocks}
    </section>
  );
}
