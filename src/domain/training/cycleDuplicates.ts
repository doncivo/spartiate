import { isLocalDate, type LocalDate } from '../types';
import { stoppedOnFor } from './cycleStart';
import type { MesocycleStatus } from './mesocycle';

/**
 * Plusieurs cycles actifs (commencés sur deux appareils) : question fermée proposée à Ali (FIX-0320c, BL-194, D-1016). Module pur.
 *
 * - Ordre de récence = ordre du cycle suivi par le repository (`current`) : début décroissant, puis création (`createdAt`, horodatage
 *   de création) décroissante, puis identifiant décroissant. Deux cycles commencés le même jour se départagent donc par le plus récemment
 *   créé, et à création identique par l'identifiant : ordre total, indépendant de l'ordre d'entrée.
 * - A garde le premier (le cycle suivi) ; B garde le suivant (« l'autre »). Chaque choix clôt tous les autres cycles actifs (trois
 *   cycles ou plus : « les autres »).
 * - Date de clôture : début du cycle gardé ; s'il commence dans le futur (D-1010, phase « pas commencé »), le jour même (`stoppedOnFor`,
 *   comme `start`), jamais une date future. Un cycle écarté peut ainsi être clos avant son propre début : il est annulé, comme un cycle
 *   prévu remplacé par `start`.
 */

export interface ActiveCycleRef {
  readonly id: string;
  readonly startDate: LocalDate;
  readonly createdAt: string;
  readonly status: MesocycleStatus;
}

export interface KeepChoice<T extends ActiveCycleRef> {
  readonly keep: T;
  /** Cycles clos par ce choix, dans l'ordre de récence. */
  readonly closeIds: readonly string[];
  readonly closedOn: LocalDate;
  /** Vrai : le cycle gardé commence après `today`, la clôture tombe au jour même (et non à son début). */
  readonly closedToday: boolean;
}

export interface DuplicateCycleChoices<T extends ActiveCycleRef> {
  readonly count: number;
  readonly a: KeepChoice<T>;
  readonly b: KeepChoice<T>;
}

const desc = (x: string, y: string): number => (x < y ? 1 : x > y ? -1 : 0);

/** Ordre du cycle suivi : début, création, identifiant décroissants. */
export function compareCycleRecency(x: ActiveCycleRef, y: ActiveCycleRef): number {
  return desc(x.startDate, y.startDate) || desc(x.createdAt, y.createdAt) || desc(x.id, y.id);
}

function choice<T extends ActiveCycleRef>(ordered: readonly T[], keep: T, today: LocalDate): KeepChoice<T> {
  const closedOn = stoppedOnFor(keep.startDate, today);
  return { keep, closeIds: ordered.filter((c) => c.id !== keep.id).map((c) => c.id), closedOn, closedToday: closedOn !== keep.startDate };
}

/** Choix A et B parmi les cycles actifs ; `null` : moins de deux cycles actifs ou jour illisible (aucune question). */
export function duplicateCycleChoices<T extends ActiveCycleRef>(cycles: readonly T[], today: LocalDate): DuplicateCycleChoices<T> | null {
  if (!isLocalDate(today)) return null;
  const ordered = cycles.filter((c) => c.status === 'active').sort(compareCycleRecency);
  const [first, second] = ordered;
  if (first === undefined || second === undefined) return null;
  return { count: ordered.length, a: choice(ordered, first, today), b: choice(ordered, second, today) };
}
