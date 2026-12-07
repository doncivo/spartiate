import type { MesocycleSpec } from '../../domain/training/mesocycle';
import type { DeviceId, Hlc, IsoDateTime, LocalDate } from '../../domain/types';

/**
 * Cycles d'entraînement (table `mesocycle`, migration 0007 ; I3-02, § 12.2, § 12.6). Publiés (catalogue de synchro, UUID).
 *
 * - Un seul cycle suivi : `current` rend le cycle actif non supprimé le plus récent (début, puis création, puis identifiant décroissants) ;
 *   deux cycles actifs (créés hors ligne sur deux appareils) restent deux lignes, `activeCount` le dit à l'écran.
 * - Les valeurs écrites sont validées par le domaine (`validateMesocycleSpec`) : refus `'invalid'`, rien n'est écrit. Une ligne reçue
 *   illisible (pauses non JSON, autre version) est relue telle quelle, avec des pauses vides et `readable: false` : le domaine la déclare
 *   invalide, l'écran le dit (jamais suivie en silence).
 * - `start` clôt les autres cycles actifs (issue `stopped`, fin = début du nouveau, ou `today` s'il le précède : CYCLE-0316) : plusieurs écritures, à appeler dans
 *   `DataAccess.transaction`.
 * - `keep` (FIX-0320c, D-1016) règle deux cycles actifs à la demande d'Ali : même clôture que `start`, au début du cycle gardé.
 */

export interface MesocycleRecord extends MesocycleSpec {
  readonly id: string;
  /** Faux : ligne illisible (pauses non JSON) ; le domaine la déclare invalide. */
  readonly readable: boolean;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
  readonly deletedAt: IsoDateTime | null;
  readonly deviceId: DeviceId;
  readonly hlc: Hlc;
}

export interface MesocycleRepository {
  current(): Promise<MesocycleRecord | null>;
  activeCount(): Promise<number>;
  /** PROG-01 : cycles clos (non supprimés) commencés avant `startDate` (RIR 1 sur l'isolation à partir du 2e cycle). */
  closedBefore(startDate: LocalDate): Promise<number>;
  get(id: string): Promise<MesocycleRecord | null>;
  /** Cycles non supprimés, du plus récent au plus ancien. */
  list(): Promise<readonly MesocycleRecord[]>;
  /** Cycle actif ; identifiant (UUID) fabriqué si omis ; les autres actifs sont clos (`stopped`) au jour `stoppedOnFor(début, today)`. */
  start(spec: MesocycleSpec, options: { readonly id?: string; readonly today: LocalDate }): Promise<MesocycleRecord>;
  /**
   * FIX-0320c (D-1016) : plusieurs cycles actifs (deux appareils) ; clôt chaque autre cycle actif (`stopped`) au jour
   * `stoppedOnFor(début du gardé, today)`, par la même écriture que `start`, puis réaffirme `id` (valeurs inchangées, même hlc que les clôtures :
   * deux choix croisés ne closent jamais les deux cycles). `closeIds` : cycles annoncés à la confirmation ; ensemble des autres actifs
   * différent : `'conflict'`. Absent ou supprimé : `'not-found'` ; déjà clos : `'conflict'` ; jour illisible : `'invalid'` ; rien n'est
   * écrit. Plusieurs écritures : à appeler dans `DataAccess.transaction`.
   */
  keep(
    id: string,
    options: { readonly today: LocalDate; readonly closeIds: readonly string[] },
  ): Promise<{ readonly kept: MesocycleRecord; readonly closedIds: readonly string[]; readonly closedOn: LocalDate }>;
  /** Nouvelles valeurs d'un cycle (pause, reprise, deload anticipé, clôture). Absent ou supprimé : `'not-found'`. */
  save(id: string, spec: MesocycleSpec): Promise<MesocycleRecord>;
}
