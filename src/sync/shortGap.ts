import { compareCursors } from '../domain/sync/epoch';
import type { EpochId, PublishedDeviceState, RecordCursor } from '../domain/sync/format';
import type { SnapshotCandidate } from '../domain/sync/retention';
import type { DeviceId } from '../domain/types';
import type { ApplyContext } from './apply';
import type { SyncDeps } from './deps';
import { pickEligible, snapshotCandidates, type ForgetCoverage } from './eligible';
import { loadSnapshot, mergeSnapshot } from './snapshot';

/**
 * SYNC-0321 (BL-218 ; ADR 0011 avenant 42, règle 3 ; D-1039) : arrêt de lecture sur un segment **clos** plus court que son nombre annoncé
 * (`short`) ou sur une ligne illisible (`truncated`). Comblé par l'instantané éligible le plus récent dont la couverture de cet auteur dépasse
 * la position d'arrêt, appliqué par la fusion ordinaire ; seul le curseur de cet auteur avance (jamais reculé). Chargé à la demande.
 */
export interface StoppedRead {
  readonly id: DeviceId;
  readonly at: RecordCursor;
}

export type ShortGapOutcome = 'resumed' | 'uncovered' | 'cloud-pending';

/** Arrêts déjà journalisés, par journal (le cycle tourne toutes les 25 s : une ligne par arrêt, jamais une par cycle). */
const noted = new WeakMap<object, Set<string>>();

/** Journal de l'arrêt : appareil, segment, numéro et, pour une ligne illisible, la raison (`utf8`, `frame`, `decrypt`, `json`). Nombres seulement. */
export function noteStoppedRead(logger: SyncDeps['logger'], event: 'segment-short-gap' | 'segment-record-unreadable', id: DeviceId, at: RecordCursor, why: string | null): void {
  const seen = noted.get(logger) ?? new Set<string>();
  noted.set(logger, seen);
  const key = `${event}|${id}|${String(at.segment)}:${String(at.record)}`;
  if (seen.has(key)) return;
  seen.add(key);
  logger.log(event, { device: id, segment: at.segment, record: at.record, ...(why !== null ? { why } : {}) });
}

/** Candidat dont la couverture de `id` (même époque) dépasse `at`. */
function coversBeyond(candidate: SnapshotCandidate, id: DeviceId, epoch: EpochId, at: RecordCursor): boolean {
  const end = candidate.end;
  if (typeof end !== 'object') return false;
  const cover = end.covers.get(id);
  return cover !== undefined && cover.epoch === epoch && compareCursors({ segment: cover.segment, record: cover.record }, at) > 0;
}

export async function resumeStoppedRead(
  deps: SyncDeps,
  input: {
    readonly epoch: EpochId;
    readonly stopped: StoppedRead;
    readonly states: readonly PublishedDeviceState[];
    readonly coverage: ForgetCoverage;
    readonly knows: ApplyContext['knows'];
    readonly onRemoteChanges: (touched: Map<string, Set<string>>) => void;
    readonly pending: Set<string>;
  },
): Promise<ShortGapOutcome> {
  const { epoch, stopped } = input;
  const all = await snapshotCandidates(deps, epoch, input.states, input.coverage);
  const excluded = new Set<DeviceId>();
  for (;;) {
    const covering = all.filter((c) => !excluded.has(c.state.deviceId) && (c.end === 'cloud-pending' || coversBeyond(c, stopped.id, epoch, stopped.at)));
    const pick = pickEligible(covering, input.coverage, epoch, excluded);
    if (pick.kind === 'waiting') return 'cloud-pending';
    if (pick.kind !== 'ok') {
      deps.logger.log('segment-gap-uncovered', { device: stopped.id, segment: stopped.at.segment, record: stopped.at.record });
      return 'uncovered';
    }
    const { author, seq } = pick.end;
    excluded.add(author);
    const loaded = await loadSnapshot(deps, author, epoch, seq);
    if (loaded === 'cloud-pending') {
      input.pending.add(`${String(author).slice(0, 8)}/${epoch}/snapshot`);
      return 'cloud-pending';
    }
    if (!loaded) continue;
    const cover = pick.end.covers.get(stopped.id);
    if (!cover) continue;
    const now = new Date(deps.clock.nowMs()).toISOString() as Parameters<typeof mergeSnapshot>[2]['now'];
    const result = await mergeSnapshot(deps, loaded, { catalogue: deps.catalogue, localSv: deps.sv, remoteSv: loaded.end.sv, writer: author, now, knows: input.knows, logger: deps.logger }, undefined, async (tx) => {
      const row = (await tx.sync.getStates()).find((r) => r.deviceId === stopped.id);
      const current: RecordCursor = row?.epoch === epoch ? { segment: row.cursorSegment, record: row.cursorRecord } : { segment: 0, record: 0 };
      if (compareCursors({ segment: cover.segment, record: cover.record }, current) > 0) {
        await tx.sync.saveState(stopped.id, { epoch, cursorSegment: cover.segment, cursorRecord: cover.record, ackHlc: cover.hlc });
      }
    });
    if (result === 'clock-ahead') continue;
    if (result.touched.size > 0) input.onRemoteChanges(result.touched);
    deps.logger.log('segment-gap-resumed', { device: stopped.id, author, seq });
    return 'resumed';
  }
}
