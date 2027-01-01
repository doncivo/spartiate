import { useCallback, useEffect, useRef, useState } from 'react';
import { addTrackPoint, emptyTrack, trackLastKmSecPerKm, paceSecPerKm, type TrackState } from '../../domain/cardio';
import type { Clock } from '../../domain/clock';
import { formatChrono, formatDuration, formatKm, formatPace, kmValue, tCardio, type CardioTextKey, type CardioPlainKey } from '../../i18n/cardioText';
import type { GeoEvent, GeolocationLoader } from '../../platform/geolocation';
import { Button, ConfirmDialog, HeroFigure } from '../../ui';
import { InfoTip } from '../../ui/InfoTip';
import type { GpsReport } from './CardioView';
import { trackPath } from './gpsFigures';
import { clearGpsDraft, readGpsDraft, writeGpsDraft, type GpsDraft } from './gpsDraft';
import { NONE } from '../../i18n/units';

/**
 * Suivi GPS d'une séance cardio sur l'iPhone (I6-06, D-222), AU PREMIER PLAN SEULEMENT : l'autorisation demandée est « pendant l'utilisation de
 * l'app », aucun mode d'arrière-plan. Au premier usage, la permission est demandée ; refusée ou indisponible, l'écran le dit et la saisie manuelle
 * reste là. « Arrêter et reporter » remplit le formulaire (début, durée, distance) et garde le tracé pour l'enregistrement (table locale). Aucune
 * coordonnée n'est affichée, journalisée ni envoyée. ERGO-02 (aperçu Cardio-apres, validé par Ali) : distance en chiffre héros, durée, allure, dernier
 * km et tracé SCHÉMATIQUE dessiné sur l'iPhone qui l'enregistre (aucune coordonnée en texte, rien de publié).
 *
 * SEANCE-0307 (C-067, D-885, D-886) : le suivi en cours est gardé dans le stockage local de l'appareil (`gpsDraft.ts`) ; après une fermeture forcée, il est
 * retrouvé (« Reprendre le suivi », « Arrêter et reporter », « Abandonner le suivi »), et un suivi reporté reste gardé jusqu'à l'enregistrement.
 */
type State =
  | { readonly kind: 'idle' }
  | { readonly kind: 'starting' }
  | { readonly kind: 'blocked'; readonly reason: 'gpsDenied' | 'gpsUnavailable' }
  | { readonly kind: 'running'; readonly startMs: number; readonly track: TrackState; readonly lost: boolean; readonly paused: boolean }
  /** AUDIT-0.34 (UB-1) : `refused` : revenu ici après un refus ou un GPS indisponible, dit avec le suivi gardé. */
  | { readonly kind: 'recovered'; readonly draft: GpsDraft; readonly refused?: 'gpsDenied' | 'gpsUnavailable' };

const TICK_MS = 1_000;
/**
 * Échec de l'arrêt du suivi (plugin) : ignoré EXPRÈS, sans journal. D-222 : un module qui touche une position n'écrit jamais dans un journal (garde
 * geolocationGuard.test.ts) ; l'autorisation est « pendant l'utilisation », le système coupe le suivi quand l'app quitte le premier plan (D-278).
 */
const ignoreStopFailure = (): void => undefined;
/** Boîte du tracé schématique (unités du viewBox). */
const TRACK_W = 392;
const TRACK_H = 260;
/** SEANCE-0307 (C-067) : écriture du brouillon au plus toutes les 5 s pendant le suivi (et aussitôt au passage en arrière-plan). */
const DRAFT_EVERY_MS = 5_000;

/** Tracé repris d'un brouillon : points rejoués par les mêmes règles, distance gardée (comptée au-delà du plafond de points). */
function restoreTrack(draft: GpsDraft): TrackState {
  const replayed = draft.points.reduce(addTrackPoint, emptyTrack());
  return { ...replayed, distanceM: Math.max(replayed.distanceM, draft.distanceM), truncated: replayed.truncated || draft.truncated };
}
/** AUDIT-0.34 (UB-1) : suivi bloqué ; un brouillon qui porte un tracé est reproposé, jamais laissé à un nouveau suivi qui l'écraserait. */
/** Suivi gardé après un refus : cause en bref, puis consigne. Clés écrites en entier, lues par `unusedKeys.test.ts`. */
const REFUSED_TEXT = {
  gpsDenied: { short: 'gpsDeniedShort', kept: 'gpsDeniedKept' },
  gpsUnavailable: { short: 'gpsUnavailableShort', kept: 'gpsUnavailableKept' },
} as const;

function blockedState(reason: 'gpsDenied' | 'gpsUnavailable', known: GpsDraft | null): State {
  const draft = known ?? readGpsDraft();
  return draft !== null && (draft.points.length > 0 || draft.distanceM > 0) ? { kind: 'recovered', draft, refused: reason } : { kind: 'blocked', reason };
}
/** Durée d'un brouillon : jusqu'à l'arrêt, sinon jusqu'au dernier instant gardé (jamais jusqu'à la réouverture). */
const draftEndMs = (draft: GpsDraft): number => draft.stoppedMs ?? Math.max(draft.savedMs, draft.points.at(-1)?.at ?? draft.startMs);

export function CardioGps({
  load,
  clock,
  onReport,
  wipedAtMs,
}: {
  readonly load: GeolocationLoader;
  readonly clock: Clock;
  readonly onReport: (report: GpsReport) => void;
  /** Instant du dernier « Repartir de zéro » appliqué ici (D-887) ; absent : aucun contrôle. */
  readonly wipedAtMs?: () => Promise<number | null>;
}) {
  const [state, setState] = useState<State>(() => {
    const draft = readGpsDraft();
    return draft === null ? { kind: 'idle' } : { kind: 'recovered', draft };
  });
  const [draftFailed, setDraftFailed] = useState(false);
  const lastDraftMs = useRef<number | null>(null);
  const latest = useRef<State>(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const [, setTick] = useState(0);
  const stopRef = useRef<(() => Promise<void>) | null>(null);
  // FIX-0242 : `mounted` faux après le démontage ; `run` change à chaque démarrage, abandon, arrêt et démontage (un démarrage périmé n'a plus d'effet) ;
  // `starting` refuse un second démarrage tant que le premier n'a pas abouti (deux appuis rapides = un seul suivi).
  const mounted = useRef(true);
  const run = useRef(0);
  const starting = useRef(false);
  // C-067 : « Abandonner le suivi » jette tracé et distance : confirmation avant l'arrêt.
  const [confirmCancel, setConfirmCancel] = useState(false);

  const stopWatch = async (): Promise<void> => {
    const stop = stopRef.current;
    stopRef.current = null;
    if (stop) await stop();
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      run.current += 1;
      starting.current = false;
      stopWatch().catch(ignoreStopFailure);
    };
  }, []);

  /**
   * AUDIT-0.34 (UB-1) : suivi à reproposer après un blocage : celui en mémoire s'il a reçu des points depuis la reprise, sinon le brouillon repris tel
   * quel (l'attente avant une reprise ratée n'entre pas dans la durée). Réécrit dans le stockage local ; un échec est dit, le suivi reste proposé.
   */
  const settle = (resume: GpsDraft | null): GpsDraft | null => {
    const s = latest.current;
    const now = clock.nowMs();
    // Lu sur l'instant du dernier point retenu : au plafond de points, la distance augmente sans que le nombre de points change.
    const moved = s.kind === 'running' && s.track.last !== null && s.track.last.at > (resume?.points.at(-1)?.at ?? -Infinity);
    const draft = moved ? { startMs: s.startMs, savedMs: now, stoppedMs: null, distanceM: s.track.distanceM, truncated: s.track.truncated, points: s.track.points } : resume;
    if (draft !== null) setDraftFailed(!writeGpsDraft(draft));
    return draft;
  };

  /** Brouillon du suivi en cours (C-067) ; un échec d'écriture est dit à l'écran (aucun journal : D-222). */
  const persist = useCallback((s: State, stoppedMs: number | null = null): void => {
    if (s.kind !== 'running') return;
    const now = clock.nowMs();
    lastDraftMs.current = now;
    const ok = writeGpsDraft({ startMs: s.startMs, savedMs: now, stoppedMs, distanceM: s.track.distanceM, truncated: s.track.truncated, points: s.track.points });
    if (mounted.current) setDraftFailed(!ok);
  }, [clock]);
  useEffect(() => {
    if (state.kind !== 'running') return;
    const last = lastDraftMs.current;
    if (last !== null && clock.nowMs() - last < DRAFT_EVERY_MS) return;
    persist(state);
  }, [state, clock, persist]);

  // SEANCE-0307 (D-887) : un brouillon commencé avant un « Repartir de zéro » (fait ici ou reçu de l'autre appareil) est jeté, jamais retrouvé.
  const recoveredStart = state.kind === 'recovered' ? state.draft.startMs : null;
  useEffect(() => {
    if (recoveredStart === null || wipedAtMs === undefined) return undefined;
    let alive = true;
    void wipedAtMs().then((wiped) => {
      if (!alive || wiped === null || wiped < recoveredStart) return;
      clearGpsDraft();
      setState((s) => (s.kind === 'recovered' && s.draft.startMs === recoveredStart ? { kind: 'idle' } : s));
    });
    return () => {
      alive = false;
    };
  }, [recoveredStart, wipedAtMs]);

  const running = state.kind === 'running';
  useEffect(() => {
    if (!running) return undefined;
    // Relecture : sans nouveau point (signal perdu), le brouillon est réécrit au rythme du minuteur : la durée retrouvée reste juste.
    const timer = setInterval(() => {
      setTick((n) => n + 1);
      const last = lastDraftMs.current;
      if (last === null || clock.nowMs() - last >= DRAFT_EVERY_MS) persist(latest.current);
    }, TICK_MS);
    const onVisibility = (): void => {
      if (document.visibilityState !== 'hidden') return;
      persist(latest.current);
      setState((s) => (s.kind === 'running' ? { ...s, paused: true } : s));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, persist, clock]);

  const start = async (resume: GpsDraft | null = null): Promise<void> => {
    if (starting.current || stopRef.current !== null) return;
    starting.current = true;
    run.current += 1;
    const token = run.current;
    const current = (): boolean => mounted.current && run.current === token;
    const onEvent = (event: GeoEvent): void => {
      if (!current()) return;
      if (event.kind === 'error') {
        if (event.code === 'denied') {
          // Jeton invalidé : un `watch` encore en attente sera arrêté dès sa résolution ; un nouvel appui reste possible.
          run.current += 1;
          starting.current = false;
          stopWatch().catch(ignoreStopFailure);
          setState(blockedState('gpsDenied', settle(resume)));
        } else setState((s) => (s.kind === 'running' ? { ...s, lost: true } : s));
        return;
      }
      setState((s) => (s.kind === 'running' ? { ...s, track: addTrackPoint(s.track, event.fix), lost: false, paused: false } : s));
    };
    setState({ kind: 'starting' });
    try {
      const geo = await load();
      if (!current()) return;
      let permission = await geo.permission();
      if (!current()) return;
      if (permission === 'prompt') permission = await geo.request();
      if (!current()) return;
      if (permission !== 'granted') {
        setState(blockedState(geo.available ? 'gpsDenied' : 'gpsUnavailable', resume));
        return;
      }
      lastDraftMs.current = null;
      setState({ kind: 'running', startMs: resume?.startMs ?? clock.nowMs(), track: resume === null ? emptyTrack() : restoreTrack(resume), lost: false, paused: false });
      const stop = await geo.watch(onEvent);
      // Démonté, abandonné ou arrêté pendant que le suivi démarrait : arrêté aussitôt, jamais gardé.
      if (!current()) {
        await stop().catch(ignoreStopFailure);
        return;
      }
      stopRef.current = stop;
    } catch {
      if (!current()) return;
      await stopWatch();
      if (mounted.current) setState(blockedState('gpsUnavailable', settle(resume)));
    } finally {
      if (run.current === token) starting.current = false;
    }
  };

  const finish = async (report: boolean): Promise<void> => {
    const current = state;
    setConfirmCancel(false);
    run.current += 1;
    starting.current = false;
    await stopWatch();
    // C-067 : abandon confirmé : brouillon effacé ; reporté : gardé (arrêté) jusqu'à l'enregistrement de la séance.
    if (!report) clearGpsDraft();
    else persist(current, clock.nowMs());
    if (!mounted.current) return;
    setState({ kind: 'idle' });
    setDraftFailed(false);
    if (!report || current.kind !== 'running') return;
    const durationSec = Math.max(1, Math.round((clock.nowMs() - current.startMs) / 1000));
    onReport({ startedAt: new Date(current.startMs).toISOString(), durationSec, distanceM: Math.round(current.track.distanceM), track: current.track.points });
  };

  /** C-067 : suivi retrouvé reporté dans le formulaire (durée jusqu'au dernier instant gardé) ; le brouillon reste jusqu'à l'enregistrement. */
  const reportDraft = (draft: GpsDraft): void => {
    const endMs = draftEndMs(draft);
    if (draft.stoppedMs === null) writeGpsDraft({ ...draft, stoppedMs: endMs });
    setState({ kind: 'idle' });
    onReport({ startedAt: new Date(draft.startMs).toISOString(), durationSec: Math.max(1, Math.round((endMs - draft.startMs) / 1000)), distanceM: Math.round(draft.distanceM), track: draft.points });
  };
  const cancelDialog = confirmCancel ? (
    <ConfirmDialog
      title={tCardio('gpsCancelTitle')}
      description={tCardio('gpsCancelHint')}
      confirmLabel={tCardio('gpsCancelConfirm')}
      cancelLabel={tCardio('gpsCancelKeep')}
      onCancel={() => setConfirmCancel(false)}
      onConfirm={() => {
        setConfirmCancel(false);
        void finish(false);
      }}
    />
  ) : null;

  const line = (key: CardioPlainKey): string => tCardio(key);
  const live = state.kind === 'running' ? state : null;
  const elapsedSec = live === null ? 0 : (clock.nowMs() - live.startMs) / 1000;
  const distanceM = live === null ? 0 : live.track.distanceM;
  const pace = paceSecPerKm(elapsedSec, distanceM > 0 ? distanceM : null);
  const lastKm = live === null ? null : trackLastKmSecPerKm(live.track);
  const signal: CardioTextKey =
    live === null ? 'gpsSignalWaiting' : live.paused ? 'gpsSignalPaused' : live.lost ? 'gpsSignalLost' : live.track.points.length === 0 ? 'gpsSignalWaiting' : 'gpsSignalGood';
  const path = live === null ? '' : trackPath(live.track.points, TRACK_W, TRACK_H, 16);
  return (
    <section className="ct-today__card ct-cardio__card ct-cardio__gps ct-flat" aria-labelledby="ct-cardio-gps">
      <div className="ct-cardio__gps-head">
        <h2 id="ct-cardio-gps" className="ct-cardio__heading ct-section-title">
          {tCardio('gpsTitle')}
        </h2>
        {live ? (
          <span className="ct-cardio__gps-signal" data-signal={signal === 'gpsSignalGood' ? 'good' : 'other'}>
            <span className="ct-cardio__gps-dot" aria-hidden="true" />
            {tCardio(signal)}
          </span>
        ) : null}
      </div>
      {live ? (
        <>
          {/* ERGO-02 (aperçu Cardio-apres) : distance en chiffre héros, puis durée, allure et dernier km ; « — » et sa raison si absent. */}
          <HeroFigure className="ct-cardio__gps-hero" value={kmValue(distanceM)} unit={tCardio('kmUnit')} />
          <ul className="ct-cardio__gps-stats" aria-label={tCardio('gpsStats')}>
            <li className="ct-cardio__gps-stat">
              <span className="ct-cardio__gps-stat-value">{formatChrono(elapsedSec)}</span>
              <span className="ct-cardio__gps-stat-label">{tCardio('gpsStatDuration')}</span>
            </li>
            <li className="ct-cardio__gps-stat">
              <span className="ct-cardio__gps-stat-value">{pace === null ? NONE : formatPace(pace)}</span>
              <span className="ct-cardio__gps-stat-label">{tCardio(pace === null ? 'gpsPaceNone' : 'gpsStatPace')}</span>
            </li>
            <li className="ct-cardio__gps-stat">
              <span className="ct-cardio__gps-stat-value">{lastKm === null ? NONE : formatPace(lastKm)}</span>
              <span className="ct-cardio__gps-stat-label">{tCardio(lastKm === null ? 'gpsLastKmPending' : 'gpsStatLastKm')}</span>
            </li>
          </ul>
          {path === '' ? null : (
            <figure className="ct-cardio__gps-map">
              <svg className="ct-cardio__gps-track" viewBox={`0 0 ${String(TRACK_W)} ${String(TRACK_H)}`} role="img" aria-label={tCardio('gpsTrack')}>
                <path d={path} />
              </svg>
              <figcaption className="ct-today__muted">{tCardio('gpsTrackNote')}</figcaption>
            </figure>
          )}
          {/* SEANCE-0292 (C-083) : annonce au plus chaque minute ou chaque 100 m (VoiceOver ne la relit pas tous les 10 m). */}
          <p className="ct-visually-hidden" role="status">
            {live.track.points.length === 0 ? line('gpsWaiting') : tCardio('gpsRunning', { duration: formatDuration(Math.floor(elapsedSec / 60) * 60), distance: formatKm(Math.floor(distanceM / 100) * 100) })}
          </p>
          {live.paused ? <p className="ct-cardio__message">{line('gpsPaused')}</p> : live.lost ? <p className="ct-cardio__message">{line('gpsLost')}</p> : null}
          <div className="ct-cardio__gps-actions">
            <Button variant="secondary" onClick={() => setConfirmCancel(true)}>
              {tCardio('gpsCancel')}
            </Button>
            <Button onClick={() => void finish(true)}>{tCardio('gpsStop')}</Button>
          </div>
          {draftFailed ? <p className="ct-cardio__message">{line('gpsDraftFailed')}</p> : null}
          {cancelDialog}
        </>
      ) : state.kind === 'recovered' ? (
        <>
          <HeroFigure className="ct-cardio__gps-hero" value={kmValue(state.draft.distanceM)} unit={tCardio('kmUnit')} />
          {state.refused === undefined ? null : (
            <p className="ct-cardio__message" role="alert">
              {line(REFUSED_TEXT[state.refused].short)}
            </p>
          )}
          <p className="ct-cardio__message">{line(state.draft.stoppedMs !== null ? 'gpsRecoveredStopped' : state.refused === undefined ? 'gpsRecovered' : REFUSED_TEXT[state.refused].kept)}</p>
          <div className="ct-cardio__gps-actions">
            <Button variant="secondary" onClick={() => setConfirmCancel(true)}>
              {tCardio('gpsCancel')}
            </Button>
            {state.draft.stoppedMs === null ? (
              <Button variant="secondary" onClick={() => void start(state.draft)}>
                {tCardio('gpsResume')}
              </Button>
            ) : null}
            <Button onClick={() => reportDraft(state.draft)}>{tCardio('gpsStop')}</Button>
          </div>
          {draftFailed ? <p className="ct-cardio__message">{line('gpsDraftFailed')}</p> : null}
          {cancelDialog}
        </>
      ) : (
        <>
          <InfoTip subject={tCardio('gpsTitle')} text={tCardio('gpsHint')} />
          {state.kind === 'blocked' ? (
            <p className="ct-cardio__message" role="alert">
              {line(state.reason)}
            </p>
          ) : null}
          <Button onClick={() => void start()} disabled={state.kind === 'starting'}>
            {tCardio('gpsStart')}
          </Button>
        </>
      )}
    </section>
  );
}
