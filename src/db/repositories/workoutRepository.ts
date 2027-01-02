import type { Difficulty, PlannedSet, RoutineDiff, SetEntry, SetKind, SetTechnique, Workout, WorkoutSet, WorkoutSource, WorkoutSummary, WorkoutWithSets } from '../../domain/training';
import type { IsoDateTime } from '../../domain/types';
import type { RestoreAnchor } from '../../domain/training/setRestore';

/**
 * Séance locale puis close (tables `workout` et `workout_set`, I1-02 / I1-03 ; D-27 : une séance ouverte n'est jamais publiée ; la
 * clôture la rend publiable avec toutes ses séries, d'un bloc).
 *
 * - Une seule séance ouverte (`ended_at` nul, non supprimée) : `start` en présence d'une autre lève `'conflict'`.
 * - Références logiques (aucune clé étrangère) : routine, jour, exercice (`exerciseName` fige le nom, D-71).
 * - `'invalid'` : saisie refusée par les règles du domaine ou séance close (rien n'est écrit) ; `'not-found'` : séance, série, routine,
 *   jour ou source de copie absent ou supprimé ; `'conflict'` : séance déjà ouverte, identifiant ou exercice déjà présent.
 * - Les écritures multiples (`start`, `addExercise`, `addSet`, `removeSet`, `removeExercise`, `discard`) doivent être appelées dans
 *   `DataAccess.transaction` pour être atomiques ; `validateSet`, `updateSet`, les fonctions de repos écrivent une seule ligne.
 * - Les identifiants omis sont fabriqués par un `IdGenerator` (UUID) injecté dans la fabrique ; les dates viennent du `WriteStamper`.
 * - Aucune valeur de progression n'est calculée (I2) : les cibles sont celles de la routine ou de la séance copiée.
 */

export interface StartWorkoutInput {
  readonly source: WorkoutSource;
  /** Identifiant de la séance (UUID) ; fabriqué si omis. */
  readonly id?: string;
  /** Libellé ; par défaut le nom du jour (routine), de la séance copiée, ou vide (séance libre, libellé laissé à l'interface). */
  readonly name?: string;
  /** `routine` : routine et jour obligatoires. */
  readonly routineId?: string;
  readonly dayId?: string;
  /** `copy` : séance passée à copier (obligatoire). */
  readonly copyFromId?: string;
  /**
   * MAX-0340 (D-1246, D-1247, D-1250) : séance effort maximal d'un jour de routine (`source = 'routine'` obligatoire) : ces séries (rampe puis AMRAP,
   * `maxEffortPlannedSets`) remplacent celles du jour, et la séance est marquée (`workout.max_effort = 1`, publiée avec la séance close).
   * Ses exercices sont enregistrés (`max_effort_exercises`, D-1435) : eux seuls recalent leur 1RM. Vide : refusé.
   */
  readonly maxEffortPlan?: readonly PlannedSet[];
}

export interface AddExerciseInput {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Nombre de séries de travail créées (défaut 1, de 1 à 20). */
  readonly sets?: number;
  readonly targetRepsMin?: number | null;
  readonly targetRepsMax?: number | null;
  readonly targetLoadKg?: number | null;
  readonly targetRestSec?: number | null;
}

/** SESS-01a : exercice de remplacement des séries à faire (`replaceExercise`). */
export interface ReplaceExerciseInput {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Charge cible par unité écrite sur chaque série reprise (estimation de la règle de conversion) ; null : aucune. */
  readonly targetLoadKg: number | null;
  /** Type des séries reprises ; défaut : inchangé (`timed` pour un exercice chronométré, `work` sinon : à l'appelant). */
  readonly setKind?: 'work' | 'timed';
  /**
   * MAX-0340 (D-1442) : le remplaçant prend la place du mouvement prévu dans `max_effort_exercises` et recalera son 1RM. À l'appelant : il respecte
   * D-1246 et a un 1RM connu. Place déjà prise (`maxEffortSeatFree` : série au maximum faite, mouvement non prévu) : `'invalid'`, rien n'est écrit.
   * Revenu alors qu'il est encore dans la liste : il reprend sa place, celle du remplacé reste. Absent : le remplaçant sort de la liste (ordinaire).
   */
  readonly maxEffort?: true;
}

export interface GroupExercisesInput {
  readonly exerciseIds: readonly string[];
  readonly rounds?: number;
  readonly restBetweenSec: number;
  readonly restRoundSec: number | null;
}

export interface AddSetOptions {
  readonly id?: string;
  /** Défaut `work`. Les cibles sont celles de la dernière série de l'exercice. */
  readonly setKind?: SetKind;
}

/** Série d'une rampe d'échauffement (I2-03) : charge et répétitions cibles. */
export interface WarmupStepInput {
  readonly loadKg: number;
  readonly reps: number;
}

/** Saisie fournie à la validation : les champs omis gardent leur valeur actuelle (jamais la cible). */
export type SetEntryInput = Partial<SetEntry>;

export interface SetPatch extends SetEntryInput {
  readonly setKind?: SetKind;
  /**
   * MYO-0340 (D-1170, D-1216) : série d'activation (myo-reps) ou initiale (rest-pause) ; null : série ordinaire. Séance ouverte seulement ; refusée
   * (`'invalid'`) sur une mini-série ou sur un type autre que `work`.
   */
  readonly technique?: SetTechnique | null;
  readonly targetRepsMin?: number | null;
  readonly targetRepsMax?: number | null;
  readonly targetLoadKg?: number | null;
}

/** Repos en cours de la séance ouverte : seule `endAt` fait foi (temps restant : `restRemainingMs(endAt, maintenant)`). */
export interface RestTimer {
  readonly workoutId: string;
  /** Date de fin, ISO UTC. */
  readonly endAt: string;
  /** Durée totale lancée, prolongations comprises. */
  readonly seconds: number;
}

export interface WorkoutRepository {
  start(input: StartWorkoutInput): Promise<WorkoutWithSets>;
  /** Séance inachevée (la plus récente), séries dans l'ordre ; `null` si aucune. */
  getOpen(): Promise<WorkoutWithSets | null>;
  get(id: string): Promise<WorkoutWithSets | null>;
  /** Séances closes (`ended_at` non nul, non supprimées), de la plus récente à la plus ancienne : sources proposées pour une copie (§ 13.8). */
  listClosed(limit?: number): Promise<readonly Workout[]>;
  /** PROGRES-a (Progrès) : séances closes non supprimées commencées à partir de `fromIso` (compris), avec leurs séries vivantes ; début croissant. Lecture seule. */
  closedSince(fromIso: IsoDateTime): Promise<readonly WorkoutWithSets[]>;
  /**
   * SEANCE-0292 (C-082, § 13.8) : page du journal, séances closes non supprimées de la plus récente à la plus ancienne, avec leurs séries
   * vivantes, en deux lectures ; `offset` séances sautées, `limit` de 1 à 100. Lecture seule.
   */
  closedPage(limit: number, offset: number): Promise<readonly WorkoutWithSets[]>;
  /** PROGRES-b (constance) : début de chaque séance close non supprimée, du plus ancien au plus récent ; une colonne, lecture seule. */
  closedStarts(): Promise<readonly IsoDateTime[]>;
  /** Ajoute un exercice en fin de séance ; déjà présent : `'conflict'`. Retourne la séance. */
  addExercise(workoutId: string, input: AddExerciseInput): Promise<WorkoutWithSets>;
  /** Supprime (logiquement) toutes les séries de l'exercice ; positions renumérotées. Retourne la séance. */
  removeExercise(workoutId: string, exerciseId: string): Promise<WorkoutWithSets>;
  /**
   * SESS-01a (§ 13.2 « Remplacer ») : les séries À FAIRE de `fromExerciseId` dans la séance OUVERTE passent à l'exercice donné, à la même
   * position, avec le même type, la même plage, le même repos et le même groupe ; la saisie et le ressenti sont effacés, la charge cible est
   * celle de l'appelant. Séries validées : gardées à l'exercice d'origine. Échauffements à faire : retirés (rampe de l'ancien exercice).
   * Séance absente ou exercice absent : `'not-found'` ; close, saisie hors bornes ou aucune série à faire : `'invalid'` ; nouvel
   * exercice déjà présent : `'conflict'`. Plusieurs écritures : à appeler dans `DataAccess.transaction`.
   */
  replaceExercise(workoutId: string, fromExerciseId: string, input: ReplaceExerciseInput): Promise<WorkoutWithSets>;
  /**
   * SESS-01b (vignettes, « Sauter ») : positions des séries de la séance OUVERTE dans l'ordre donné (`order` : exactement les séries vivantes,
   * sans doublon, sinon `'invalid'` et rien n'est écrit). Close : `'invalid'` ; absente : `'not-found'`. Ne réécrit que les lignes qui changent.
   */
  reorderSets(workoutId: string, order: readonly string[]): Promise<WorkoutWithSets>;
  /**
   * I6-03 (§ 13.8) : relie au moins deux exercices de la séance OUVERTE en un groupe (superset, triset, circuit : un seul mécanisme). `rounds` : nombre de
   * tours (par défaut le plus grand nombre de séries de travail des exercices) ; séries manquantes ajoutées, séries à faire en trop retirées, jamais une
   * série validée. `restBetweenSec` : repos entre exercices d'un tour (0 = aucun) ; `restRoundSec` : repos de fin de tour (null : celui de l'exercice).
   * Séries alternées série par série. Absente : `'not-found'` ; close, groupe invalide ou série validée à retirer : `'invalid'` ; exercice déjà groupé :
   * `'conflict'`. Atomique (transaction propre hors transaction).
   */
  groupExercises(workoutId: string, input: GroupExercisesInput): Promise<WorkoutWithSets>;
  /** I6-03 : défait un groupe de la séance OUVERTE (séries gardées, exercices indépendants, séries de chaque exercice voisines). Groupe absent : `'not-found'`. */
  ungroupCircuit(workoutId: string, circuitId: string): Promise<WorkoutWithSets>;
  /** Ajoute une série après la dernière de l'exercice (qui doit déjà figurer dans la séance). */
  addSet(workoutId: string, exerciseId: string, options?: AddSetOptions): Promise<WorkoutSet>;
  /**
   * MYO-0340 (D-1216 : « + mini-série ») : ajoute une mini-série à faire juste après la dernière ligne du groupe dont `leadId` est l'activation
   * (ou la série initiale) : même technique, charge pré-remplie (charge saisie de l'activation, sinon sa cible), aucune cible de répétitions ni de
   * repos. Séance close, activation sans technique ou mini-série : `'invalid'`. Plusieurs écritures : à appeler dans `DataAccess.transaction`.
   */
  addMiniSet(leadId: string): Promise<WorkoutSet>;
  /**
   * I2-03 (§ 13.8) : rampe d'échauffement insérée avant la première série de l'exercice dans la séance OUVERTE, en séries `warmup` à faire
   * (cibles : charge, répétitions min = max ; aucune saisie ; aucun repos programmé). L'exercice a déjà une série d'échauffement, ou rampe
   * vide : rien n'est écrit, `[]`. Séance absente ou exercice absent : `'not-found'` ; close ou valeur hors bornes : `'invalid'`. Plusieurs
   * écritures : à appeler dans `DataAccess.transaction`.
   */
  addWarmupSets(workoutId: string, exerciseId: string, ramp: readonly WarmupStepInput[]): Promise<readonly WorkoutSet[]>;
  /** Corrige la saisie ou le type d'une série sans changer `done`. */
  updateSet(setId: string, patch: SetPatch): Promise<WorkoutSet>;
  /** Valide la série : écrit `done = 1` et `done_at` avec la saisie fusionnée ; refusée (`'invalid'`) si la saisie ne passe pas `validateSetEntry`. */
  validateSet(setId: string, entry?: SetEntryInput): Promise<WorkoutSet>;
  /**
   * Remet la série à faire (saisie conservée). SEANCE-0292 (C-072, D-519) : une série validée rouverte est datée `corrected_at` (correction
   * tracée, § 13.4 ; publiée avec la séance close comme une correction du journal) ; les valeurs d'avant ne sont pas gardées.
   */
  unvalidateSet(setId: string): Promise<WorkoutSet>;
  /** DATA-0293 (BL-112) : distance en mètres d'une série de la séance OUVERTE (0 à 100 000, null : effacée) ; close ou hors bornes : `'invalid'`. */
  setDistance(setId: string, distanceM: number | null): Promise<WorkoutSet>;
  removeSet(setId: string): Promise<void>;
  /**
   * GEST-0303 (BL-169, D-653 ; relecture) : « Annuler » après une série supprimée de la séance OUVERTE : la série revient telle qu'elle était
   * (saisie, état, type, groupe) à côté de son repère (`restoreAnchor`, relevé au geste) ; positions renumérotées. Repère disparu ou passé dans
   * une autre unité, groupe défait, ordre changé (série seule de son unité) : `'conflict'`. Série vivante, séance close, en pause ou pleine
   * (`WORKOUT_SETS_MAX`) : `'invalid'` ; série absente (effacée à la clôture) : `'not-found'`. Rien n'est écrit en cas de refus. Plusieurs
   * écritures : à appeler dans `DataAccess.transaction`.
   */
  restoreSet(setId: string, anchor: RestoreAnchor): Promise<WorkoutSet>;
  /**
   * I2-01 : difficulté Facile / Juste / Dur (§ 13.2) de l'exercice dans la séance OUVERTE, écrite sur toutes ses séries (null : effacée).
   * Séance absente : `'not-found'` ; close, exercice absent de la séance ou valeur hors liste : `'invalid'`.
   */
  setDifficulty(workoutId: string, exerciseId: string, difficulty: Difficulty | null): Promise<void>;
  /** Démarre un repos de la séance ouverte (`seconds` entier de 1 à 3600) : persiste la date de fin. */
  startRest(input: { readonly seconds: number }): Promise<RestTimer>;
  /** Prolonge le repos (défaut +30 s), depuis l'échéance si elle est future, sinon depuis maintenant. */
  extendRest(addSeconds?: number): Promise<RestTimer>;
  /** Efface l'échéance. Sans effet si aucun repos. */
  skipRest(): Promise<void>;
  getRest(): Promise<RestTimer | null>;
  /**
   * SESS-0302 (BL-110, D-658, § 13.2) : met la séance OUVERTE en pause (`paused_at`) et annule le repos en cours dans la même écriture. Déjà en pause :
   * rien n'est écrit. Pendant la pause, `startRest` et `extendRest` sont refusés (`'invalid'`). Close : `'invalid'` ; absente : `'not-found'`.
   */
  pauseWorkout(id: string): Promise<WorkoutWithSets>;
  /** SESS-0302 : reprend la séance OUVERTE : la durée de la pause rejoint `paused_ms` ; hors pause : rien n'est écrit. Erreurs comme `pauseWorkout`. */
  resumeWorkout(id: string): Promise<WorkoutWithSets>;
  /** Abandon d'une séance ouverte : suppression logique de la séance et de ses séries. Séance close : `'invalid'`. */
  discard(id: string): Promise<void>;

  // --- I1-03 : clôture, journal, correction, suppression (D-27, § 13.5, § 13.8) -------------------------------------------------------

  /**
   * Clôt la séance, tout ou rien (hors transaction elle ouvre la sienne ; dans `DataAccess.transaction` elle s’y inscrit). Les séries supprimées pendant la séance (jamais publiées) sont
   * effacées, chaque série restante reçoit le tampon de la clôture, puis `ended_at` est posé avec ce même tampon : le déclencheur met la
   * séance et toutes ses séries en file ensemble (un seul hlc, publication atomique). Repos en cours effacé. Déjà close : rien n'est écrit
   * (`alreadyClosed`, rejeu idempotent). Absente ou supprimée : `'not-found'` ; aucune série validée : `'invalid'` (abandonner la séance).
   * FIX-0320a (D-1014) : `endedAt` donné (séance restée ouverte, close à l'heure de sa dernière activité) : `ended_at` prend cette heure, le
   * tampon (hlc, `updated_at`) reste celui du geste ; hors de [début, maintenant] : `'invalid'`, rien n'est écrit.
   */
  close(workoutId: string, options?: CloseOptions): Promise<ClosedWorkout>;
  /** Séance close non supprimée, séries dans l'ordre ; `null` sinon (ouverte, supprimée, absente). */
  getClosed(id: string): Promise<WorkoutWithSets | null>;
  /** Résumé § 13.5 (durée, séries, tonnage hors échauffement / drop / partielles / chrono, records contre les séances closes antérieures). */
  summary(workoutId: string): Promise<WorkoutSummary>;
  /**
   * Corrige une série d'une séance close (charge, répétitions, durée, distance (MOTEUR-0311), RIR, type) : écriture champ par champ (déclencheurs : une entrée de
   * file et une horloge par champ modifié), `corrected_at` daté (correction tracée, § 13.8). Rien de modifié : rien n'est écrit. Séance
   * ouverte : `'invalid'` (utiliser `updateSet`) ; saisie hors règles : `'invalid'`. Aucune autre table n'est touchée (une future
   * `recommendation_decision` reste en place).
   */
  correctSet(setId: string, patch: SetCorrection): Promise<WorkoutSet>;
  /** Suppression logique d'une séance close et de ses séries, même tampon, tout ou rien (transaction propre si appelée hors transaction). Ouverte : `'invalid'`. */
  deleteClosed(id: string): Promise<void>;
  /**
   * « Mettre à jour la routine ? » → « Oui » (§ 13.8) : applique au jour de routine d'origine les écarts de `routineDiff` (lignes retirées
   * supprimées logiquement, nombre de séries mis à jour, exercices ajoutés en fin de jour). Jamais appelé automatiquement ; « Cette fois
   * seulement » n'appelle rien. Séance close seulement (`'invalid'` sinon) ; routine ou jour disparu : aucun écart, rien n'est écrit. Tout ou rien :
   * hors transaction, il ouvre la sienne. Renvoie les écarts appliqués.
   */
  applyRoutineUpdate(workoutId: string): Promise<RoutineDiff>;
  /** Écarts de la séance avec son jour de routine (lecture seule, pour poser la question). */
  routineChanges(workoutId: string): Promise<RoutineDiff>;
}

/** FIX-0320a (D-1014) : options de clôture. */
export interface CloseOptions {
  /** Heure de fin (ISO UTC) posée au lieu de l'heure du geste. */
  readonly endedAt?: string;
}

/** Correction d'une série d'une séance close ; les champs omis gardent leur valeur. */
export interface SetCorrection extends SetEntryInput {
  readonly setKind?: SetKind;
  /** I2-01 : difficulté de la série corrigée (publiée avec la séance close). */
  readonly difficulty?: Difficulty | null;
}

export interface ClosedWorkout {
  readonly workout: WorkoutWithSets;
  readonly summary: WorkoutSummary;
  /** Écarts avec la routine d'origine (`hasChanges` : poser « Mettre à jour la routine ? »). */
  readonly routineDiff: RoutineDiff;
  /** Vrai si la séance était déjà close (rejeu : rien n'a été écrit). */
  readonly alreadyClosed: boolean;
}
