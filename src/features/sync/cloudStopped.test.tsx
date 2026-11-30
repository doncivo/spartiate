// SYNC-0315 : textes de l'attente d'iCloud. iCloud arrêté (PC, iPhone) : phrase propre, prioritaire même au-delà de 24 h, forme courte
// « iCloud arrêté » dans la liste de Plus et la barre latérale ; fichiers en attente sans arrêt : « en cours de téléchargement ».
import { describe, expect, it } from 'vitest';
import { WAITING_ICLOUD_LONG_MS } from '../../domain/sync/limits';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { t } from '../../i18n';
import { INITIAL_STATUS, type SyncStatus } from '../../platform/sync/types';
import { statusLine, statusLineShort } from './syncText';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000f5');
const LAST = '2026-11-20T05:51:00.000Z' as IsoDateTime;
const last = Date.parse(LAST);
const self = (platform: 'windows' | 'ios') => [{ deviceId: SELF, platform, self: true, lastReadAt: null, status: 'active' as const }];
const waiting = (patch: Partial<SyncStatus> = {}): SyncStatus => ({ ...INITIAL_STATUS, phase: 'waiting-icloud', lastSyncAt: LAST, pendingFiles: ['aaaaaaaa/e0001-x/j-00000001.spj'], devices: self('windows'), ...patch });

describe('attente d’iCloud : arrêté ou téléchargement', () => {
  it('textes du catalogue', () => {
    expect(t('sync.status.icloudStoppedWindows')).toBe('iCloud arrêté : ouvre iCloud pour Windows, la synchro reprendra seule');
    expect(t('sync.status.icloudStoppedIos')).toBe('iCloud arrêté : vérifie qu’iCloud Drive est activé dans Réglages');
    expect(t('sync.status.icloudStoppedShort')).toBe('iCloud arrêté');
    expect(t('sync.status.downloading')).toBe('Fichiers en cours de téléchargement depuis iCloud');
  });

  it('iCloud arrêté : phrase de la plateforme, avant et après 24 h ; forme courte', () => {
    const now = last + 60_000;
    expect(statusLine(waiting({ cloudStopped: true }), now)).toBe(t('sync.status.icloudStoppedWindows'));
    expect(statusLine(waiting({ cloudStopped: true, devices: self('ios') }), now)).toBe(t('sync.status.icloudStoppedIos'));
    expect(statusLine(waiting({ cloudStopped: true }), last + WAITING_ICLOUD_LONG_MS)).toBe(t('sync.status.icloudStoppedWindows'));
    expect(statusLineShort(waiting({ cloudStopped: true }), now)).toBe(t('sync.status.icloudStoppedShort'));
  });

  it('fichiers en attente sans arrêt : « en cours de téléchargement » ; au-delà de 24 h, l’attente prolongée garde sa phrase', () => {
    const now = last + 60_000;
    expect(statusLine(waiting(), now)).toBe(t('sync.status.downloading'));
    expect(statusLine(waiting(), last + WAITING_ICLOUD_LONG_MS)).toBe(t('sync.status.waitingIcloudLongWindows'));
    // Sans fichier en attente (code `cloud-pending` seul) : la cause d'iCloud, inchangée.
    expect(statusLine(waiting({ pendingFiles: [], errorCode: 'cloud-pending' }), now)).toBe(t('sync.status.errorCloud'));
  });
});
