// SYNC-0315 (constat d'Ali du 30/11) : « iCloud arrêté » distingué de « fichiers en cours de téléchargement ». Rust marque `cloudStopped`
// le scan ou la page de lecture quand iCloud est arrêté pendant le cycle ; le moteur le relève (`observeCloud`) et le statut le porte pour
// ce cycle seulement.
import { describe, expect, it } from 'vitest';
import { INITIAL_STATUS, type FolderScan, type ReadPage, type SyncPlatform } from '../platform/sync/types';
import { observeCloud } from './cloudObserver';
import { statusFromFacts, type CycleFacts } from './status';

const page = (patch: Partial<ReadPage> = {}): ReadPage => ({ records: [], next: { segment: 0, record: 0 }, status: 'cloud-pending', ...patch });
const scan = (patch: Partial<FolderScan> = {}): FolderScan => ({ devices: [], ignored: 0, totalBytes: 0, tooManyDevices: false, incomplete: false, ...patch } as FolderScan);

function platform(results: { scan: FolderScan; page: ReadPage }): SyncPlatform {
  return {
    available: () => true,
    scan: async () => results.scan,
    readJournal: async () => results.page,
    readSnapshot: async () => results.page,
    other: 'gardé',
  } as unknown as SyncPlatform;
}

describe('observeCloud', () => {
  it('relève `cloudStopped` sur le scan et sur les pages, garde les autres membres', async () => {
    const seen = { cloudStopped: false };
    const wrapped = observeCloud(platform({ scan: scan(), page: page() }), seen);
    await wrapped.scan({ keep: [] });
    await wrapped.readJournal({ deviceId: 'x', epoch: 'e', from: { segment: 0, record: 0 } } as never);
    expect(seen.cloudStopped).toBe(false);
    expect((wrapped as unknown as { other: string }).other).toBe('gardé');
    expect(wrapped.available()).toBe(true);
    const stopped = observeCloud(platform({ scan: scan(), page: page({ cloudStopped: true }) }), seen);
    await stopped.readSnapshot({ deviceId: 'x', epoch: 'e', seq: 1, fromRecord: 0 } as never);
    expect(seen.cloudStopped).toBe(true);
    const seen2 = { cloudStopped: false };
    await observeCloud(platform({ scan: scan({ cloudStopped: true }), page: page() }), seen2).scan({ keep: [] });
    expect(seen2.cloudStopped).toBe(true);
  });
});

describe('statut', () => {
  const facts = (patch: Partial<CycleFacts> = {}): CycleFacts => ({ outcome: 'done', errorCode: null, pendingFiles: ['a/state.spx'], devices: [], keyMismatch: false, ...patch });
  const extra = { folderLabel: null, lastSyncAt: null, conflictsThisWeek: 0 };
  it('iCloud arrêté pendant ce cycle : `cloudStopped` ; cycle suivant sans arrêt : retiré', () => {
    const stopped = statusFromFacts(INITIAL_STATUS, facts({ cloudStopped: true }), extra);
    expect(stopped.phase).toBe('waiting-icloud');
    expect(stopped.cloudStopped).toBe(true);
    const next = statusFromFacts(stopped, facts(), extra);
    expect(next.phase).toBe('waiting-icloud');
    expect('cloudStopped' in next).toBe(false);
  });
});
