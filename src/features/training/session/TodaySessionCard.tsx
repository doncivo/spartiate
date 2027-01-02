import { tPlural } from '../../../i18n/plural';
import { useEffect, useState } from 'react';
import { summarizeSets, type RoutineDay, type WorkoutWithSets } from '../../../domain/training';
import { cycleWeekMarker, type CycleWeekMarker } from '../../../domain/training/cycleWeek';
import { plannedWeekdayNotToday, programDayFor, restAdvisedBefore } from '../../../domain/training/programDay';
import { formatExerciseLoad, formatWeekdayDate, tTraining } from '../../../i18n/trainingText';
import { isStaleSession, staleCloseAt } from '../../../domain/training/staleSession';
import { Button, ConfirmDialog, useLayout } from '../../../ui';
import { MissingValue } from '../../../ui/MissingValue';
import { EmptyLine } from '../../../ui/EmptyLine';
import { OverflowMenu } from '../../../ui/OverflowMenu';
import { InfoTip } from '../../../ui/InfoTip';
import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import { canLighten } from '../../../domain/training/lighten';
import { SEP } from '../../../i18n/units';
import { getFirstWeekday } from '../../../i18n/formatPrefs';
import { useAppContainer } from '../../app/AppContainerContext';
import { confirmLeave, useNavigationStore } from '../../app/navigation';
import { announceLocalChanges, useSyncedData } from '../../sync/remoteChanges';
import { closeWorkout } from './closeWorkout';
import { useLocalDay } from '../../app/useLocalDay';
import { maxEffortWeek } from '../../../domain/training/mesocycle';
import { logFailure } from '../../../platform/desktop/log';
import { loadCurrentCycle, localDayOf } from '../cycle/currentCycle';
import type { TodaySessionPreview } from './todaySessionPreview';
import { lightenedChoice } from './redDayState';
import '../../app/TodayScreen.css';
import './Session.css';
import type * as MaxEffortModule from '../maxEffort/MaxEffortCard';

/**
 * Carte « Séance » (I1-02, § 13.1) d'Aujourd'hui et de l'accueil de l'Entraînement : une séance ouverte (locale) est proposée par
 * « Reprendre la séance » après une fermeture forcée ou un redémarrage ; sinon « Commencer une séance ». Chargée à la demande depuis
 * Aujourd'hui (bloc à part) : rien de l'écran de séance n'est tiré ici. SEANCE-0307 (C-075) : lecture impossible :
 * l'échec est dit, avec « Réessayer » (D-880). C-074 : le jour local est relu à minuit et au retour au premier plan (`useLocalDay`, D-607).
 *
 * ERGO-01b P1 (D-238, D-243) : avec un programme suivi (cycle actif), la carte devient « Séance du jour » : le jour désigné (`nextProgramDay`),
 * ses exercices, « Lancer la séance » en un tap (même départ que « Démarrer « jour » » de l'écran de séance) et « Autre séance… » vers les
 * options. P5 : le bouton « Journal des séances » (doublon de la section « Journal » d'Entraînement) est retiré.
 *
 * FIX-0223 (D-260, aperçu validé du 12/11) : durée estimée et nombre d'exercices, les trois premiers exercices (ordre `position`) avec la
 * charge que la séance proposera, en bronze, puis « + n exercices ». L'aperçu (moteur de prescription) est un module à part, importé à la
 * demande : rien du moteur dans le départ. Charge inconnue : aucun chiffre ; aperçu illisible : nombre d'exercices seul, sans charge.
 *
 * ALLEGER-0330 (BL-207, D-1027, D-1032, D-1105) : Recovery du jour finie et ≤ 33 : bouton secondaire « Alléger la séance » et ⓘ (score, seuil) ;
 * le geste démarre la séance et écrit, dans la même transaction, le choix local de cette séance (journée rouge acceptée et une série de moins sur les secondaires) ;
 * « Lancer la séance » est le refus. Recovery absente, nulle, illisible ou au-dessus du seuil : rien.
 */
const SHOWN = 3;
/** FIX-0243 (constat 7) : tables lues par la carte (séance, séries, cycle, routine, moteur, gênes de la séance effort maximal) ; « recovery-import » : signal local de l'import Santé (`IMPORT_TROUBLE_SIGNAL`, D-1436) ; un lot reçu qui en touche une la relit. */
const READ_TABLES = ['workout', 'workout_set', 'mesocycle', 'routine', 'routine_day', 'routine_exercise', 'recommendation_decision', 'progression_profile', 'exercise', 'equipment_profile', 'body_weight', 'recovery_day', 'injury', 'recovery-import'] as const;

interface ProgramDay {
  readonly routineId: string;
  readonly day: RoutineDay;
  /** Durée et charges ; null si l'aperçu est illisible. */
  readonly preview: TodaySessionPreview | null;
  /** ALLEGER-0330 : Recovery du jour si « Alléger la séance » est proposé (finie, ≤ 33) ; null sinon. */
  readonly lightenRecovery: number | null;
  /** MAX-0340 (D-1439) : jour testé (effort maximal) aujourd'hui ou hier : phrase de repos conseillé ; null sinon. */
  readonly restAdvice: string | null;
}
/** PROG-04 (D-316) : jour sans séance prévue (jours rattachés à un jour de la semaine) ; le prochain jour prévu est annoncé. */
interface RestDay {
  readonly rest: true;
  /** FIX-PROGRAMME (C-063) : la séance du jour est déjà faite aujourd'hui (sinon : jour sans séance prévue). */
  readonly done: boolean;
  readonly nextName: string;
  readonly nextWeekday: number;
}
/** MAX-0340 : carte et proposition de la séance effort maximal, chargées à la demande (rien du moteur dans le départ). */
interface MaxEffortSlot {
  readonly Card: typeof MaxEffortModule.MaxEffortCard;
  readonly proposal: NonNullable<Awaited<ReturnType<typeof MaxEffortModule.loadMaxEffortProposal>>>;
}
type Load =
  | { readonly status: 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly open: WorkoutWithSets | null; readonly program: ProgramDay | RestDay | null; readonly marker: CycleWeekMarker | null; readonly maxEffort?: MaxEffortSlot | null };

const byPosition = (day: RoutineDay) => [...day.exercises].sort((a, b) => a.position - b.position);

/** ERGO-03 (D-297) : « Semaine 1 sur 4 » et, en semaine de décharge, le badge bronze « Décharge » ; rien sans cycle en cours. */
function CycleMarker({ marker }: { readonly marker: CycleWeekMarker | null }) {
  if (marker === null) return null;
  return (
    <p className="ct-session-card__cycle">
      <span>{tTraining('cycleWeekMarker', { week: marker.week, total: marker.total })}</span>
      {marker.deload ? <span className="ct-session-card__deload">{tTraining('cycleDeloadBadge')}</span> : null}
    </p>
  );
}

/**
 * FIX-0320a (BL-192, D-1014) : séance restée ouverte plus de 24 h (`isStaleSession`). Plus de « Reprendre la séance » : un bandeau
 * « Séance de jeudi 3/12 restée ouverte (n séries) » avec « Terminer » (clôture à l'heure de la dernière activité ; la règle « au moins une série de
 * travail validée » tient : sinon le message existant le dit, rien n'est écrit) et « Abandonner » (l'abandon existant, avec sa confirmation).
 */
function StaleSessionBanner({ workout, onDone }: { readonly workout: WorkoutWithSets; readonly onDone: () => void }) {
  const container = useAppContainer();
  const { data } = container;
  // Relecture FIX-0320a : comme l'écran de séance, minuteur de repos arrêté (notification, Live Activity) une fois la séance close ou abandonnée ;
  // contrôleur chargé à la demande, un échec ne rouvre rien.
  const stopTimer = (): Promise<void> =>
    import('./restController')
      .then((m) => m.restControllerFor(container).stop())
      .catch(() => undefined);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = workout.sets.filter((s) => s.deletedAt === null);
  const validated = live.filter((s) => s.done).length;
  const { weekday, date } = formatWeekdayDate(workout.startedAt);

  async function finish(): Promise<void> {
    setError(null);
    if (!live.some((s) => s.done && s.setKind !== 'warmup')) {
      setError(tTraining('sessionFinishNone'));
      return;
    }
    const endedAt = staleCloseAt(workout);
    setBusy(true);
    try {
      await closeWorkout(data, workout.id, endedAt === null ? undefined : { endedAt });
      await stopTimer();
      onDone();
    } catch {
      setError(tTraining('sessionFinishError'));
      setBusy(false);
    }
  }

  async function abandon(): Promise<void> {
    setConfirm(false);
    setError(null);
    setBusy(true);
    try {
      await data.transaction(async (repos) => (await repos.workouts()).discard(workout.id));
      announceLocalChanges(['workout', 'workout_set']);
      await stopTimer();
      onDone();
    } catch {
      setError(tTraining('sessionWriteError'));
      setBusy(false);
    }
  }

  return (
    <section className="ct-today__card ct-session-card" aria-labelledby="ct-session-card-title">
      <h2 id="ct-session-card-title" className="ct-today__eyebrow ct-section-title">
        {tTraining('sessionOpenEyebrow')}
      </h2>
      <div className="ct-session-card__body">
        <p className="ct-session-card__name">{tPlural(tTraining, validated, 'sessionStaleOne', 'sessionStale', { weekday, date })}</p>
      </div>
      {error === null ? null : (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}
      <Button fullWidth disabled={busy} onClick={() => void finish()}>
        {tTraining('sessionStaleFinish')}
      </Button>
      <Button fullWidth variant="danger" disabled={busy} onClick={() => setConfirm(true)}>
        {tTraining('sessionStaleAbandon')}
      </Button>
      {confirm ? (
        <ConfirmDialog
          title={tTraining('sessionAbandonTitle')}
          description={tTraining('sessionAbandonHint')}
          confirmLabel={tTraining('sessionAbandonConfirm')}
          onCancel={() => setConfirm(false)}
          onConfirm={() => void abandon()}
        />
      ) : null}
    </section>
  );
}

/** TODAY-0321 (D-1013) : « Autre séance… » passe dans le menu ⋯ « Séance du jour » (mêmes options de départ). */
function SessionHead({ onOther, disabled = false }: { readonly onOther: () => void; readonly disabled?: boolean }) {
  return (
    <div className="ct-today__title-row">
      <h2 id="ct-session-card-title" className="ct-today__eyebrow ct-section-title">
        {tTraining('sessionTodayEyebrow')}
      </h2>
      <OverflowMenu subject={tTraining('sessionTodayEyebrow')} items={[{ id: 'other', label: tTraining('sessionOther'), onSelect: onOther, disabled }]} />
    </div>
  );
}

export function TodaySessionCard() {
  const { data, clock } = useAppContainer();
  const navigate = useNavigationStore((s) => s.navigate);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pc = useLayout() === 'pc';
  const synced = useSyncedData(READ_TABLES);
  const day = useLocalDay(clock);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const open = await (await data.repos.workouts()).getOpen();
        const cycle = await loadCurrentCycle(data, localDayOf(clock.nowMs()));
        const program = open === null ? await programDayOf(cycle) : null;
        // MAX-0340 (D-1244, D-1245) : séance effort maximal proposée pendant sa fenêtre ; lecture impossible : la carte d'avant,
        // échec journalisé. Module (et moteur) chargé seulement si l'état du cycle peut ouvrir la fenêtre.
        const maxEffort = open === null && cycle !== null && maxEffortWeek(cycle.record.unlimited, cycle.state) ? await maxEffortOf(cycle.record) : null;
        if (live) setLoad({ status: 'ready', open, program, marker: cycle === null ? null : cycleWeekMarker(cycle.state), maxEffort });
      } catch {
        if (live) setLoad({ status: 'failed' });
      }
    })();
    async function maxEffortOf(record: NonNullable<Awaited<ReturnType<typeof loadCurrentCycle>>>['record']): Promise<MaxEffortSlot | null> {
      try {
        const m = await import('../maxEffort/MaxEffortCard');
        const proposal = await m.loadMaxEffortProposal(data, record, localDayOf(clock.nowMs()));
        return proposal === null ? null : { Card: m.MaxEffortCard, proposal };
      } catch (error) {
        logFailure('training', error);
        return null;
      }
    }
    /** Jour désigné par le cycle actif ; null sans cycle actif, routine illisible ou sans jour garni (carte d'avant). */
    async function programDayOf(cycle: Awaited<ReturnType<typeof loadCurrentCycle>>): Promise<ProgramDay | RestDay | null> {
      if (cycle === null || cycle.state.phase !== 'active') return null;
      const [routine, closed] = await Promise.all([(await data.repos.trainingRoutines()).get(cycle.record.routineId), (await data.repos.workouts()).listClosed(50)]);
      if (routine === null) return null;
      // PROG-04 (D-316) : jour de la semaine s'il est donné ; sinon rotation d'avant (D-243).
      // FIX-PROGRAMME (C-063) : date locale du début de chaque séance close, pour ne pas reproposer la séance du jour déjà faite.
      const dated = closed.map((w) => ({ routineId: w.routineId, routineDayId: w.routineDayId, day: localDayOf(Date.parse(w.startedAt)), maxEffort: w.maxEffort === true }));
      const choice = programDayFor(routine.days, dated, routine.id, localDayOf(clock.nowMs()));
      if (choice === null) return null;
      if (choice.kind === 'rest' || choice.kind === 'done') {
        const next = routine.days.find((d) => d.id === choice.nextDayId);
        return next === undefined ? null : { rest: true, done: choice.kind === 'done', nextName: next.name, nextWeekday: choice.nextWeekday };
      }
      const chosen = routine.days.find((d) => d.id === choice.dayId);
      if (chosen === undefined) return null;
      // ERGO-02 : sur PC le tableau montre tous les exercices ; l'iPhone en garde trois.
      const shown = byPosition(chosen)
        .slice(0, pc ? chosen.exercises.length : SHOWN)
        .map((l) => l.id);
      // Semaine de deload du cycle : la séance lancée depuis la routine du cycle propose le deload par défaut (I3-02), l'aperçu aussi.
      const preview = await import('./todaySessionPreview').then((m) => m.loadTodaySessionPreview(data, chosen, shown, { nowMs: clock.nowMs(), plan: cycle.state.plan, cycle })).catch(() => null);
      // ALLEGER-0330 : Recovery du jour ; lecture impossible, absente, nulle ou au-dessus du seuil : aucune proposition.
      const recovery = await data.repos
        .recovery()
        .then((repo) => repo.getDay(localDayOf(clock.nowMs())))
        .then((d) => d?.summary.recovery ?? null)
        .catch(() => null);
      const restAdvice = restAdvisedBefore(chosen.id, routine.days, dated, routine.id, localDayOf(clock.nowMs())) ? (await import('../../../i18n/maxEffortText')).tMaxEffort('restAdvised') : null;
      return { routineId: routine.id, day: chosen, restAdvice, preview, lightenRecovery: canLighten(recovery, DEFAULT_PROGRESSION_CONFIG) ? recovery : null };
    }
    return () => {
      live = false;
    };
  }, [data, clock, pc, synced, day, attempt]);

  if (load.status === 'failed')
    return (
      <section className="ct-today__card ct-session-card" aria-labelledby="ct-session-card-title">
        <h2 id="ct-session-card-title" className="ct-today__eyebrow ct-section-title">
          {tTraining('sessionEyebrow')}
        </h2>
        <div className="ct-session-card__body" role="alert">
          <p className="ct-today__muted">{tTraining('sessionCardReadError')}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setLoad({ status: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            {tTraining('retry')}
          </Button>
        </div>
      </section>
    );
  if (load.status !== 'ready') return null;
  const { open, program, marker } = load;
  if (open === null && load.maxEffort) {
    const { Card, proposal } = load.maxEffort;
    return (
      <Card
        access={data}
        proposal={proposal}
        pc={pc}
        onStarted={() => navigate({ tab: 'training', screen: 'session' }, true)}
        today={() => localDayOf(clock.nowMs())}
        onChanged={() => setAttempt((n) => n + 1)}
        onOther={() => navigate({ tab: 'training', screen: 'session' })}
      />
    );
  }

  /** TODAY-0321 : « Jeudi — Poussée » devient « Poussée » (le jour est déjà dit par la phrase) ; tout autre nom reste entier. */
  function withoutLeadingDay(name: string, days: readonly string[]): string {
    const lower = name.toLocaleLowerCase('fr');
    for (const d of days) {
      for (const dash of [' — ', ' – ', ' - ']) {
        const prefix = `${d}${dash}`;
        if (d !== '' && lower.startsWith(prefix) && name.length > prefix.length) return name.slice(prefix.length);
      }
    }
    return name;
  }

  if (open === null && program !== null && 'rest' in program) {
    const weekday = tTraining('weekdayNames').split('|')[program.nextWeekday - 1] ?? '';
    return (
      <section className="ct-today__card ct-session-card" aria-labelledby="ct-session-card-title">
        <SessionHead onOther={() => navigate({ tab: 'training', screen: 'session' })} />
        <CycleMarker marker={marker} />
        {/* TODAY-0321 : repos ou séance faite, en une ligne (D-1013). */}
        <EmptyLine>{`${tTraining(program.done ? 'sessionDoneTitle' : 'sessionRestTitle')}${SEP}${tTraining(program.done ? 'sessionDoneToday' : 'sessionRestToday', { weekday, name: withoutLeadingDay(program.nextName, tTraining('weekdayNames').split('|')) })}`}</EmptyLine>
      </section>
    );
  }

  // AUDIT-0.34 (UI-6) : appelé par `confirmLeave` : un travail en cours sous la carte est demandé avant toute écriture.
  async function launch(target: ProgramDay, lighten = false): Promise<void> {
    setBusy(true);
    setFailed(false);
    try {
      await data.transaction(async (repos) => {
        const started = await (await repos.workouts()).start({ source: 'routine', routineId: target.routineId, dayId: target.day.id });
        // ALLEGER-0330 : choix local de cette séance, jamais publié (D-93) ; un échec annule aussi le démarrage.
        if (lighten && target.lightenRecovery !== null) await repos.settings.set('training.redDay', lightenedChoice(started.id, target.lightenRecovery));
      });
      navigate({ tab: 'training', screen: 'session' }, true);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  if (open === null && program !== null && !('rest' in program)) {
    const { day, preview } = program;
    const n = day.exercises.length;
    const more = n - SHOWN;
    // FIX-0323 (BL-236, D-1059) : jour prévu autre qu'aujourd'hui (séance d'un jour passé de l'ancien cycle) : « Prochaine séance : Bas du corps
    // (prévue mardi) » au lieu de « Mardi — Bas du corps » un jeudi. SEMAINE-0330 (BL-245) : « passé » selon le début de semaine réglé.
    const planned = plannedWeekdayNotToday(day, localDayOf(clock.nowMs()), getFirstWeekday());
    const weekdays = tTraining('weekdayNames').split('|');
    const dayTitle = planned === null ? day.name : tTraining('sessionNextPlanned', { name: withoutLeadingDay(day.name, weekdays), weekday: weekdays[planned - 1] ?? '' });
    const loadOf = (id: string, kg: number | null): string | null => (kg === null ? null : formatExerciseLoad(kg, preview?.held.get(id) ?? null));
    const targetOf = (l: RoutineDay['exercises'][number]): string => tTraining(l.repMin === l.repMax ? 'sessionTargetSame' : 'sessionTarget', { sets: l.sets, min: l.repMin, max: l.repMax });
    const meta =
      preview === null
        ? tPlural(tTraining, n, 'sessionTodayMetaOne', 'sessionTodayMeta')
        : tPlural(tTraining, n, 'sessionTodayMetaTimedOne', 'sessionTodayMetaTimed', { min: preview.minutes });
    return (
      <section className="ct-today__card ct-session-card" aria-labelledby="ct-session-card-title">
        <SessionHead disabled={busy} onOther={() => navigate({ tab: 'training', screen: 'session' })} />
        <CycleMarker marker={marker} />
        <div className="ct-session-card__body">
          <div className="ct-session-card__head">
            <p className="ct-session-card__name">{dayTitle}</p>
            <p className="ct-today__muted ct-session-card__meta">{meta}</p>
          </div>
          {program.restAdvice === null ? null : <p className="ct-today__muted">{program.restAdvice}</p>}
          {pc ? (
            <table className="ct-session-card__table" aria-label={tTraining('sessionTodayExercises')}>
              <thead>
                <tr>
                  <th scope="col">{tTraining('sessionTableRank')}</th>
                  <th scope="col">{tTraining('sessionTableExercise')}</th>
                  <th scope="col">{tTraining('sessionTableTarget')}</th>
                  <th scope="col" className="ct-session-card__num">{tTraining('sessionTableLoad')}</th>
                </tr>
              </thead>
              <tbody>
                {byPosition(day).map((line, index) => (
                  <tr key={line.id}>
                    <td className="ct-session-card__rank">{index + 1}</td>
                    <td>{line.exerciseName}</td>
                    <td className="ct-session-card__rank">{targetOf(line)}</td>
                    <td className="ct-session-card__num ct-session-card__load">{loadOf(line.id, preview?.loads.get(line.id) ?? null) ?? <MissingValue reason={tTraining(preview === null || preview.unreadable.has(line.id) ? 'loadUnreadable' : 'loadToEnter')} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
          <ul className="ct-session-card__list" aria-label={tTraining('sessionTodayExercises')}>
            {byPosition(day)
              .slice(0, SHOWN)
              .map((line) => {
                const loadKg = preview?.loads.get(line.id) ?? null;
                return (
                  <li key={line.id} className="ct-session-card__row">
                    <span className="ct-session-card__exercise">{line.exerciseName}</span>
                    {/* TODAY-0321 : la cible de séries s'affiche aussi sur iPhone. */}
                    <span className="ct-today__muted ct-session-card__target">{targetOf(line)}</span>
                    {loadKg === null ? null : <b className="ct-session-card__load">{loadOf(line.id, loadKg)}</b>}
                  </li>
                );
              })}
          </ul>
          )}
          {!pc && more > 0 ? <p className="ct-today__muted ct-session-card__more">{tPlural(tTraining, more, 'sessionTodayMoreOne', 'sessionTodayMore')}</p> : null}
        </div>
        {failed ? (
          <p className="ct-training__error" role="alert">
            {tTraining('sessionStartError')}
          </p>
        ) : null}
        <Button fullWidth disabled={busy} onClick={() => confirmLeave(() => void launch(program))}>
          {pc ? tTraining('sessionEnterHere') : tTraining('sessionLaunch')}
        </Button>
        {program.lightenRecovery === null ? null : (
          <div className="ct-session-card__lighten">
            <Button fullWidth variant="secondary" disabled={busy} onClick={() => confirmLeave(() => void launch(program, true))}>
              {tTraining('sessionLighten')}
            </Button>
            <InfoTip
              subject={tTraining('sessionLighten')}
              text={tTraining('sessionLightenInfo', { score: Math.round(program.lightenRecovery), threshold: DEFAULT_PROGRESSION_CONFIG.lowRecovery, launch: pc ? tTraining('sessionEnterHere') : tTraining('sessionLaunch') })}
            />
          </div>
        )}
      </section>
    );
  }

  if (open !== null && isStaleSession(open, clock.nowMs())) return <StaleSessionBanner workout={open} onDone={() => setAttempt((n) => n + 1)} />;

  const summary = open ? summarizeSets(open.sets) : null;
  return (
    <section className="ct-today__card ct-session-card" aria-labelledby="ct-session-card-title">
      <h2 id="ct-session-card-title" className="ct-today__eyebrow ct-section-title">
        {tTraining(open ? 'sessionOpenEyebrow' : 'sessionEyebrow')}
      </h2>
      <CycleMarker marker={marker} />
      {open && summary ? (
        <div className="ct-session-card__body">
          <p className="ct-session-card__name">{open.name === '' ? tTraining('sessionFree') : open.name}</p>
          {/* ERGO-01 : séries faites sur prévues en chiffre héros, l'unité à part. */}
          <p className="ct-hero">
            <span className="ct-hero__num">{tTraining('sessionSetsHero', { done: summary.validated, planned: summary.planned })}</span>{' '}
            <span className="ct-hero__unit">{tTraining('sessionSetsUnit')}</span>
          </p>
        </div>
      ) : null}
      <Button fullWidth variant={open ? 'primary' : 'secondary'} onClick={() => navigate({ tab: 'training', screen: 'session' })}>
        {tTraining(open ? 'sessionResume' : 'sessionStart')}
      </Button>
    </section>
  );
}
