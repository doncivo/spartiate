import type { ConflictFieldTarget, Repositories, StoredConflict } from '../../db/repositories';
import { nowIso } from '../../domain/clock';
import { childDeletion, conflictTarget, decideRestore, isDeletionColumn, parentTableOf, type ConflictRowState, type RestoreDecision, type RestoreRefusal } from '../../domain/sync/conflictRestore';
import type { SyncValue } from '../../domain/sync/format';
import { hlcIso } from '../../domain/sync/parse';
import { SYNC_CATALOGUE, type SyncCatalogue, type SyncColumn, type SyncTable } from '../../domain/sync/syncTables';
import type { DeviceId, Hlc, IsoDateTime } from '../../domain/types';
import { defaultSyncLogger, type SyncLogger } from '../../sync';
import type { AppContainer } from '../app/container';
import type { UndoableCommand, UndoOutcome } from '../app/undo';
import { announceLocalChanges } from './remoteChanges';

export { conflictTarget, type RestoreRefusal } from '../../domain/sync/conflictRestore';

/**
 * Journal des conflits et restauration de la valeur écartée (Y-04 ; ADR 0011, sections 4.2, 4.3 et 5.4 ; decisions.md, Y-04 D1 à D3).
 * Les règles (cible du catalogue, refus, valeur déjà en place, conflit de suppression) sont dans `src/domain/sync/conflictRestore.ts` ;
 * ce module lit la base, applique la décision et pose l'annulation.
 *
 * - Liste : récents d'abord, 50 conflits **visibles** par page, 12 derniers mois ; seuls les champs `conflictVisible` du catalogue ;
 *   une ligne illisible est isolée et comptée (signalée à l'écran) ; titre lu au moment de l'affichage ; refus certain (ligne ou parent
 *   disparu, valeur invalide) recalculé à chaque lecture, affiché en permanence tant que l'état reste bloqué (exigence d'Ali).
 * - « Restaurer » (un clic) : **une seule transaction** : nouvelle écriture locale par le `WriteStamper` (les déclencheurs posent la
 *   base = horloge courante du champ et l'entrée de `sync_outbox`), échéances des rappels recalculées si la date ou l'heure change,
 *   `restored = 1`, `resolved_at`. État d'une tâche : par terminer / rouvrir (date de fin, occurrence suivante d'une série). Conflit
 *   « supprimé / modifié » : l'élément est restauré (tâche : cas d'usage de la corbeille T-08, rappels compris). Annulable 5 s
 *   (`syncRestore`), avec son parent et les lignes supprimés par le même geste (SY-1 ; sinon `parent-gone` ou `incomplete`) ; refusée (`'stale'`) si le champ a changé depuis.
 * - Sûreté (critère 9) : table et colonne cherchées dans le catalogue (jamais le texte de la ligne de journal dans une requête), colonnes
 *   `conflictVisible` seulement, valeur validée par `isValidValue` ; le journal technique ne reçoit que table, champ et issue.
 */

export const CONFLICTS_PAGE_SIZE = 50;
/** Conflits listés : 12 derniers mois (la purge est celle de Y-02). */
const LIST_WINDOW_MS = 365 * 86_400_000;

export type RestoreResult =
  | { readonly status: 'restored' }
  | { readonly status: 'already' }
  | { readonly status: 'refused'; readonly reason: RestoreRefusal }
  /** Erreur inattendue (base) : rien n'est écrit (transaction annulée). */
  | { readonly status: 'failed' };

export interface ConflictSideView {
  readonly value: SyncValue;
  readonly device: DeviceId;
  readonly hlc: Hlc;
  /** Instant de la valeur, tiré de son hlc. */
  readonly at: IsoDateTime;
  /** Titre de l'élément désigné par une valeur d'identifiant (projet, objectif…), s'il existe encore. */
  readonly ref: string | null;
}

export interface ConflictView {
  readonly id: number;
  readonly table: SyncTable;
  readonly column: SyncColumn;
  readonly rowId: string;
  /** Titre de l'élément (ou de son parent pour un jour de routine, la cible d'un rappel) ; null : pas de titre propre. */
  readonly title: string | null;
  readonly itemState: ConflictRowState;
  readonly kept: ConflictSideView;
  readonly discarded: ConflictSideView;
  readonly detectedAt: IsoDateTime;
  /** Date de la restauration (D2) ; null : pas encore restaurée. */
  readonly restoredAt: IsoDateTime | null;
  readonly restored: boolean;
  /** Refus certain d'une restauration, montré en permanence sur la ligne (null : restaurable). */
  readonly blocked: RestoreRefusal | null;
}

export interface ConflictPage {
  readonly items: readonly ConflictView[];
  readonly hasMore: boolean;
  /** Lignes du journal illisibles (contenu altéré) parmi celles parcourues : signalées, jamais affichées. */
  readonly unreadable: number;
}

export type SyncConflictDeps = Pick<AppContainer, 'clock' | 'ids' | 'data' | 'undo'> & { readonly logger?: SyncLogger; readonly catalogue?: SyncCatalogue };

export interface SyncConflictUseCases {
  /** `pages` pages de 50 conflits ; rejette si la lecture échoue (l'écran l'affiche). */
  list(pages: number): Promise<ConflictPage>;
  /** Restaure la valeur écartée ; ne rejette jamais (échec : `failed`). */
  restore(conflictId: number): Promise<RestoreResult>;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Avis de changement (restauration, annulation) : l'écran relit le journal, où qu'ait eu lieu l'action (bandeau « Annuler », Ctrl+Z).
// ---------------------------------------------------------------------------------------------------------------------------------

/** Changement du journal : restauration tentée, ou annulation d'une restauration (le message de succès de la ligne n'a plus lieu d'être). */
export interface ConflictChange {
  readonly conflictId: number;
  readonly kind: 'restore' | 'undone';
}

const listeners = new WeakMap<object, Set<(change: ConflictChange) => void>>();

/** Écoute les changements du journal de ce conteneur (restauration, annulation). */
export function subscribeConflictChanges(owner: object, listener: (change: ConflictChange) => void): () => void {
  const set = listeners.get(owner) ?? new Set<(change: ConflictChange) => void>();
  set.add(listener);
  listeners.set(owner, set);
  return () => set.delete(listener);
}

function notifyConflictChanges(owner: object, change: ConflictChange): void {
  for (const listener of listeners.get(owner) ?? []) listener(change);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Lecture et application d'une décision
// ---------------------------------------------------------------------------------------------------------------------------------

/** Décision du domaine, avec ce qu'il faut pour l'appliquer et l'annuler. */
interface Plan {
  readonly decision: RestoreDecision;
  readonly previous: SyncValue;
  /** SY-1 : élément à rétablir et tout ce que le même geste avait supprimé ; la ligne du conflit seule dans les autres cas. */
  readonly targets: readonly ConflictFieldTarget[];
}

/** Colonne `deleted_at` publiée d'une table ; absente : ses lignes ne se suppriment pas. */
const deletionColumnOf = (catalogue: SyncCatalogue, table: SyncTable): SyncColumn | undefined => catalogue.column(table.name, 'deleted_at');

/**
 * SY-1 : remonte les parents supprimés par le même geste que `from` (même hlc sur `deleted_at` : les dépôts tamponnent un geste une seule
 * fois). `blocked` : état du premier parent disparu autrement (supprimé par un autre geste, purgé, absent) ; null si rien ne s'y oppose.
 */
async function deletionRoot(repos: Repositories, catalogue: SyncCatalogue, from: ConflictFieldTarget, gesture: Hlc | null): Promise<{ readonly root: ConflictFieldTarget; readonly blocked: ConflictRowState | null }> {
  let root = from;
  for (;;) {
    let next: ConflictFieldTarget | null = null;
    for (const relation of root.table.parents) {
      const key = catalogue.column(root.table.name, relation.column);
      const table = catalogue.table(relation.table);
      const column = table && deletionColumnOf(catalogue, table);
      if (!key || !table || !column) continue;
      const parentId = (await repos.syncConflicts.fieldState(root.table, key, root.rowId)).value;
      if (typeof parentId !== 'string') continue;
      const parent = await repos.syncConflicts.fieldState(table, column, parentId);
      if (parent.row === 'live') continue;
      if (parent.row !== 'deleted' || parent.hlc !== gesture) return { root, blocked: parent.row };
      next = { table, column, rowId: parentId };
    }
    if (!next) return { root, blocked: null };
    root = next;
  }
}

/**
 * SY-1 : `root` et toutes les lignes qui en dépendent, supprimées par le même geste ; `incomplete` : une autre ligne supprimée en dépend
 * sans qu'on sache si elle l'a été par ce geste (suppression d'une version antérieure, un tampon par ligne).
 */
async function deletedTogether(repos: Repositories, catalogue: SyncCatalogue, root: ConflictFieldTarget, gesture: Hlc | null): Promise<{ readonly targets: readonly ConflictFieldTarget[]; readonly incomplete: boolean }> {
  const group = [root];
  const others: (Hlc | null)[] = [];
  for (let i = 0; i < group.length; i += 1) {
    const parent = group[i] as ConflictFieldTarget;
    for (const relation of catalogue.childRelations(parent.table.name)) {
      const key = catalogue.column(relation.table.name, relation.column);
      const column = deletionColumnOf(catalogue, relation.table);
      if (!key || !column) continue;
      for (const rowId of await repos.syncConflicts.deletedChildren(relation.table, key, parent.rowId)) {
        const { hlc } = await repos.syncConflicts.fieldState(relation.table, column, rowId);
        if (childDeletion(hlc, gesture, false) === 'same') group.push({ table: relation.table, column, rowId });
        else others.push(hlc);
      }
    }
  }
  return { targets: group, incomplete: others.some((hlc) => childDeletion(hlc, gesture, group.length > 1) === 'unknown') };
}

/** Ce que ferait « Restaurer » maintenant (lecture seule : sert aussi au refus affiché en permanence). */
async function planRestore(repos: Repositories, catalogue: SyncCatalogue, table: SyncTable, column: SyncColumn, conflict: StoredConflict): Promise<Plan> {
  const current = await repos.syncConflicts.fieldState(table, column, conflict.rowId);
  const own: ConflictFieldTarget = { table, column, rowId: conflict.rowId };
  if (isDeletionColumn(column) && current.row === 'deleted') {
    const { root, blocked } = await deletionRoot(repos, catalogue, own, current.hlc);
    const { targets, incomplete } = await deletedTogether(repos, catalogue, root, current.hlc);
    return { decision: decideRestore({ column, discarded: conflict.discardedValue, row: current.row, current: current.value, parent: blocked, incomplete }), previous: current.value, targets };
  }
  const parentTable = parentTableOf(catalogue, table, column);
  const parent = parentTable && typeof conflict.discardedValue === 'string' ? await repos.syncConflicts.rowState(parentTable, conflict.discardedValue) : null;
  return { decision: decideRestore({ column, discarded: conflict.discardedValue, row: current.row, current: current.value, parent }), previous: current.value, targets: [own] };
}

/** Ce qu'une restauration a écrit, pour l'annuler : champs touchés (la ligne du conflit, ou tout le geste) et leur horloge commune. */
interface Written {
  readonly targets: readonly ConflictFieldTarget[];
  readonly after: Hlc | null;
}

/** Écrans déjà montés (historique, « Séance du jour », nutrition) : relus, comme après une suppression locale. */
const announceTargets = (targets: readonly ConflictFieldTarget[]): void => announceLocalChanges([...new Set(targets.map((target) => target.table.name))]);

/** Écrit une valeur par une écriture tamponnée (générique : aucune règle de table ; tables et colonnes viennent du catalogue injecté). */
async function writeValue(repos: Repositories, targets: readonly ConflictFieldTarget[], value: SyncValue): Promise<Written> {
  await repos.syncConflicts.writeFields(targets, value);
  const first = targets[0];
  return { targets, after: first ? (await repos.syncConflicts.fieldState(first.table, first.column, first.rowId)).hlc : null };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Cas d'usage
// ---------------------------------------------------------------------------------------------------------------------------------

export function createSyncConflictUseCases(deps: SyncConflictDeps): SyncConflictUseCases {
  const logger = deps.logger ?? defaultSyncLogger;
  const catalogue = deps.catalogue ?? SYNC_CATALOGUE;
  /** Journal technique : table et champ du catalogue, issue ; jamais une valeur ni un nom reçu (section 2.3). */
  const log = (target: { table: SyncTable; column: SyncColumn } | null, outcome: string): void =>
    logger.log('conflict-restore', { table: target?.table.name ?? 'unknown', field: target?.column.name ?? 'unknown', outcome });

  const undoCommand = (conflict: StoredConflict, table: SyncTable, column: SyncColumn, plan: Plan, written: Written): UndoableCommand => ({
    kind: 'syncRestore',
    count: 1,
    async undo(): Promise<UndoOutcome> {
      const result = await deps.data.transaction(async (repos): Promise<UndoOutcome> => {
        // Champ modifié depuis la restauration (autre action, synchro), sur l'une des lignes rétablies : rien n'est écrasé.
        for (const target of written.targets) {
          const current = await repos.syncConflicts.fieldState(target.table, target.column, target.rowId);
          if (current.hlc === null || current.hlc !== written.after) return 'stale';
        }
        await writeValue(repos, written.targets, plan.previous);
        await repos.syncConflicts.markRestored(conflict.id, null);
        return 'undone';
      });
      if (result === 'undone') {
        log({ table, column }, 'undone');
        announceTargets(written.targets);
        notifyConflictChanges(deps.data, { conflictId: conflict.id, kind: 'undone' });
      }
      return result;
    },
  });

  /** Conflits visibles du journal, jusqu'à `wanted` (page complétée après le filtre des champs visibles). */
  const visibleConflicts = async (since: IsoDateTime, wanted: number): Promise<{ shown: { conflict: StoredConflict; table: SyncTable; column: SyncColumn }[]; unreadable: number }> => {
    let fetch = wanted;
    for (;;) {
      const rows = await deps.data.repos.syncConflicts.listLog(since, fetch);
      const shown: { conflict: StoredConflict; table: SyncTable; column: SyncColumn }[] = [];
      let unreadable = 0;
      for (const row of rows) {
        if (!row.conflict) {
          unreadable += 1;
          continue;
        }
        const target = conflictTarget(catalogue, row.conflict);
        if (target && shown.length < wanted) shown.push({ conflict: row.conflict, ...target });
      }
      if (shown.length >= wanted || rows.length < fetch) return { shown, unreadable };
      fetch *= 2;
    }
  };

  return {
    async list(pages) {
      const since = new Date(deps.clock.nowMs() - LIST_WINDOW_MS).toISOString() as IsoDateTime;
      const limit = Math.max(1, pages) * CONFLICTS_PAGE_SIZE;
      const { shown: found, unreadable } = await visibleConflicts(since, limit + 1);
      const hasMore = found.length > limit;
      const shown = found.slice(0, limit);
      const repos = deps.data.repos;
      const items = shown.map((s) => ({ table: s.table, rowId: s.conflict.rowId }));
      // Valeurs d'identifiant (projet, objectif…) : titre de l'élément désigné.
      const refs = shown.flatMap((s) => {
        const parent = parentTableOf(catalogue, s.table, s.column);
        if (!parent) return [];
        return [s.conflict.keptValue, s.conflict.discardedValue].filter((v): v is string => typeof v === 'string').map((rowId) => ({ table: parent, rowId }));
      });
      const described = await repos.syncConflicts.describe([...items, ...refs]);
      const views: ConflictView[] = [];
      for (const { conflict, table, column } of shown) {
        const info = described.get(`${table.name}|${conflict.rowId}`) ?? { state: 'missing' as const, title: null };
        const parent = parentTableOf(catalogue, table, column);
        const side = (value: SyncValue, device: string, hlc: Hlc): ConflictSideView => ({
          value,
          device: device as DeviceId,
          hlc,
          at: hlcIso(hlc),
          ref: parent && typeof value === 'string' ? (described.get(`${parent.name}|${value}`)?.title ?? null) : null,
        });
        let blocked: RestoreRefusal | null = null;
        if (!conflict.restored) {
          const plan = await planRestore(repos, catalogue, table, column, conflict);
          blocked = plan.decision.kind === 'refused' ? plan.decision.reason : null;
        }
        views.push({
          id: conflict.id,
          table,
          column,
          rowId: conflict.rowId,
          title: info.title,
          itemState: info.state,
          kept: side(conflict.keptValue, conflict.keptDevice, conflict.keptHlc),
          discarded: side(conflict.discardedValue, conflict.discardedDevice, conflict.discardedHlc),
          detectedAt: conflict.detectedAt,
          restoredAt: conflict.restored ? conflict.resolvedAt : null,
          restored: conflict.restored,
          blocked,
        });
      }
      return { items: views, hasMore, unreadable };
    },

    async restore(conflictId) {
      let target: { table: SyncTable; column: SyncColumn } | null = null;
      try {
        const result = await deps.data.transaction(async (repos): Promise<{ result: RestoreResult; command: UndoableCommand | null; written?: Written }> => {
          const conflict = await repos.syncConflicts.getConflict(conflictId);
          if (!conflict) return { result: { status: 'refused', reason: 'row-gone' }, command: null };
          if (conflict === 'unreadable') return { result: { status: 'refused', reason: 'invalid' }, command: null };
          target = conflictTarget(catalogue, conflict);
          if (!target) return { result: { status: 'refused', reason: 'invalid' }, command: null };
          const { table, column } = target;
          if (conflict.restored) return { result: { status: 'already' }, command: null };
          const plan = await planRestore(repos, catalogue, table, column, conflict);
          const now = nowIso(deps.clock);
          switch (plan.decision.kind) {
            case 'refused':
              return { result: { status: 'refused', reason: plan.decision.reason }, command: null };
            case 'already':
              // L'autre appareil a déjà restauré (ou la valeur est revenue) : aucune écriture, conflit résolu (critère 10).
              await repos.syncConflicts.markRestored(conflict.id, now);
              return { result: { status: 'already' }, command: null };
            case 'write': {
              const written = await writeValue(repos, plan.targets, conflict.discardedValue);
              await repos.syncConflicts.markRestored(conflict.id, now);
              return { result: { status: 'restored' }, command: undoCommand(conflict, table, column, plan, written) };
            }
            case 'element': {
              // SY-1 : la séance et ses séries, la fiche et ses portions… reviennent ensemble (le geste qui les avait supprimées).
              const written = await writeValue(repos, plan.targets, plan.decision.deleted ? conflict.discardedValue : null);
              await repos.syncConflicts.markRestored(conflict.id, now);
              return { result: { status: 'restored' }, command: undoCommand(conflict, table, column, plan, written), written };
            }
          }
        });
        if (result.command) deps.undo.push(result.command);
        if (result.written) announceTargets(result.written.targets);
        log(target, result.result.status === 'refused' ? result.result.reason : result.result.status);
        notifyConflictChanges(deps.data, { conflictId, kind: 'restore' });
        return result.result;
      } catch (error) {
        log(target, 'failed');
        logger.log('conflict-restore-error', { name: error instanceof Error ? error.name : 'unknown' });
        return { status: 'failed' };
      }
    },
  };
}
