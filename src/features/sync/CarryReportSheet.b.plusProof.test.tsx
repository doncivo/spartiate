// PLUS-0324 (lot B, preuves strictes) : feuille du compte rendu du changement d'époque : bouton « Fermer ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { EpochCarryReport } from '../../domain/sync/epochCarryReport';
import type { DeviceId, IsoDateTime } from '../../domain/types';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { tCarry } from '../../i18n/syncCarryReportText';
import { CarryReportSheet } from './CarryReportSheet';

const ME = '11111111-1111-4111-8111-111111111111' as DeviceId;
const PC = '22222222-2222-4222-8222-222222222222' as DeviceId;
const DEVICES: readonly SyncDeviceStatus[] = [
  { deviceId: ME, platform: 'ios', self: true, lastReadAt: null, status: 'active' },
  { deviceId: PC, platform: 'windows', self: false, lastReadAt: null, status: 'active' },
];
const REPORT: EpochCarryReport = {
  id: 1,
  epoch: '2-x',
  cause: 'restore',
  reporter: ME,
  opener: PC,
  mode: 'replace',
  createdAt: '2026-10-18T14:05:00.000Z' as IsoDateTime,
  acknowledgedAt: null,
  banner: true,
  damaged: false,
  authors: [],
  restored: [],
  recreated: [],
  parentReplaced: [],
  overflow: 0,
  overflowBy: { restored: 0, recreated: 0, parentReplaced: 0 },
};

afterEach(cleanup);

describe('Compte rendu du changement d’époque', () => {
  it('plus.synchro.compte-rendu.feuille-fermer : la feuille propose « Fermer »', () => {
    render(<CarryReportSheet report={REPORT} devices={DEVICES} onClose={() => undefined} onSeen={() => Promise.resolve()} seenFailed={false} />);
    expect(screen.getByText(tCarry('close'))).toBeInTheDocument();
  });
});
