import type { BodyLoad } from '../../domain/training/estimate1rm';
import type { DecisionReference, ExerciseSession, Prescription, ProgressionProfileState } from '../../domain/training/types';
import type { ConfigOverrides } from '../parse/configOverridesJson';
import type { DeviceId, Hlc, IsoDateTime } from '../../domain/types';

/**
 * Moteur de prescription (I2-01, migration 0005) : historique d'un exercice, état recalculable par exercice (`progression_profile`) et
 * décisions d'Ali (`recommendation_decision`). Locales en 0.3.0 ; publiées depuis la 0.3.1 (migration 0006 : catalogue, captures,
 * identité naturelle du profil).
 *
 * - `history` : séances CLOSES non supprimées ayant au moins une série non supprimée de l'exercice, de la plus récente à la plus
 *   ancienne (fin, puis identifiant), au plus `limit` séances (défaut `HISTORY_SESSIONS_LOADED`) ; difficulté lue sur les séries
 *   de l'exercice (`workout_set.difficulty`, 0006), null si aucune ; `deload` vrai si la dernière décision de l'exercice dans la séance a
 *   retenu une proposition de deload (acceptée, ou charge retenue au plus celle du deload) (I2-02 : marqueur lu dans la prescription tracée, aucune colonne nouvelle) ; sinon `fatigueChoice` vrai si elle a
 *   retenu exactement un choix de fatigue (« −5 % » ou « −2 reps ») de la prescription tracée (I4-08).
 * - `saveProfile` : un profil par exercice, identifiant naturel `progression|<exerciseId>` (une seule ligne même écrite par deux
 *   appareils) ; écriture = remplacement des valeurs, restaure un profil supprimé.
 * - `recordDecision` : trace de l'acceptation ou de la modification d'une prescription (§ 11.2 point 9, § 11.5) ; jamais modifiée.
 * - `'invalid'` : valeur hors bornes, rien n'est écrit.
 */

export interface ProgressionProfileRecord extends ProgressionProfileState {
  readonly id: string;
  readonly exerciseId: string;
  readonly engineVersion: number;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
  readonly deletedAt: IsoDateTime | null;
  readonly deviceId: DeviceId;
  readonly hlc: Hlc;
}

/** MAX-0340 (D-1248) : repère publié du 1RM recalé (`progression_profile.max_effort_1rm_kg`, `max_effort_workout_id`). */
export interface MaxEffortAnchor {
  readonly e1rmKg: number;
  readonly workoutId: string;
}

export interface ProgressionProfileInput extends ProgressionProfileState {
  readonly exerciseId: string;
  readonly engineVersion: number;
}

export interface RecordDecisionInput {
  /** UUID ; fabriqué si omis. */
  readonly id?: string;
  readonly exerciseId: string;
  /** Séance (et série) pour laquelle la prescription a été présentée ; références logiques. */
  readonly workoutId: string | null;
  readonly workoutSetId?: string | null;
  /** Prescription présentée (charges, reps, raisons, version, confiance). */
  readonly prescription: Prescription;
  /** Vrai : acceptée telle quelle ; faux : modifiée ou refusée. */
  readonly accepted: boolean;
  /** Valeur effective retenue par Ali (celle de la prescription si acceptée) ; refus : charge nulle et aucune répétition. */
  readonly chosenLoadKg: number | null;
  readonly chosenReps: readonly number[];
}

export interface RecommendationDecisionRecord extends DecisionReference {
  readonly id: string;
  readonly exerciseId: string;
  readonly workoutId: string | null;
  readonly workoutSetId: string | null;
  readonly engineVersion: number;
  readonly prescription: Prescription;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
  readonly deletedAt: IsoDateTime | null;
  readonly deviceId: DeviceId;
  readonly hlc: Hlc;
}

/** I4-08 : nom d'événement FIXE d'une décision tracée illisible (JSON altéré, autre version) ; jamais son contenu ni une valeur. */
export const DECISION_UNREADABLE = 'progression-decision-unreadable';
/** MAX-0340 (D-1435) : séance effort maximal dont la liste des exercices prévus manque ou est illisible : aucun 1RM recalé, jamais une référence (`maxEffortUnknown`). */
export const MAX_EFFORT_EXERCISES_UNREADABLE = 'max-effort-exercises-unreadable';
export type DecisionReadEvent = typeof DECISION_UNREADABLE | typeof MAX_EFFORT_EXERCISES_UNREADABLE;
/** Rapporteur facultatif des lectures (journal technique côté écran : `logFailure('training', event)`). */
export type DecisionReadReporter = (event: DecisionReadEvent, workoutId?: string) => void;

export interface ProgressionRepository {
  /** MAX-0340 (D-1435) : `maxEffort` seulement si l'exercice est dans la liste prévue de la séance ; liste manquante ou illisible : `maxEffortUnknown`, signalé à `report` avec la séance. */
  history(exerciseId: string, limit?: number, report?: DecisionReadReporter): Promise<ExerciseSession[]>;
  getProfile(exerciseId: string): Promise<ProgressionProfileRecord | null>;
  saveProfile(input: ProgressionProfileInput): Promise<ProgressionProfileRecord>;
  /** DATA-0293 (§ 11, D-510) : surcharges valides de l'exercice (illisible, absent : objet vide). */
  configOverrides(exerciseId: string): Promise<ConfigOverrides>;
  /** Écrit les surcharges (objet vide : effacées) ; crée le profil s'il manque ; hors bornes ou clé inconnue : `'invalid'`, rien d'écrit. N'est jamais touchée par `saveProfile`. */
  saveConfigOverrides(exerciseId: string, overrides: ConfigOverrides): Promise<void>;
  /**
   * MAX-0340 (D-1248, migration 0031) : repère du 1RM recalé par l'AMRAP et séance qui l'a établi, tel qu'à la clôture ; profil absent, supprimé ou
   * repère incomplet : null. Trace publiée seulement : le moteur relit le recalage dans l'historique (`anchor1rm`), qui suit les corrections.
   */
  maxEffortAnchor(exerciseId: string): Promise<MaxEffortAnchor | null>;
  /** Écrit le repère (seules ces deux colonnes) ; crée le profil s'il manque ; hors bornes : `'invalid'`, rien d'écrit. Aucune série n'est réécrite. */
  saveMaxEffortAnchor(exerciseId: string, anchor: MaxEffortAnchor): Promise<void>;
  recordDecision(input: RecordDecisionInput): Promise<RecommendationDecisionRecord>;
  /**
   * Dernière décision non supprimée d'une séance CLOSE non supprimée (date, puis identifiant), ou null : jamais d'une séance ouverte ou
   * abandonnée. I4-08 : une décision illisible est ignorée (la plus récente lisible sert) et signalée à `report`.
   */
  lastDecision(exerciseId: string, report?: DecisionReadReporter): Promise<RecommendationDecisionRecord | null>;
  /**
   * MOTEUR-0281b (§ 11.5) : décisions lisibles de l'exercice des séances CLOSES non supprimées (au plus les 60 plus récentes), de la plus
   * ancienne à la plus récente ; une décision illisible est ignorée et signalée.
   */
  decisions(exerciseId: string, report?: DecisionReadReporter): Promise<RecommendationDecisionRecord[]>;
  /** Dernière décision lisible de cet exercice dans cette séance (ouverte comprise), ou null : état affiché dans la séance en cours. */
  decisionFor(workoutId: string, exerciseId: string, report?: DecisionReadReporter): Promise<RecommendationDecisionRecord | null>;
  /**
   * Après la clôture (même transaction) : recalibrage « Facile » consigné dans le profil si la charge retenue est au moins la charge recalée
   * (`recalibrationKept`). Séance absente ou supprimée : `'not-found'` ; ouverte : `'invalid'`. Dernière décision illisible : exercice sauté.
   * `bodyLoads` (MAX-0340, Q-175 A, D-1355) : poids de corps des exercices lestés, par exercice ; leur repère est alors sur la charge totale.
   */
  applyClosedWorkout(workoutId: string, report?: DecisionReadReporter, bodyLoads?: ReadonlyMap<string, BodyLoad>): Promise<void>;
}
