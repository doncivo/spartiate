import { tPlural } from '../../../i18n/plural';
import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { formatTimerRemaining } from '../../../domain/syntheticTimer';
import {
  REST_CHOICES_SEC,
  circuitsOf,
  groupByExercise,
  isPaused,
  loadFieldOf,
  restAfterCircuitSet,
  restRemainingMs,
  restSecondsFor,
  resumeState,
  summarizeSets,
  type Exercise,
  type ExerciseBlock,
  type SetEntry,
  type WorkoutSet,
  type WorkoutWithSets,
} from '../../../domain/training';
import { positionRanksOfSets } from '../../../domain/training/positionRank';
import { withExcluded } from '../../../domain/training/exclusions';
import { recordsOfSet } from '../../../domain/training/sessionRecords';
import { loadExcludedExercises, writeExcluded } from '../exclusionsStore';
import type { ReadState } from './RetryUnread';
import { moveUnitOrder, sessionUnits, skipUnitOrder, type SessionUnit } from '../../../domain/training/sessionOrder';
import { restoreAnchor } from '../../../domain/training/setRestore';
import { setKindPatch, type SetKindChoice } from '../../../domain/training/failureSet';
import { isMiniSet, isTechniqueLead, lastOfGroup, miniRank, miniSetsOf, techniqueRestSeconds, tracksSides } from '../../../domain/training/setTechnique';
import { barOptions } from '../../../domain/training/plates';
import { warmupExerciseIds } from '../../../domain/training/warmup';
import { loadGrid } from '../../../domain/training/loadGrid';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { RepositoryError } from '../../../db/repositories/common';
import type { ClosedWorkout, WorkoutRepository } from '../../../db/repositories/workoutRepository';
import { logFailure } from '../../../platform/desktop/log';
import type { Haptics } from '../../../platform/haptics';
import type { UndoStack } from '../../app/undo';
import type { SessionGestures } from './sessionGestures';
import { formatExerciseLoad, formatRest, formatSessionClock, tTraining } from '../../../i18n/trainingText';
import { tSession } from '../../../i18n/trainingSessionText';
import { Button, ConfirmDialog } from '../../../ui';
import type { ContextMenuItem } from '../../../ui/ContextMenu';
import { InfoTip } from '../../../ui/InfoTip';
import { OverflowMenu } from '../../../ui/OverflowMenu';
import { tTuning } from '../../../i18n/trainingTuningText';
import { ExerciseList } from '../LibraryView';
import type { TrainingData } from '../trainingState';
import type { RestReport, RestTimerController } from './restTimer';
import type { RedDayState } from './redDayState';
import { SessionStrip } from './SessionStrip';
import { DeclaredFatigueBar } from './DeclaredFatigueBar';
import { parseDeclaredFatigue, type DeclaredFatigue } from '../../../domain/training/declaredFatigue';
import { SetRow } from './SetRow';
import { recordText } from './SummaryFigures';
import { useKeyboardSelect } from './keyboardSelect';
import { heldFor } from '../loadDisplay';
import { todayLocal } from '../../../domain/clock';
import { closeWorkout } from './closeWorkout';
import { isStaleSession, sessionClockMs, staleCloseAt } from '../../../domain/training/staleSession';
import { SEP } from '../../../i18n/units';
import { tMaxEffort } from '../../../i18n/maxEffortText';

/**
 * SHELL-0294b (§ 13.3 b, D-604) : événement du document émis par le répartiteur des actions de notification (`supplementWake.ts`, même nom)
 * quand « +30 s » ou « Passer » a changé le repos. Un événement plutôt qu'un module partagé : le départ ne grossit pas.
 */
const REST_CHANGED_EVENT = 'ct-rest-changed';

/**
 * Écran de séance active (§ 13.2–13.4 ; maquettes iPhone-Seance, PC-Seance ; I1-02). Chaque écriture passe par le repository dans une
 * transaction, puis la séance est relue (la base fait foi). Le repos démarre seul à la validation d'une série hors échauffement ; son temps
 * restant est recalculé depuis la date de fin persistée à chaque seconde d'affichage et à chaque retour au premier plan. I1-03 : « Terminer
 * la séance » clôt la séance d'un bloc (`close` dans une transaction : la séance et toutes ses séries deviennent publiables ensemble), arrête
 * le repos, la notification et la Live Activity, puis passe au résumé. Refus sans série de travail validée ; confirmation si des séries
 * prévues restent à faire ; un double appui ne clôt qu'une fois (et un rejeu côté repository renvoie `alreadyClosed` sans rien écrire).
 */

const SESSION_SETS_ON_ADD = 3;

/** I2-01 (PR 2/2) : prescription et ressenti par exercice, bloc à la demande (moteur, repository et textes chargés avec lui). */
const ExerciseProgression = lazy(() => import('./ExerciseProgression').then((m) => ({ default: m.ExerciseProgression })));
/** I5-02 point 2.2 : bandeau « journée rouge » et Recovery Split, blocs à la demande (lectures, domaine et textes chargés avec eux). */
/** I6-03 : circuits (en-tête d'un groupe, formulaire « Grouper en circuit »), bloc à la demande avec son catalogue de textes. */
const CircuitHeader = lazy(() => import('./CircuitUi').then((m) => ({ default: m.CircuitHeader })));
const CircuitForm = lazy(() => import('./CircuitUi').then((m) => ({ default: m.CircuitForm })));
/** SESS-01a : feuille « Remplacer l'exercice », bloc à la demande (règle de conversion et catalogue chargés avec elle). */
const ReplaceExercise = lazy(() => import('./ReplaceExercise').then((m) => ({ default: m.ReplaceExercise })));
/** SESS-01c : image (bloc des médias), notes et calculateur de disques, à la demande. */
const ExerciseMedia = lazy(() => import('../media/ExerciseMedia'));
const ExerciseNotes = lazy(() => import('./ExerciseExtras').then((m) => ({ default: m.ExerciseNotes })));
/** PLATES-0330 (D-1024) : calculateur de disques, module à part avec son catalogue (aussi ouvert par la proposition et la fiche). */
const PlateCalculator = lazy(() => import('../plates/PlateCalculator').then((m) => ({ default: m.PlateCalculator })));
const RedDayBanner = lazy(() => import('./RecoverySession').then((m) => ({ default: m.RedDayBanner })));
const RecoverySplitView = lazy(() => import('./RecoverySession').then((m) => ({ default: m.RecoverySplitView })));
/** SEANCE-0323 : réglages du moteur de l'exercice, ouverts depuis son menu ⋯ (bloc de la fiche, à la demande). */
const ProgressionTuning = lazy(() => import('../library/ProgressionTuning').then((m) => ({ default: m.ProgressionTuning })));
// COURBE-0330 (D-1025) : courbe de l'exercice, ouverte par le menu « … » de l'exercice ; bloc à la demande avec son catalogue.
const ExerciseCurve = lazy(() => import('../library/ExerciseCurve'));

interface RestView {
  readonly endAt: string;
  /** ERGO-01 : durée totale lancée (prolongations comprises), borne de la barre de progression du repos. */
  readonly seconds: number;
  readonly report: RestReport | null;
}

export interface ActiveSessionProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly workout: WorkoutWithSets;
  readonly restSetting: number | null;
  readonly os: 'ios' | 'other';
  readonly timer: RestTimerController;
  readonly clock: { nowMs(): number };
  readonly haptics: Haptics;
  /** GEST-0303 : pile « Annuler » de l'app (bandeau global) : une série supprimée d'un geste y est rendue. */
  readonly undo: UndoStack;
  readonly onWorkout: (workout: WorkoutWithSets | null) => void;
  readonly onRestSetting: (seconds: number | null) => void;
  /** Séance close (I1-03) : résumé à afficher. */
  readonly onClosed: (closed: ClosedWorkout) => void;
}

/** SESS-01c : charge proposée au calculateur : celle de la série en cours (saisie, sinon cible), sinon la dernière faite. */
const plateStart = (sets: readonly WorkoutSet[]): number | null => {
  const work = sets.filter((s) => s.setKind !== 'warmup');
  const next = work.find((s) => !s.done);
  return next?.loadKg ?? next?.targetLoadKg ?? work.filter((s) => s.done).at(-1)?.loadKg ?? null;
};

const isTimedExercise = (exercise: Exercise | undefined, set: WorkoutSet): boolean => set.setKind === 'timed' || exercise?.metric === 'time';

/** GEST-0303 : écran tactile (doigt) ; sans lui, et hors iPhone, le bloc des gestes n'est jamais chargé. */
const touchCapable = (): boolean =>
  typeof window !== 'undefined' && ((typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0));

export function ActiveSession({ data, access, workout, restSetting, os, timer, clock, haptics, undo, onWorkout, onRestSetting, onClosed }: ActiveSessionProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [grouping, setGrouping] = useState(false);
  /** SEANCE-0292b (§ 17.1 a) : records établis par la dernière série validée (texte dit en séance), null : aucun. */
  const [liveRecord, setLiveRecord] = useState<string | null>(null);
  /** Relecture E : jeton de la dernière validation ; une lecture de records plus ancienne (réponse tardive) est ignorée. */
  const recordToken = useRef(0);
  // SEANCE-0292 (C-080) : repos par défaut parcouru au clavier écrit une fois (Entrée ou sortie du champ).
  const restSelect = useKeyboardSelect(restSetting === null ? '' : String(restSetting), (v) => onRestSetting(v === '' ? null : Number(v)));
  /** SESS-01a : exercice en cours de remplacement (feuille ouverte). */
  const [replacing, setReplacing] = useState<string | null>(null);
  /** SESS-01d : fatigue déclarée pour CETTE séance (réglage local), lue au montage ; illisible : aucune. */
  const [fatigueOf, setFatigueOf] = useState<{ readonly workoutId: string; readonly level: DeclaredFatigue | null } | null>(null);
  const declaredFatigue = fatigueOf !== null && fatigueOf.workoutId === workout.id ? fatigueOf.level : null;
  useEffect(() => {
    let alive = true;
    access.repos.settings.get('training.declaredFatigue').then(
      (raw) => {
        if (alive) setFatigueOf({ workoutId: workout.id, level: parseDeclaredFatigue(raw, workout.id) });
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [access, workout.id]);
  async function declareFatigue(level: DeclaredFatigue | null): Promise<void> {
    setError(null);
    try {
      await access.repos.settings.set('training.declaredFatigue', { v: 1, workoutId: workout.id, level });
      if (live.current) setFatigueOf({ workoutId: workout.id, level });
    } catch {
      if (live.current) setError(tSession('fatigueError'));
    }
  }
  /** SESS-01c : exercice dont le calculateur de disques est ouvert. */
  const [platesFor, setPlatesFor] = useState<string | null>(null);
  // PLATES-0330 : charge touchée sur la série en cours (null : charge de la série en cours lue à l'ouverture) et rang d'ouverture (remonte le calculateur).
  const [platesKg, setPlatesKg] = useState<{ readonly kg: number | null; readonly n: number }>({ kg: null, n: 0 });
  /** SEANCE-0323 : exercice dont les réglages du moteur sont ouverts (menu ⋯). */
  const [tuningFor, setTuningFor] = useState<string | null>(null);
  const [curveFor, setCurveFor] = useState<string | null>(null);
  /**
   * SEANCE-0323 (LOT 5) : exercices ouverts ou repliés à la main ; sans choix, seul l'exercice en cours (unité de la prochaine série) est
   * ouvert. Un exercice replié reste MONTÉ (attribut `hidden`) : saisies, brouillons et proposition ne se perdent jamais au repli.
   */
  const [openOverride, setOpenOverride] = useState<Readonly<Record<string, boolean>>>({});
  /** Bloc vers lequel l'écran défile après l'ouverture automatique de l'exercice suivant. */
  const scrollTo = useRef<string | null>(null);
  /** SESS-01b : exercices écartés (« ne plus proposer »), table publiée relue au montage (SYNC-0291, D-447) ; illisible : aucun, dit au remplacement (SF-1). */
  const [excludedIds, setExcludedIds] = useState<readonly string[]>([]);
  const [excludedRead, setExcludedRead] = useState<ReadState>('ok');
  const [excludedAttempt, setExcludedAttempt] = useState(0);
  const excluded = useMemo(() => new Set(excludedIds), [excludedIds]);
  useEffect(() => {
    let alive = true;
    loadExcludedExercises(access.repos).then(
      (ids) => {
        if (!alive) return;
        setExcludedIds(ids);
        setExcludedRead('ok');
      },
      () => {
        if (alive) setExcludedRead('unread');
      },
    );
    return () => {
      alive = false;
    };
  }, [access, excludedAttempt]);
  const [confirm, setConfirm] = useState<
    | { readonly kind: 'abandon' }
    | { readonly kind: 'finish'; readonly pending: number }
    | { readonly kind: 'exercise'; readonly block: ExerciseBlock }
    | { readonly kind: 'exclude'; readonly block: ExerciseBlock }
    | null
  >(null);
  const [rest, setRest] = useState<RestView | null>(null);
  const [restDone, setRestDone] = useState(false);
  const [now, setNow] = useState(() => clock.nowMs());
  /** GEST-0303 : gestes iPhone (bloc à la demande, chargé sur écran tactile seulement) ; null : aucun geste. */
  const [gestures, setGestures] = useState<SessionGestures | null>(null);
  const [gestureRoot, setGestureRoot] = useState<HTMLDivElement | null>(null);
  /** GEST-0303 : unité soulevée par un appui long ; dernière place annoncée ; bouton à refocaliser après un déplacement. */
  const [lifted, setLifted] = useState<string | null>(null);
  const [moveStatus, setMoveStatus] = useState<string | null>(null);
  const pendingMoveFocus = useRef<{ readonly exerciseId: string; readonly dir: 'up' | 'down' | 'head' } | null>(null);
  const live = useRef(true);
  // Garde du double appui : un second « Terminer » arrivé avant le nouveau rendu ne relance pas la clôture.
  const closing = useRef(false);
  /** AUDIT-0.34 (UI-2) : écritures de brouillons en cours (chacune dit son échec, aucune ne rejette). */
  const draftWrites = useRef<Promise<unknown>>(Promise.resolve());
  const pickerHeading = useRef<HTMLHeadingElement>(null);
  /**
   * I5-02 point 2.2 : journée rouge de cette séance, lue au lancement (et à la reprise) ; null pendant la lecture : la proposition attend,
   * jamais une valeur montrée puis changée sans geste. Lecture impossible : aucune offre, aucune modulation.
   */
  const [redDayOf, setRedDayOf] = useState<{ readonly workoutId: string; readonly state: RedDayState } | null>(null);
  const redDay = redDayOf !== null && redDayOf.workoutId === workout.id ? redDayOf.state : null;
  const setRedDay = useCallback((state: RedDayState) => setRedDayOf({ workoutId: workout.id, state }), [workout.id]);
  useEffect(() => {
    let alive = true;
    import('./redDayState')
      .then((m) => m.loadRedDay(access, { id: workout.id, startedAt: workout.startedAt }).catch(() => m.NO_RED_DAY))
      .then(
        (state) => {
          if (alive) setRedDay(state);
        },
        () => {
          if (alive) setRedDay({ recovery: null, offer: false, choice: null, snapshot: null });
        },
      );
    return () => {
      alive = false;
    };
  }, [access, workout.id, workout.startedAt, setRedDay]);

  const exerciseOf = useCallback(
    (id: string): Exercise | undefined => data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id),
    [data],
  );

  // ---------------------------------------------------------------------------------------------------------------------------------
  // Repos : date de fin persistée, relue au montage, à chaque seconde d'affichage et au retour au premier plan.
  // ---------------------------------------------------------------------------------------------------------------------------------
  const resume = useCallback(async () => {
    try {
      const result = await timer.resume();
      if (!live.current) return;
      setNow(clock.nowMs());
      if (result.phase === 'running') {
        setRest({ endAt: result.endAt, seconds: result.seconds, report: result });
      } else {
        setRest(null);
        if (result.phase === 'finished') {
          setRestDone(true);
          haptics.notification('warning');
        }
      }
    } catch {
      if (live.current) setError(tTraining('restError'));
    }
  }, [timer, clock, haptics]);

  useEffect(() => {
    live.current = true;
    const first = setTimeout(() => void resume(), 0);
    const onVisible = (): void => {
      if (document.visibilityState !== 'hidden') void resume();
    };
    document.addEventListener('visibilitychange', onVisible);
    // SHELL-0294b (§ 13.3 b) : « +30 s » ou « Passer » de la notification de fin de repos : l'échéance persistée est relue aussitôt.
    const onRestChanged = (): void => void resume();
    document.addEventListener(REST_CHANGED_EVENT, onRestChanged);
    return () => {
      live.current = false;
      clearTimeout(first);
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener(REST_CHANGED_EVENT, onRestChanged);
    };
  }, [resume]);

  // Horloge d'AFFICHAGE (chrono et repos) : elle ne fait que redessiner ; les valeurs viennent des dates persistées.
  useEffect(() => {
    const id = setInterval(() => {
      const current = clock.nowMs();
      setNow(current);
      if (rest !== null && restRemainingMs(rest.endAt, current) === 0) void resume();
    }, 1000);
    return () => clearInterval(id);
  }, [clock, rest, resume]);

  useEffect(() => {
    if (picking) pickerHeading.current?.focus();
  }, [picking]);

  // ---------------------------------------------------------------------------------------------------------------------------------
  // Écritures
  // ---------------------------------------------------------------------------------------------------------------------------------
  async function write(work: (repo: WorkoutRepository) => Promise<unknown>, failure: string = tTraining('sessionWriteError')): Promise<boolean> {
    setError(null);
    setBusy(true);
    try {
      await access.transaction(async (repos) => {
        await work(await repos.workouts());
      });
      const fresh = await (await access.repos.workouts()).get(workout.id);
      if (live.current) onWorkout(fresh);
      return true;
    } catch {
      if (live.current) setError(failure);
      return false;
    } finally {
      if (live.current) setBusy(false);
    }
  }

  /** Relit la séance après une écriture faite par un bloc de l'exercice (prescription acceptée, ressenti). */
  const reload = useCallback(async (): Promise<void> => {
    const fresh = await (await access.repos.workouts()).get(workout.id);
    if (live.current) onWorkout(fresh);
  }, [access, workout.id, onWorkout]);

  /**
   * SEANCE-0292 (C-078, D-521) : saisie d'une série à faire gardée en base sans redessiner la séance (la série reste à faire ; la séance
   * ouverte n'est pas publiée). Échec : message visible, la saisie reste à l'écran.
   */
  function saveDraft(setId: string, patch: Partial<SetEntry>): void {
    const save = async (): Promise<void> => {
      try {
        await (await access.repos.workouts()).updateSet(setId, patch);
      } catch {
        if (live.current) setError(tTraining('sessionDraftError'));
      }
    };
    draftWrites.current = Promise.all([draftWrites.current, save()]);
  }

  /**
   * AUDIT-0.34 (UI-2) : le choix d'un exercice démonte les séries, qui gardent leur saisie en base ; la séance est relue, ces écritures finies,
   * séries bloquées (`busy`) le temps de la lecture : l'ancienne valeur ne peut pas être validée. Relecture impossible : dit à l'écran.
   */
  async function reloadDrafts(): Promise<void> {
    setBusy(true);
    try {
      await draftWrites.current;
      await reload();
    } catch {
      if (live.current) setError(tTraining('sessionReloadError'));
    } finally {
      if (live.current) setBusy(false);
    }
  }
  function closePicker(): void {
    setPicking(false);
    setReplacing(null);
    void reloadDrafts();
  }

  async function startRest(seconds: number, label?: string): Promise<void> {
    try {
      const report = await timer.start(seconds, label);
      if (!live.current) return;
      setNow(clock.nowMs());
      setRestDone(false);
      setRest({ endAt: report.endAt, seconds: report.seconds, report });
    } catch {
      if (live.current) setError(tTraining('restError'));
    }
  }

  /**
   * § 17.1 a (D-540) : records de la série validée (mêmes règles que le résumé, contre les séances closes), dits dans l'écran et marqués par
   * un retour haptique appuyé ; sur le PC aussi (texte seul) ; aucune notification système. Lecture impossible : rien n'est dit (le résumé
   * de fin les donnera).
   */
  async function announceRecords(set: WorkoutSet): Promise<void> {
    recordToken.current += 1;
    const token = recordToken.current;
    try {
      const summary = await (await access.repos.workouts()).summary(workout.id);
      const records = recordsOfSet(summary.records, set.id);
      if (!live.current || token !== recordToken.current) return;
      if (records.length === 0) {
        setLiveRecord(null);
        return;
      }
      const held = heldFor(exerciseOf(set.exerciseId), data.active);
      setLiveRecord(records.map((r) => tSession('liveRecord', { name: r.exerciseName, text: recordText(r, held) })).join(' '));
      haptics.impact('heavy');
    } catch (error) {
      logFailure('training', error);
    }
  }

  async function validate(set: WorkoutSet, entry: SetEntry): Promise<void> {
    const exercise = exerciseOf(set.exerciseId);
    const timed = isTimedExercise(exercise, set);
    const ok = await write(async (repo) => {
      // Exercice chronométré démarré en série de travail (routine) : la série est enregistrée comme chronométrée.
      if (timed && set.setKind === 'work') await repo.updateSet(set.id, { setKind: 'timed' });
      await repo.validateSet(set.id, entry);
    });
    if (!ok) return;
    haptics.notification('success');
    void announceRecords(set);
    // I6-03 : dans un groupe, repos entre exercices (nul = aucun) puis repos de fin de tour (cible des séries) ; hors groupe, repos de l'exercice.
    const inCircuit = restAfterCircuitSet(workout.sets, set.id);
    // MYO-0340 (D-1217) : après l'activation et entre deux mini-séries, repos court (20 s, myo-reps comme rest-pause, D-1347) ; après la dernière, repos normal.
    const seconds = inCircuit?.phase === 'between' ? inCircuit.seconds : (techniqueRestSeconds(workout.sets, set.id) ?? restSecondsFor(set, restSetting, exercise?.defaultRestSec ?? null));
    if (seconds === null) return;
    // SESS-01f : la Live Activity annonce la série suivante (exercice et charge saisie ou cible), relue en base après la validation.
    let label: string | undefined;
    if (os === 'ios') {
      try {
        const fresh = await (await access.repos.workouts()).get(workout.id);
        const nextId = fresh === null ? null : (resumeState(fresh, clock.nowMs())?.nextSetId ?? null);
        const next = fresh?.sets.find((s) => s.id === nextId);
        if (next !== undefined) {
          const kg = next.loadKg ?? next.targetLoadKg;
          const held = heldFor(exerciseOf(next.exerciseId), data.active);
          label =
            kg === null
              ? tSession('restLiveNextNoLoad', { rest: tTraining('restLiveLabel'), name: next.exerciseName })
              : tSession('restLiveNext', { rest: tTraining('restLiveLabel'), name: next.exerciseName, load: formatExerciseLoad(kg, held) });
        }
      } catch {
        // Lecture impossible : libellé par défaut (« Repos »), le repos démarre quand même.
      }
    }
    await startRest(seconds, label);
  }

  async function addExercise(exercise: Exercise): Promise<void> {
    setPicking(false);
    const [min, max] = exercise.defaultRepRange;
    const added = await write(async (repo) => {
      const next = await repo.addExercise(workout.id, {
        exerciseId: exercise.id,
        exerciseName: exercise.nameFr,
        sets: SESSION_SETS_ON_ADD,
        targetRepsMin: min,
        targetRepsMax: max,
        targetRestSec: null,
      });
      if (exercise.metric === 'time') for (const s of next.sets.filter((x) => x.exerciseId === exercise.id)) await repo.updateSet(s.id, { setKind: 'timed' });
    }, tTraining(workout.sets.some((s) => s.exerciseId === exercise.id) ? 'sessionExerciseExists' : 'sessionWriteError'));
    if (!added) await reloadDrafts();
  }

  async function abandon(): Promise<void> {
    setConfirm(null);
    setBusy(true);
    try {
      await access.transaction(async (repos) => (await repos.workouts()).discard(workout.id));
      await timer.stop().catch(() => undefined);
      if (live.current) onWorkout(null);
    } catch {
      if (live.current) {
        setError(tTraining('sessionWriteError'));
        setBusy(false);
      }
    }
  }

  /** « Terminer la séance » : refus sans série de travail validée, confirmation si des séries prévues restent à faire. */
  function askFinish(): void {
    setError(null);
    const current = workout.sets.filter((s) => s.deletedAt === null);
    if (!current.some((s) => s.done && s.setKind !== 'warmup')) {
      setError(tTraining('sessionFinishNone'));
      return;
    }
    const pending = current.filter((s) => !s.done).length;
    if (pending > 0) setConfirm({ kind: 'finish', pending });
    else void finish();
  }

  async function finish(): Promise<void> {
    setConfirm(null);
    if (closing.current) return;
    closing.current = true;
    setError(null);
    setBusy(true);
    try {
      // FIX-0320a : séance restée ouverte (D-1014) close à l'heure de sa dernière activité, pas à l'heure du geste.
      const endedAt = isStaleSession(workout, clock.nowMs()) ? staleCloseAt(workout) : null;
      const closed = await closeWorkout(access, workout.id, endedAt === null ? undefined : { endedAt });
      // Séance close (repos effacé en base) : minuteur, notification et Live Activity s'arrêtent ; un échec ici ne la rouvre pas.
      await timer.stop().catch(() => undefined);
      haptics.notification('success');
      if (live.current) onClosed(closed);
    } catch (e) {
      closing.current = false;
      if (live.current) {
        setError(tTraining(e instanceof RepositoryError && e.code === 'invalid' ? 'sessionFinishNone' : 'sessionFinishError'));
        setBusy(false);
      }
    }
  }

  /**
   * SESS-0302 (BL-110, D-658, § 13.2) : « Pause » / « Reprendre ». La pause est écrite en base (instant persisté, jamais un compteur) et annule le repos
   * en cours dans la même écriture ; minuteur, notification et Live Activity s'arrêtent. La reprise ajoute la pause au cumul ; aucun repos n'est relancé.
   */
  async function togglePause(): Promise<void> {
    const pausing = !paused;
    const ok = await write((repo) => (pausing ? repo.pauseWorkout(workout.id) : repo.resumeWorkout(workout.id)), tSession('pauseError'));
    if (!live.current) return;
    setNow(clock.nowMs());
    if (!ok || !pausing) return;
    setRest(null);
    setRestDone(false);
    await timer.stop().catch(() => undefined);
  }

  async function extendRest(): Promise<void> {
    try {
      const report = await timer.extend();
      if (!live.current) return;
      setNow(clock.nowMs());
      setRest({ endAt: report.endAt, seconds: report.seconds, report });
    } catch {
      if (live.current) setError(tTraining('restError'));
    }
  }

  async function skipRest(): Promise<void> {
    try {
      await timer.skip();
      if (live.current) setRest(null);
    } catch {
      if (live.current) setError(tTraining('restError'));
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------
  // Rendu
  // ---------------------------------------------------------------------------------------------------------------------------------
  const blocks = groupByExercise(workout.sets);
  // I2-03 (§ 13.8) : rampe d'échauffement pour le premier exercice composé de chaque pattern, dans l'ordre de la séance.
  // REV-01 constat 6 : rang de position de chaque exercice parmi ceux du même muscle principal (§ 11.3).
  const musclesOf = (id: string) => exerciseOf(id)?.muscles ?? [];
  const muscleNameOf = (id: string): string => data.content.muscles.find((m) => m.id === id)?.nameFr ?? id;
  const positionRankOf = positionRanksOfSets(workout.sets, musclesOf);
  const circuits = circuitsOf(workout.sets);
  const freeExercises = blocks.filter((b) => b.sets.every((x) => !x.circuitId)).length;
  const warmupIds = warmupExerciseIds(blocks.map((b) => ({ exerciseId: b.exerciseId, exercise: exerciseOf(b.exerciseId) })));
  const summary = summarizeSets(workout.sets);
  const remaining = rest ? restRemainingMs(rest.endAt, now) : 0;
  // ERGO-01 : repos en barre de progression (secondes écoulées sur la durée lancée), recalculé depuis la date de fin persistée.
  const restElapsed = rest ? Math.min(rest.seconds, Math.max(0, rest.seconds - Math.ceil(remaining / 1000))) : 0;
  const startedMs = Date.parse(workout.startedAt);
  // SESS-0302 : chrono = durée effective (pauses retirées), figé pendant une pause ; saisie des séries suspendue pendant la pause.
  const paused = isPaused(workout);
  const locked = busy || paused;
  // ERGO-01 (Seance-apres.dc.html) : la série en cours est la prochaine série de la séance (ordre des positions, séries alternées d'un circuit
  // comprises : règle `resumeState`, § 13.7) ; elle est le bloc central.
  const currentSetId = resumeState(workout, now)?.nextSetId ?? null;
  const currentBlock = blocks.findIndex((b) => b.sets.some((s) => s.id === currentSetId));
  // SESS-01b : vignettes (un exercice libre ou un groupe par unité), « Sauter » sur l'exercice en cours.
  const units = sessionUnits(workout.sets);
  const currentUnit = units.find((u) => currentSetId !== null && u.setIds.includes(currentSetId))?.key ?? null;
  const nameOfUnit = (unit: SessionUnit): string => unit.exerciseIds.map((id) => blocks.find((b) => b.exerciseId === id)?.exerciseName ?? id).join(tSession('stripJoin'));
  // SEANCE-0323 : dernière série d'un exercice validée = l'unité en cours change ; l'exercice terminé se replie, le suivant s'ouvre (les
  // choix manuels de ces deux unités sont oubliés) et l'écran défile jusqu'à lui.
  const currentIds = units.find((x) => x.key === currentUnit)?.exerciseIds ?? [];
  const [follow, setFollow] = useState<{ readonly key: string | null; readonly ids: readonly string[] }>({ key: currentUnit, ids: currentIds });
  if (follow.key !== currentUnit) {
    const drop = new Set([...follow.ids, ...currentIds]);
    setFollow({ key: currentUnit, ids: currentIds });
    setOpenOverride((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !drop.has(id))));
    if (currentUnit !== null && follow.key !== null) scrollTo.current = currentIds[0] ?? null;
  }
  useEffect(() => {
    const id = scrollTo.current;
    if (id === null) return;
    scrollTo.current = null;
    document.getElementById(`ct-session-block-${id}`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [currentUnit]);
  const isOpen = (exerciseId: string): boolean => openOverride[exerciseId] ?? currentIds.includes(exerciseId);
  const setOpen = (ids: readonly string[], open: boolean): void => setOpenOverride((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, open])) }));
  const showUnit = (unit: SessionUnit): void => {
    setOpen(unit.exerciseIds, true);
    const first = unit.exerciseIds[0];
    const region = first === undefined ? null : document.getElementById(`ct-session-block-${first}`);
    region?.scrollIntoView?.({ block: 'start' });
    region?.focus();
  };
  const reorder = (order: string[] | null): void => {
    if (order !== null) void write((repo) => repo.reorderSets(workout.id, order));
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // GEST-0303 (BL-169, D-653, § 18.1, § 18.6) : série glissée vers la gauche = supprimée (avec « Annuler ») ; appui long sur un exercice =
  // réordonner ; « Monter » / « Descendre » en alternative accessible. Gestes suspendus pendant la pause et pendant une écriture.
  // ---------------------------------------------------------------------------------------------------------------------------------
  /**
   * Place l'unité `key` à `toIndex`, écrit l'ordre et l'annonce (région vidée avant : une annonce identique est relue) ; `focus` : bouton
   * (« Monter » / « Descendre ») ou tête de l'exercice déplacé (appui long), refocalisé une fois l'ordre relu.
   */
  async function moveUnit(key: string, toIndex: number, focus: 'up' | 'down' | 'head'): Promise<void> {
    const unit = units.find((x) => x.key === key);
    const order = moveUnitOrder(workout.sets, key, toIndex);
    if (unit === undefined || order === null) return;
    const to = Math.max(0, Math.min(units.length - 1, toIndex));
    setMoveStatus(null);
    pendingMoveFocus.current = { exerciseId: unit.exerciseIds[0] ?? '', dir: focus };
    const ok = await write((repo) => repo.reorderSets(workout.id, order));
    if (!ok) pendingMoveFocus.current = null;
    if (ok && live.current) setMoveStatus(tSession('reorderDone', { name: nameOfUnit(unit), n: to + 1, total: units.length }));
  }
  /** Série glissée : saisie pas encore gardée écrite puis série supprimée, d'une transaction ; « Annuler » la remet à sa place. */
  async function swipeRemove(set: WorkoutSet, title: string, patch: Partial<SetEntry> | null): Promise<void> {
    // Relecture : repère relevé dans l'unité de la série (voisine vivante), pas un index global que d'autres changements rendraient faux.
    const anchor = restoreAnchor(workout.sets, set.id);
    if (anchor === null) return;
    const ok = await write(async (repo) => {
      if (patch !== null) await repo.updateSet(set.id, patch);
      await repo.removeSet(set.id);
    });
    if (!ok) return;
    undo.push({
      kind: 'delete',
      count: 1,
      labelParams: { title },
      undo: async () => {
        try {
          await access.transaction(async (repos) => {
            await (await repos.workouts()).restoreSet(set.id, anchor);
          });
        } catch (e) {
          if (!(e instanceof RepositoryError)) throw e;
          // Rien n'est écrit ; la cause est dite : séance close (série effacée à la clôture), en pause, ou changée (voisine, groupe, exercice).
          const now = await (await access.repos.workouts()).get(workout.id).catch(() => null);
          const key = now === null || now.endedAt !== null ? 'undoStaleSetClosed' : isPaused(now) ? 'undoStaleSetPaused' : 'undoStaleSet';
          return { status: 'stale', message: tSession(key) };
        }
        const fresh = await (await access.repos.workouts()).get(workout.id);
        if (live.current && fresh !== null) onWorkout(fresh);
        return 'undone';
      },
    });
  }
  const gestureState = useRef({ locked, move: moveUnit });
  useEffect(() => {
    gestureState.current = { locked, move: moveUnit };
  });
  useEffect(() => {
    if (os !== 'ios' && !touchCapable()) return undefined;
    let alive = true;
    import('./sessionGestures').then(
      (m) => {
        if (alive) setGestures(m.sessionGestures);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [os]);
  useEffect(() => {
    if (gestures === null || gestureRoot === null) return undefined;
    return gestures.attachLongPressReorder(gestureRoot, {
      enabled: () => !gestureState.current.locked,
      onLift: (key) => {
        setLifted(key);
        haptics.impact('medium');
      },
      onDrop: (key, to) => {
        setLifted(null);
        void gestureState.current.move(key, to, 'head');
      },
      onCancel: () => setLifted(null),
    });
  }, [gestures, gestureRoot, haptics]);
  useEffect(() => {
    const wanted = pendingMoveFocus.current;
    if (wanted === null) return;
    pendingMoveFocus.current = null;
    const block = document.getElementById(`ct-session-block-${wanted.exerciseId}`);
    if (wanted.dir === 'head') {
      block?.querySelector<HTMLElement>('.ct-session__block-title')?.focus();
      return;
    }
    // SEANCE-0323 : « Monter » / « Descendre » sont dans le menu ⋯ de l'exercice ; le focus revient à ce bouton, sur l'exercice déplacé.
    block?.querySelector<HTMLElement>('.ct-overflow__button')?.focus();
  }, [workout]);
  const liftedUnit = lifted === null ? undefined : units.find((x) => x.key === lifted);
  async function exclude(block: ExerciseBlock): Promise<void> {
    setConfirm(null);
    const next = withExcluded(excludedIds, block.exerciseId, true);
    const ok = await write(async (repo) => {
      await repo.removeExercise(workout.id, block.exerciseId);
    });
    if (!ok) return;
    try {
      await writeExcluded(access.repos, block.exerciseId, true);
      if (live.current) setExcludedIds(next.ids);
    } catch {
      if (live.current) setError(tSession('excludeError'));
    }
  }

  const replacingBlock = replacing === null ? undefined : blocks.find((b) => b.exerciseId === replacing);
  if (replacingBlock !== undefined) {
    return (
      <Suspense fallback={null}>
        <ReplaceExercise
          data={data}
          access={access}
          workout={workout}
          block={replacingBlock}
          excluded={excluded}
          excludedRead={excludedRead}
          onRetryExcluded={() => {
            setExcludedRead('retrying');
            setExcludedAttempt((n) => n + 1);
          }}
          onRestore={async (id) => {
            const next = withExcluded(excludedIds, id, false);
            await writeExcluded(access.repos, id, false);
            if (live.current) setExcludedIds(next.ids);
          }}
          onCancel={closePicker}
          onDone={() => {
            setReplacing(null);
            void reload().catch(() => {
              if (live.current) setError(tTraining('sessionWriteError'));
            });
          }}
        />
      </Suspense>
    );
  }

  if (picking) {
    const onKey = (event: KeyboardEvent<HTMLElement>): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closePicker();
      }
    };
    return (
      <section className="ct-training__picker" role="region" aria-label={tTraining('sessionPickerTitle')} onKeyDown={onKey}>
        <button type="button" className="ct-training__back" onClick={closePicker}>
          <span>{tTraining('cancel')}</span>
        </button>
        <h2 ref={pickerHeading} tabIndex={-1} className="ct-training__heading">
          {tTraining('sessionPickerTitle')}
        </h2>
        <InfoTip subject={tTraining('sessionPickerTitle')} text={tTraining('pickerHint')} />
        <ExerciseList data={data} mode="picker" onSelect={(exercise) => void addExercise(exercise)} />
      </section>
    );
  }

  return (
    <div className="ct-session__active" ref={setGestureRoot} data-gestures={gestures === null ? undefined : 'on'}>
      <header className="ct-session__head">
        <div>
          <h2 className="ct-session__title">{workout.name === '' ? tTraining('sessionFree') : workout.name}</h2>
          {/* MAX-0340 (D-1250) : séance effort maximal marquée ; la consigne est sur la ligne de la série au maximum (Q-230 B, D-1417). */}
          {workout.maxEffort === true ? <p className="ct-session__muted">{tMaxEffort('marker')}</p> : null}
          <p className="ct-session__muted ct-session__num">
            <span role="timer" aria-live="off" aria-label={tTraining('sessionElapsed')}>
              {formatSessionClock(sessionClockMs(workout, now))}
            </span>
            {SEP}
            <span>{tTraining('sessionSummary', { done: summary.validated, planned: summary.planned })}</span>
          </p>
          {currentBlock >= 0 ? <p className="ct-session__muted ct-session__num">{tTraining('sessionExercisePosition', { n: currentBlock + 1, total: blocks.length })}</p> : null}
          <div className="ct-session__pause">
            <Button variant="secondary" disabled={busy} onClick={() => void togglePause()}>
              {tSession(paused ? 'pauseResume' : 'pause')}
            </Button>
            {/* Région d'annonce toujours présente (vide hors pause) : seul « En pause » y est injecté, l'aide reste hors annonce. */}
            <p className="ct-session__paused" role="status">
              {paused ? <strong>{tSession('paused')}</strong> : null}
            </p>
            {paused ? <InfoTip subject={tSession('paused')} text={tSession('pausedHint')} /> : null}
          </div>
        </div>
        <div className="ct-session__field ct-session__field--rest">
          <label className="ct-training__label" htmlFor="ct-session-rest">
            {tTraining('restDefault')}
          </label>
          <select
            id="ct-session-rest"
            className="ct-session__input"
            value={restSelect.value}
            onKeyDown={restSelect.onKeyDown}
            onChange={restSelect.onChange}
            onBlur={restSelect.onBlur}
          >
            <option value="">{tTraining('restDefaultExercise')}</option>
            {REST_CHOICES_SEC.map((s) => (
              <option key={s} value={String(s)}>
                {formatRest(s)}
              </option>
            ))}
          </select>
          <InfoTip subject={tTraining('restDefault')} text={tTraining('restDefaultHint')} />
        </div>
      </header>

      {/* MAX-0340 (D-1249) : une séance effort maximal n'est jamais modifiée par la fatigue déclarée ni la journée rouge : réglages sans effet, non montrés. */}
      {workout.maxEffort === true ? null : <DeclaredFatigueBar level={declaredFatigue} busy={busy} onChange={(level) => void declareFatigue(level)} />}

      <p className="ct-session__record ct-session__num" role="status">
        {liveRecord}
      </p>

      {error && (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}

      {redDay !== null && redDay.offer && workout.maxEffort !== true && (
        <Suspense fallback={null}>
          <RedDayBanner access={access} workoutId={workout.id} state={redDay} onState={setRedDay} />
        </Suspense>
      )}
      {blocks.length > 0 && (
        <Suspense fallback={null}>
          <RecoverySplitView access={access} atMs={startedMs} exercises={blocks.map((b) => ({ muscles: musclesOf(b.exerciseId) }))} muscleName={muscleNameOf} />
        </Suspense>
      )}

      <SessionStrip os={os} units={units} nameOf={nameOfUnit} currentKey={currentUnit} busy={locked} onMove={(key, to) => reorder(moveUnitOrder(workout.sets, key, to))} onShow={showUnit} />
      {/* GEST-0303 : région d'annonce toujours présente : exercice soulevé, puis nouvelle place (appui long ou « Monter » / « Descendre »). */}
      <p className="ct-session__hint ct-session__move-status" role="status">
        {liftedUnit === undefined ? moveStatus : tSession('reorderLifted', { name: nameOfUnit(liftedUnit) })}
      </p>

      {blocks.length === 0 && <p className="ct-session__muted">{tTraining('sessionNoExercise')}</p>}

      {blocks.map((block, blockIndex) => {
        const exercise = exerciseOf(block.exerciseId);
        // Repos affiché : celui de la première série de travail (une rampe d'échauffement n'a pas de repos programmé).
        const first = block.sets.find((s) => s.setKind !== 'warmup') ?? block.sets[0];
        const restSec = first ? restSecondsFor({ setKind: 'work', targetRestSec: first.targetRestSec }, restSetting, exercise?.defaultRestSec ?? null) : null;
        // AUDIT-0.34 SI-6 : comptées comme la liste les numérote (échauffement et mini-séries à part).
        const work = block.sets.filter((s) => s.setKind !== 'warmup' && !isMiniSet(s)).length;
        // ERGO-01b P3 : cran du « − / + » = charges disponibles avec le profil de matériel actif.
        const loads = loadGrid(exercise?.equipment ?? [], data.active)?.loads ?? null;
        // ERGO-02 (D-261) : charge de deux haltères affichée « 2 × 26 kg » (cible, dernière fois, série faite, libellé du « − / + »).
        const held = heldFor(exercise, data.active);
        let rank = 0;
        // Q-230 B (D-1417) : série au maximum : première série de travail de l'exercice, celle que le recalage lit (estimate1rm.ts).
        // D-1435 : exercices prévus par le test seulement ; un exercice ajouté se fait comme en séance ordinaire (proposition, aucune consigne).
        const tested = workout.maxEffort === true && workout.maxEffortExercises?.includes(block.exerciseId) === true;
        const amrapId = tested ? block.sets.find((s) => s.setKind === 'work' && !isMiniSet(s))?.id : undefined;
        const circuit = circuits.find((c) => c.exerciseIds[0] === block.exerciseId);
        // GEST-0303 : unité de l'exercice (exercice libre ou groupe) ; « Monter » / « Descendre » sur le premier exercice de l'unité.
        const unitIndex = units.findIndex((x) => x.exerciseIds.includes(block.exerciseId));
        const unit = units[unitIndex];
        const movable = unit !== undefined && units.length > 1 && unit.exerciseIds[0] === block.exerciseId;
        // SEANCE-0323 : exercice ouvert (en cours ou ouvert au toucher) ou replié en une ligne ; terminé : « 4 séries · 50 kg · fait ✓ ».
        const open = isOpen(block.exerciseId);
        const bodyId = `ct-session-body-${block.exerciseId}`;
        const todo = block.sets.some((s) => !s.done);
        const doneWork = block.sets.filter((s) => s.done && s.setKind !== 'warmup' && !isMiniSet(s));
        const doneSets = tPlural(tSession, doneWork.length, 'blockSetsOne', 'blockSets');
        const topLoad = doneWork.reduce<number | null>((max, s) => (s.loadKg === null ? max : max === null ? s.loadKg : Math.max(max, s.loadKg)), null);
        // 0.2.3 : un repos nul ou absent n'affiche plus « repos 0 s ».
        const meta = !restSec ? tPlural(tTraining, work, 'sessionExerciseMetaNoRestOne', 'sessionExerciseMetaNoRest') : tPlural(tTraining, work, 'sessionExerciseMetaOne', 'sessionExerciseMeta', { rest: formatRest(restSec) });
        const line = !todo
          ? topLoad === null
            ? tSession('blockDone', { sets: doneSets })
            : tSession('blockDoneLoad', { sets: doneSets, load: formatExerciseLoad(topLoad, held) })
          : doneWork.length > 0
            ? `${meta}${SEP}${tSession('blockProgress', { done: doneWork.length, total: work })}`
            : meta;
        const skip = blockIndex === currentBlock ? skipUnitOrder(workout.sets, block.exerciseId) : null;
        // PLATES-0330 (D-1024) : exercice chargé en disques (barre, EZ, hexagonale, Smith) : menu ⋯ « Disques » et charge de la série en cours touchable.
        const platesOk = exercise !== undefined && exercise.metric === 'load-reps' && barOptions(exercise.equipment, null).length > 0;
        const openPlates = (kg: number | null): void => {
          setOpen([block.exerciseId], true);
          setPlatesKg((now) => ({ kg, n: now.n + 1 }));
          setPlatesFor(block.exerciseId);
        };
        const items: ContextMenuItem[] = [
          { id: 'add', label: tTraining('sessionAddSet'), disabled: locked, onSelect: () => void write((repo) => repo.addSet(workout.id, block.exerciseId, { setKind: block.sets.at(-1)?.setKind === 'timed' ? 'timed' : 'work' })) },
          ...(block.sets.some((s) => !s.done && s.setKind !== 'warmup') ? [{ id: 'replace', label: tSession('replace'), disabled: locked, onSelect: () => setReplacing(block.exerciseId) }] : []),
          ...(skip !== null ? [{ id: 'skip', label: tSession('skip'), disabled: locked, onSelect: () => reorder(skip) }] : []),
          ...(movable
            ? [
                { id: 'up', label: tSession('moveUp'), disabled: locked || unitIndex === 0, onSelect: () => void moveUnit(unit.key, unitIndex - 1, 'up') },
                { id: 'down', label: tSession('moveDown'), disabled: locked || unitIndex === units.length - 1, onSelect: () => void moveUnit(unit.key, unitIndex + 1, 'down') },
              ]
            : []),
          { id: 'remove', label: tTraining('sessionRemoveExercise'), disabled: locked, danger: true, onSelect: () => setConfirm({ kind: 'exercise', block }) },
          { id: 'exclude', label: tSession('removeExclude'), disabled: locked, danger: true, onSelect: () => setConfirm({ kind: 'exclude', block }) },
          ...(platesOk
            ? [
                {
                  id: 'plates',
                  label: tSession(platesFor === block.exerciseId ? 'platesClose' : 'plates'),
                  onSelect: () => {
                    setOpen([block.exerciseId], true);
                    setPlatesKg((now) => ({ kg: null, n: now.n + 1 }));
                    setPlatesFor(platesFor === block.exerciseId ? null : block.exerciseId);
                  },
                },
              ]
            : []),
          ...(exercise !== undefined
            ? [
                {
                  id: 'tuning',
                  label: tTuning('title'),
                  onSelect: () => {
                    setOpen([block.exerciseId], true);
                    setTuningFor(tuningFor === block.exerciseId ? null : block.exerciseId);
                  },
                },
                {
                  id: 'curve',
                  label: tSession(curveFor === block.exerciseId ? 'curveClose' : 'curve'),
                  onSelect: () => {
                    setOpen([block.exerciseId], true);
                    setCurveFor(curveFor === block.exerciseId ? null : block.exerciseId);
                  },
                },
              ]
            : []),
        ];
        return (
          <Fragment key={block.exerciseId}>
          {circuit && (
            <Suspense fallback={null}>
              <CircuitHeader circuit={circuit} workout={workout} busy={locked} onUngroup={() => void write((repo) => repo.ungroupCircuit(workout.id, circuit.circuitId))} />
            </Suspense>
          )}
          <section
            className={['ct-session__block', open ? '' : 'ct-session__block--folded', unit !== undefined && lifted === unit.key ? 'ct-session__block--lifted' : ''].filter(Boolean).join(' ')}
            role="region"
            aria-label={block.exerciseName}
            id={`ct-session-block-${block.exerciseId}`}
            tabIndex={-1}
            data-reorder-key={unit?.key}
          >
            <div className="ct-session__block-head" data-reorder-handle="">
              <h3 className="ct-session__block-title" tabIndex={-1}>
                <button type="button" className="ct-session__block-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen([block.exerciseId], !open)}>
                  {block.exerciseName}
                </button>
              </h3>
              <OverflowMenu subject={block.exerciseName} items={items} />
              <p className="ct-session__muted ct-session__block-line ct-session__num">{line}</p>
            </div>
            <div id={bodyId} className="ct-session__block-body" hidden={!open}>
              {exercise !== undefined && (
                <Suspense fallback={null}>
                  <div className="ct-session__extras">
                    <ExerciseMedia exercise={exercise} videoLinks={access.repos.exerciseVideoLinks} />
                    <ExerciseNotes exercise={exercise} />
                  </div>
                </Suspense>
              )}
              <Suspense fallback={null}>
                <ExerciseProgression access={access} workout={workout} exerciseId={block.exerciseId} sets={block.sets} exercise={exercise} equipment={data.active} clock={clock} onChanged={reload} warmup={warmupIds.has(block.exerciseId)} positionRank={positionRankOf.get(block.exerciseId) ?? 1} musclesOf={musclesOf} recovery={redDay === null ? 'loading' : redDay.snapshot} declaredFatigue={declaredFatigue} proposal={!tested} />
              </Suspense>
              {todo ? (
                <div className="ct-session__sets-head">
                  <InfoTip subject={tTraining('sessionSetKind')} text={`${tTraining('sessionKindHelp')}\n\n${tSession('kindHelpTechnique')}`} />
                </div>
              ) : null}
              <ol className="ct-session__sets">
                {block.sets.map((set) => {
                  // MYO-0340 (D-1219) : une série myo-reps ou rest-pause entière compte pour une série : ses mini-séries ne prennent pas de numéro.
                  if (set.setKind !== 'warmup' && !isMiniSet(set)) rank += 1;
                  const n = rank;
                  const leadId = isTechniqueLead(set) ? set.id : (set.techniqueParentId ?? null);
                  const groupEnd = leadId === null ? null : lastOfGroup(block.sets, leadId);
                  return (
                    <SetRow
                      key={set.id}
                      set={set}
                      hint={set.id === amrapId ? tMaxEffort('amrap') : undefined}
                      number={rank}
                      current={set.id === currentSetId}
                      loads={loads}
                      held={held}
                      loadField={exercise === undefined ? 'load' : loadFieldOf(exercise)}
                      timed={isTimedExercise(exercise, set)}
                      distance={exercise?.metric === 'distance'}
                      source={workout.source}
                      busy={locked}
                      checkEntry={(entry, kind) => import('./outlierCheck').then((m) => m.checkOutlier(access, exercise, set, entry, kind, workout.sets, held !== null))}
                      onValidate={(entry) => void validate(set, entry)}
                      onDraft={(patch) => saveDraft(set.id, patch)}
                      onUnvalidate={() => void write((repo) => repo.unvalidateSet(set.id))}
                      onKind={(kind: SetKindChoice) => void write((repo) => repo.updateSet(set.id, setKindPatch(kind, set)))}
                      onRemove={() => void write((repo) => repo.removeSet(set.id))}
                      gestures={gestures}
                      onPlates={platesOk && set.id === currentSetId && held === null ? openPlates : undefined}
                      sides={tracksSides(exercise)}
                      mini={miniRank(block.sets, set)}
                      minis={miniSetsOf(block.sets, set.id).length}
                      onAddMini={leadId !== null && groupEnd?.id === set.id ? () => void write((repo) => repo.addMiniSet(leadId)) : undefined}
                      onSwipeRemove={(patch) => void swipeRemove(set, set.setKind === 'warmup' ? tSession('swipeWarmupTitle', { name: block.exerciseName }) : tSession('swipeSetTitle', { name: block.exerciseName, n }), patch)}
                    />
                  );
                })}
              </ol>
              {exercise !== undefined && platesFor === block.exerciseId && (
                <Suspense fallback={null}>
                  <PlateCalculator key={platesKg.n} exercise={exercise} profile={data.active} initialKg={platesKg.kg ?? plateStart(block.sets)} />
                </Suspense>
              )}
              {exercise !== undefined && tuningFor === block.exerciseId && (
                <Suspense fallback={null}>
                  <ProgressionTuning access={access} exercise={exercise} />
                </Suspense>
              )}
              {exercise !== undefined && curveFor === block.exerciseId && (
                <Suspense fallback={null}>
                  <ExerciseCurve access={access} exercise={exercise} held={held} today={todayLocal(clock)} />
                </Suspense>
              )}
            </div>
          </section>
          </Fragment>
        );
      })}

      {grouping && (
        <Suspense fallback={null}>
          <CircuitForm
            access={access}
            workout={workout}
            onCancel={() => setGrouping(false)}
            onDone={() => {
              setGrouping(false);
              // SEANCE-0307 (C-079) : relecture en échec après le groupement : dite, jamais perdue.
              void reload().catch(() => {
                if (live.current) setError(tTraining('sessionWriteError'));
              });
            }}
          />
        </Suspense>
      )}

      <div className="ct-training__actions">
        <Button variant="secondary" disabled={locked} onClick={() => setPicking(true)}>
          {tTraining('sessionAddExercise')}
        </Button>
        {freeExercises >= 2 && !grouping && (
          <Button variant="secondary" disabled={locked} onClick={() => setGrouping(true)}>
            {tTraining('sessionGroup')}
          </Button>
        )}
        <Button variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'abandon' })}>
          {tTraining('sessionAbandon')}
        </Button>
      </div>
      <Button fullWidth disabled={busy} onClick={askFinish}>
        {tTraining('sessionFinish')}
      </Button>

      {(rest !== null || restDone) && (
        <div className="ct-session__rest" role="region" aria-label={tTraining('restEyebrow')}>
          {rest !== null ? (
            <>
              <div
                className="ct-session__rest-bar"
                role="progressbar"
                aria-label={tTraining('restEyebrow')}
                aria-valuemin={0}
                aria-valuemax={rest.seconds}
                aria-valuenow={restElapsed}
                aria-valuetext={tTraining('restProgressText', { left: formatTimerRemaining(remaining) })}
              >
                <span className="ct-session__rest-fill" style={{ width: `${String(rest.seconds > 0 ? (restElapsed * 100) / rest.seconds : 100)}%` }} />
              </div>
              <div className="ct-session__rest-main">
                <span className="ct-training__eyebrow">{tTraining('restEyebrow')}</span>
                <span className="ct-session__rest-time ct-session__num" role="timer" aria-live="off" aria-label={tTraining('restRemaining')}>
                  {formatTimerRemaining(remaining)}
                </span>
              </div>
              <div className="ct-session__rest-actions">
                <Button variant="secondary" onClick={() => void extendRest()}>
                  {tTraining('restExtend')}
                </Button>
                <Button onClick={() => void skipRest()}>{tTraining('restSkip')}</Button>
              </div>
              {os === 'ios' && rest.report ? <RestExplanation report={rest.report} /> : null}
            </>
          ) : (
            <p className="ct-session__rest-done" role="status">
              {tTraining('restFinished')}
            </p>
          )}
        </div>
      )}

      {confirm?.kind === 'abandon' && (
        <ConfirmDialog
          title={tTraining('sessionAbandonTitle')}
          description={tTraining('sessionAbandonHint')}
          confirmLabel={tTraining('sessionAbandonConfirm')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void abandon()}
        />
      )}
      {confirm?.kind === 'finish' && (
        <ConfirmDialog
          title={tTraining('sessionFinishTitle')}
          description={tPlural(tTraining, confirm.pending, 'sessionFinishPendingOne', 'sessionFinishPending')}
          confirmLabel={tTraining('sessionFinishConfirm')}
          cancelLabel={tTraining('sessionFinishContinue')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void finish()}
        />
      )}
      {confirm?.kind === 'exclude' && (
        <ConfirmDialog
          title={tSession('removeExcludeTitle', { name: confirm.block.exerciseName })}
          description={tSession('removeExcludeHint')}
          confirmLabel={tSession('removeExcludeConfirm')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void exclude(confirm.block)}
        />
      )}
      {confirm?.kind === 'exercise' && (
        <ConfirmDialog
          title={tTraining('sessionRemoveExerciseTitle', { name: confirm.block.exerciseName })}
          description={tTraining('sessionRemoveExerciseHint')}
          confirmLabel={tTraining('sessionRemoveConfirm')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const { exerciseId } = confirm.block;
            setConfirm(null);
            void write((repo) => repo.removeExercise(workout.id, exerciseId));
          }}
        />
      )}
    </div>
  );
}

/**
 * iPhone : ce qui est vraiment en place (notification, Live Activity ou repli), sans rien promettre au-delà. SEANCE-0323 : les états
 * normaux passent derrière ⓘ « Repos » ; un refus ou un échec reste dit sous la barre (alerte).
 */
function RestExplanation({ report }: { readonly report: RestReport }) {
  const notes: string[] = [];
  const alerts: string[] = [];
  if (report.notification === 'scheduled') notes.push(tTraining('restNotificationScheduled'));
  else if (report.notification === 'denied') alerts.push(tTraining('restNotificationDenied'));
  else if (report.notification === 'undetermined') notes.push(tTraining('restNotificationLater'));
  else alerts.push(tTraining('restNotificationFailed'));
  if (report.live !== 'started') notes.push(tTraining('restLiveFallback'));
  return (
    <div className="ct-session__rest-notes">
      {alerts.map((text) => (
        <p key={text} className="ct-session__hint" role="alert">
          {text}
        </p>
      ))}
      {notes.length > 0 ? <InfoTip subject={tTraining('restEyebrow')} text={notes.join(' ')} /> : null}
    </div>
  );
}
