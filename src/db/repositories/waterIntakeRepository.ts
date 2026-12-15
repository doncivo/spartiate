import type { WaterIntake } from '../../domain/nutrition/water';
import type { LocalDate } from '../../domain/types';

/**
 * Verres d'eau (§ 15, EAU-0330, BL-208, D-1026) : table PUBLIÉE `water_intake` (migration 0028), écrite par les DEUX appareils, identifiant UUID.
 *
 * - Un verre = une ligne (date locale du geste, heure, millilitres) ; le total du jour et l'historique sont calculés par le domaine (`waterDayTotal`,
 *   `waterWeek`), jamais stockés.
 * - Annuler = suppression logique (`deleted_at`, publiée), rétablir = remise à nul : aucune ligne n'est effacée.
 * - Les bornes (1 à 5 000 ml, jour et heure lisibles) sont celles du domaine (`waterEntryOk`) ; les CHECK de la migration restent le dernier recours.
 */
export interface WaterIntakeDraft {
  readonly date: LocalDate;
  /** Heure locale `HH:mm`. */
  readonly time: string;
  readonly ml: number;
}

export interface WaterIntakeRepository {
  /** Écrit un verre ; valeur invalide : `RepositoryError('invalid')`, aucune écriture. Rend le verre avec son identifiant. */
  add(draft: WaterIntakeDraft): Promise<WaterIntake>;
  /** Annule un verre vivant (suppression logique) ; vrai s'il l'a fait, faux s'il n'existe pas ou est déjà annulé. */
  remove(id: string): Promise<boolean>;
  /** Rétablit un verre annulé ; vrai s'il l'a fait, faux s'il n'existe pas ou est vivant. */
  restore(id: string): Promise<boolean>;
  /** Verres VIVANTS des jours `from` à `to` compris, par date, heure puis ordre d'écriture. */
  listBetween(from: LocalDate, to: LocalDate): Promise<readonly WaterIntake[]>;
}
