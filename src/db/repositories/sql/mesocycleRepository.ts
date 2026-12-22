import type { WriteStamper } from '../../../domain/hlc';
import { uuidGenerator, type IdGenerator } from '../../../domain/id';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { stoppedOnFor } from '../../../domain/training/cycleStart';
import { validateMesocycleSpec, type MesocycleOutcome, type MesocyclePause, type MesocycleSpec, type MesocycleStatus } from '../../../domain/training/mesocycle';
import { isId, isLocalDate, type LocalDate } from '../../../domain/types';
import type { SqlExecutor, SqlRow } from '../../driver';
import { RepositoryError } from '../common';
import type { MesocycleRecord, MesocycleRepository } from '../mesocycleRepository';
import { readSyncMeta, type SyncRow } from './sqlHelpers';

interface MesocycleRow extends SqlRow, SyncRow {
  readonly routine_id: string;
  readonly start_date: string;
  readonly weeks: number;
  readonly unlimited: number;
  readonly deload_week: number | null;
  readonly block_origin_week: number;
  readonly block_origin_index: number;
  readonly rotation_index: number;
  readonly pauses: string;
  readonly status: string;
  readonly outcome: string | null;
  readonly ended_on: string | null;
  readonly next_weeks?: number | null;
  readonly ramp_up?: number | null;
  readonly max_effort_ignored_block?: number | null;
}

/** Pauses relues strictement : `null` si le texte n'est pas un tableau de pauses bien formées (ligne d'une autre version). */
function parsePauses(text: string): MesocyclePause[] | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (!Array.isArray(raw)) return null;
    const out: MesocyclePause[] = [];
    for (const item of raw as unknown[]) {
      if (item === null || typeof item !== 'object') return null;
      const { from, to, lightWeek } = item as Record<string, unknown>;
      if (typeof from !== 'string' || !isLocalDate(from) || !(to === null || (typeof to === 'string' && isLocalDate(to))) || typeof lightWeek !== 'boolean') return null;
      out.push({ from, to: to as LocalDate | null, lightWeek });
    }
    return out;
  } catch {
    return null;
  }
}

const toRecord = (row: MesocycleRow): MesocycleRecord => {
  const pauses = parsePauses(row.pauses);
  return {
    id: row.id,
    routineId: row.routine_id,
    startDate: row.start_date as LocalDate,
    weeks: row.weeks,
    unlimited: row.unlimited === 1,
    deloadWeek: row.deload_week,
    blockOriginWeek: row.block_origin_week,
    blockOriginIndex: row.block_origin_index,
    rotationIndex: row.rotation_index,
    pauses: pauses ?? [],
    status: row.status as MesocycleStatus,
    outcome: row.outcome as MesocycleOutcome | null,
    endedOn: row.ended_on as LocalDate | null,
    nextWeeks: row.next_weeks ?? null,
    rampUp: row.ramp_up === 1,
    maxEffortIgnoredBlock: row.max_effort_ignored_block ?? null,
    readable: pauses !== null,
    ...readSyncMeta(row),
  };
};

/** Colonnes écrites, dans l'ordre des requêtes. */
const values = (spec: MesocycleSpec): (string | number | null)[] => [
  spec.routineId,
  spec.startDate,
  spec.weeks,
  spec.unlimited ? 1 : 0,
  spec.deloadWeek,
  spec.blockOriginWeek,
  spec.blockOriginIndex,
  spec.rotationIndex,
  JSON.stringify(spec.pauses.map((p) => ({ from: p.from, to: p.to, lightWeek: p.lightWeek }))),
  spec.status,
  spec.outcome,
  spec.endedOn,
  spec.nextWeeks ?? null,
  spec.rampUp === true ? 1 : 0,
  spec.maxEffortIgnoredBlock ?? null,
];

const ACTIVE_ORDER = "WHERE status = 'active' AND deleted_at IS NULL ORDER BY start_date DESC, created_at DESC, id DESC";

export function createMesocycleRepository(db: SqlExecutor, stamper: WriteStamper, ids: IdGenerator = uuidGenerator): MesocycleRepository {
  const read = async (id: string): Promise<MesocycleRow | undefined> => (await db.select<MesocycleRow>('SELECT * FROM mesocycle WHERE id = ?', [id]))[0];
  const reload = async (id: string): Promise<MesocycleRecord> => {
    const row = await read(id);
    if (!row) throw new RepositoryError('not-found', 'mesocycle', id);
    return toRecord(row);
  };
  const check = (spec: MesocycleSpec, id: string): void => {
    // La routine suivie est publiée en colonne `id` : un identifiant non UUID serait refusé à la réception (divergence entre appareils).
    if (!isId(spec.routineId) || !validateMesocycleSpec(spec, DEFAULT_GENERATION_CONFIG)) throw new RepositoryError('invalid', 'mesocycle', id);
  };

  /** Pauses d'un cycle clos au jour `closedOn` : pause en cours terminée ce jour-là ; ligne illisible : texte gardé tel quel. */
  const closedPauses = (row: MesocycleRow, closedOn: LocalDate): string => {
    const record = toRecord(row);
    if (!record.readable) return row.pauses;
    return JSON.stringify(record.pauses.map((p) => (p.to === null ? { ...p, to: p.from > closedOn ? p.from : closedOn } : p)));
  };

  /**
   * Clôture `stopped` au jour `closedOn` de chaque cycle actif sauf `exceptId` (`start`) : un tampon par ligne, chacun suivi aussitôt de
   * son écriture (Y-04, seconde revue, point 2). Rend les identifiants clos, dans l'ordre de récence.
   */
  const closeActive = async (exceptId: string | null, closedOn: LocalDate): Promise<string[]> => {
    const closed: string[] = [];
    for (const other of await db.select<MesocycleRow>(`SELECT * FROM mesocycle ${ACTIVE_ORDER}`)) {
      if (other.id === exceptId) continue;
      const pauses = closedPauses(other, closedOn);
      const stamp = stamper.next();
      await db.execute(
        "UPDATE mesocycle SET status = 'completed', outcome = 'stopped', ended_on = ?, pauses = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?",
        [closedOn, pauses, stamp.at, stamp.deviceId, stamp.hlc, other.id],
      );
      closed.push(other.id);
    }
    return closed;
  };

  /**
   * FIX-0320c (relecture sync-icloud) : le cycle gardé est réaffirmé, valeurs inchangées, au MÊME tampon que les clôtures (un seul hlc
   * pour toutes les écritures finales de `keep`) : ses champs d'état (`status`, `outcome`, `ended_on`, `pauses`) et ceux des cycles clos
   * forment un groupe de même hlc, jamais coupé à la lecture ni à la publication. Deux choix croisés sur deux appareils (chacun garde un
   * cycle différent) ne closent alors jamais les deux lignes : le groupe au hlc le plus grand l'emporte sur les deux lignes à la fois
   * (dernier choix gagnant). Les déclencheurs de capture (0007) ne publient un champ que si sa valeur change : la ligne passe d'abord, dans
   * la même transaction, par une valeur transitoire (tampon antérieur, jamais lue hors de la transaction ni publiée : la file publie la
   * valeur courante), puis revient à ses valeurs au tampon commun. Aucun changement de protocole, de déclencheur ni de migration.
   */
  const unsettle = async (row: MesocycleRow, closedOn: LocalDate): Promise<void> => {
    const transient = stamper.next();
    await db.execute(
      "UPDATE mesocycle SET status = 'completed', outcome = 'stopped', ended_on = ?, pauses = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?",
      [closedOn, `${row.pauses} `, transient.at, transient.deviceId, transient.hlc, row.id],
    );
  };
  /**
   * Écritures finales de `keep` en UNE requête, au tampon pris juste avant (Y-04, seconde revue, point 2 : la première attente après
   * `stamper.next()` est l'écriture ; une coupure de publication ne peut tomber entre les deux). Lignes et pauses lues et calculées avant le
   * tampon. Cycles écartés : `completed`, `stopped`, `ended_on = closedOn`, pauses closes ; cycle gardé : ses valeurs exactes (`pauses`
   * octet pour octet). Une seule instruction : atomique, toutes les lignes au même hlc, déclencheurs de capture ligne par ligne inchangés.
   */
  const settleAll = async (kept: MesocycleRow, closing: readonly { readonly id: string; readonly pauses: string }[], closedOn: LocalDate): Promise<void> => {
    const ids = [kept.id, ...closing.map((c) => c.id)];
    const pauseCases = closing.map(() => 'WHEN ? THEN ?').join(' ');
    const sql = `UPDATE mesocycle SET
        status = CASE WHEN id = ? THEN ? ELSE 'completed' END,
        outcome = CASE WHEN id = ? THEN ? ELSE 'stopped' END,
        ended_on = CASE WHEN id = ? THEN ? ELSE ? END,
        pauses = CASE id WHEN ? THEN ? ${pauseCases} END,
        updated_at = ?, device_id = ?, hlc = ?
      WHERE id IN (${ids.map(() => '?').join(', ')})`;
    const head = [kept.id, kept.status, kept.id, kept.outcome, kept.id, kept.ended_on, closedOn, kept.id, kept.pauses, ...closing.flatMap((c) => [c.id, c.pauses])];
    const stamp = stamper.next();
    await db.execute(sql, [...head, stamp.at, stamp.deviceId, stamp.hlc, ...ids]);
  };

  return {
    async current() {
      const row = (await db.select<MesocycleRow>(`SELECT * FROM mesocycle ${ACTIVE_ORDER} LIMIT 1`))[0];
      return row ? toRecord(row) : null;
    },

    async activeCount() {
      const [row] = await db.select<{ n: number }>("SELECT COUNT(*) AS n FROM mesocycle WHERE status = 'active' AND deleted_at IS NULL");
      return row?.n ?? 0;
    },

    async get(id) {
      const row = await read(id);
      return row && row.deleted_at === null ? toRecord(row) : null;
    },

    async list() {
      const rows = await db.select<MesocycleRow>('SELECT * FROM mesocycle WHERE deleted_at IS NULL ORDER BY start_date DESC, created_at DESC, id DESC');
      return rows.map(toRecord);
    },

    async start(spec, options) {
      const id = options.id ?? ids.next();
      if (!isId(id)) throw new RepositoryError('invalid', 'mesocycle', id);
      check(spec, id);
      if (spec.status !== 'active' || !isLocalDate(options.today)) throw new RepositoryError('invalid', 'mesocycle', id);
      if ((await read(id)) !== undefined) throw new RepositoryError('conflict', 'mesocycle', id);
      // Un seul cycle suivi : les autres actifs sont clos, pause en cours terminée au même jour. CYCLE-0316 (D-1010) : jour de clôture
      // décidé par le domaine (`stoppedOnFor`), jamais une date future.
      await closeActive(null, stoppedOnFor(spec.startDate, options.today));
      const stamp = stamper.next();
      await db.execute(
        `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, next_weeks, ramp_up, max_effort_ignored_block, created_at, updated_at, device_id, hlc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, ...values(spec), stamp.at, stamp.at, stamp.deviceId, stamp.hlc],
      );
      return reload(id);
    },

    async keep(id, options) {
      if (!isLocalDate(options.today) || !Array.isArray(options.closeIds)) throw new RepositoryError('invalid', 'mesocycle', id);
      const row = await read(id);
      if (!row || row.deleted_at !== null) throw new RepositoryError('not-found', 'mesocycle', id);
      // Clôture arrivée entre-temps (synchro) : la question affichée est périmée, rien n'est écrit.
      if (row.status !== 'active') throw new RepositoryError('conflict', 'mesocycle', id);
      // Revue : les cycles clos sont exactement ceux annoncés à la confirmation ; un cycle reçu entre-temps n'est jamais clos sans être dit.
      const announced = new Set(options.closeIds);
      const others = (await db.select<MesocycleRow>(`SELECT * FROM mesocycle ${ACTIVE_ORDER}`)).filter((other) => other.id !== id);
      if (announced.size !== options.closeIds.length || others.length !== announced.size || others.some((other) => !announced.has(other.id))) {
        throw new RepositoryError('conflict', 'mesocycle', id);
      }
      // FIX-0320c (D-1016, D-1010) : clôture au début du cycle gardé, ou au jour même s'il commence plus tard.
      const closedOn = stoppedOnFor(row.start_date as LocalDate, options.today);
      // Pauses de clôture calculées avant tout tampon ; puis valeur transitoire du gardé (son tampon, son écriture) ; puis tampon commun
      // aussitôt suivi de l'unique écriture finale (relecture sync-icloud : même hlc partout ; Y-04 : rien entre tampon et écriture).
      const closing = others.map((other) => ({ id: other.id, pauses: closedPauses(other, closedOn) }));
      await unsettle(row, closedOn);
      await settleAll(row, closing, closedOn);
      return { kept: await reload(id), closedIds: closing.map((c) => c.id), closedOn };
    },

    async closedBefore(startDate) {
      const rows = await db.select<{ n: number }>("SELECT COUNT(*) AS n FROM mesocycle WHERE deleted_at IS NULL AND status = 'completed' AND start_date < ?", [startDate]);
      return rows[0]?.n ?? 0;
    },

    async save(id, spec) {
      const row = await read(id);
      if (!row || row.deleted_at !== null) throw new RepositoryError('not-found', 'mesocycle', id);
      check(spec, id);
      const stamp = stamper.next();
      await db.execute(
        `UPDATE mesocycle SET routine_id = ?, start_date = ?, weeks = ?, unlimited = ?, deload_week = ?, block_origin_week = ?, block_origin_index = ?, rotation_index = ?,
           pauses = ?, status = ?, outcome = ?, ended_on = ?, next_weeks = ?, ramp_up = ?, max_effort_ignored_block = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ?`,
        [...values(spec), stamp.at, stamp.deviceId, stamp.hlc, id],
      );
      return reload(id);
    },
  };
}
