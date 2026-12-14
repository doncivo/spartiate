import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncSettingsSection } from '../sync/SyncSettingsSection';
import { createFakeSyncService } from '../sync/testKit';
import { PlusAdvanced } from './PlusAdvanced';

/** PLUS-0324 (relecture sync-icloud) : zone Avancé seule à l'accueil de Plus ; présentation seulement, la synchro ne change pas. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c5');
const clock = createManualClock('2026-12-09T08:00:00.000Z');
const RESET = 'Réinitialiser la synchronisation avec une nouvelle clé';

async function boundPlatform() {
  const platform = createMemorySyncPlatform();
  await platform.folder.choose();
  await platform.bindDevice(DEVICE);
  await platform.key.create();
  return platform;
}
function mount(platform: Awaited<ReturnType<typeof boundPlatform>>, phase: 'needs-pairing' | 'idle', both: boolean) {
  const sync = createFakeSyncService({ phase, lastSyncAt: '2026-12-09T07:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
  const syncNow = vi.spyOn(sync, 'syncNow');
  const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as DataAccess, sync, syncPlatform: platform });
  render(
    <AppContainerProvider container={container}>
      {both && <SyncSettingsSection heading={false} showStatus={false} showPairing={false} forget="hidden" />}
      <PlusAdvanced />
    </AppContainerProvider>,
  );
  return syncNow;
}
const keyArrivedCalls = (spy: ReturnType<typeof mount>): number => spy.mock.calls.filter(([reason]) => reason === 'key-arrived').length;
const settle = (): Promise<void> => act(async () => { await new Promise((r) => setTimeout(r, 50)); });

describe('PlusAdvanced : cycle « key-arrived » (relecture sync)', () => {
  afterEach(() => cleanup());

  it('zone Avancé seule (accueil de Plus, Sources fermé) : la clé arrivée lance un cycle', async () => {
    const spy = mount(await boundPlatform(), 'needs-pairing', false);
    await settle();
    expect(keyArrivedCalls(spy)).toBe(1);
  });

  it('Sources et zone Avancé montés ensemble : un seul cycle', async () => {
    const spy = mount(await boundPlatform(), 'needs-pairing', true);
    await settle();
    expect(keyArrivedCalls(spy)).toBe(1);
  });
});

describe('PlusAdvanced : « Réinitialiser » après « Oublier » (relecture sync)', () => {
  afterEach(() => cleanup());

  it('oublier le dossier cache « Réinitialiser » ; rechoisir un dossier dans Sources le rend visible sans remontage', async () => {
    mount(await boundPlatform(), 'idle', true);
    expect(await screen.findByRole('button', { name: RESET })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Oublier le dossier iCloud Drive' }));
    fireEvent.change(await screen.findByPlaceholderText('OUBLIER'), { target: { value: 'OUBLIER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oublier' }));
    await settle();
    expect(screen.queryByRole('button', { name: RESET })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' }));
    expect(await screen.findByRole('button', { name: RESET })).toBeInTheDocument();
  });
});
