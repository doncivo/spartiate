// PLUS-0324 (lot B, preuves strictes) : résumé court de l'état de synchro (liste de Plus) : iCloud arrêté, attente prolongée.
import { describe, expect, it } from 'vitest';
import { WAITING_ICLOUD_LONG_MS } from '../../domain/sync/limits';
import type { IsoDateTime } from '../../domain/types';
import { t } from '../../i18n';
import type { SyncStatus } from '../../platform/sync/types';
import { createFakeSyncService } from './testKit';
import { statusLineShort } from './syncText';

const NOW_MS = Date.parse('2026-12-09T08:00:00.000Z');

function waiting(patch: Partial<SyncStatus>): SyncStatus {
  return createFakeSyncService({ phase: 'waiting-icloud', ...patch }).status();
}

describe('Résumé court de l’état de synchro', () => {
  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur-icloud-arrete : iCloud arrêté', () => {
    expect(statusLineShort(waiting({ cloudStopped: true }), NOW_MS)).toBe(t('sync.status.icloudStoppedShort'));
  });

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur-incomplete : attente d’iCloud prolongée', () => {
    const since = new Date(NOW_MS - WAITING_ICLOUD_LONG_MS - 60_000).toISOString() as IsoDateTime;
    expect(statusLineShort(waiting({ lastSyncAt: since }), NOW_MS)).toBe(t('sync.status.waitingIcloudLongShort'));
  });
});
