// PLUS-0324 (survivants) : Plus › À propos › Journaux : groupe de filtres et bouton des outils de test, en français littéral.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../../domain/clock';
import { createHlcClock } from '../../../domain/hlc';
import { asEntityId, type DeviceId } from '../../../domain/types';
import { createMemoryFiles } from '../../../platform/files';
import { createLogJournal, createMemoryLogTransport } from '../../../platform/logs';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { LogsScreen } from './LogsScreen';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003f5');

describe('Plus › Journaux (survivants)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clock = createManualClock('2026-12-09T08:12:00.000Z');
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as never, files: createMemoryFiles({ canSave: true }), platform: { runtime: 'tauri', os: 'ios' } });
    const journal = createLogJournal(createMemoryLogTransport([]), { document: null, window: null });
    render(
      <AppContainerProvider container={container}>
        <LogsScreen journal={journal} version={() => Promise.resolve('0.32.0')} />
      </AppContainerProvider>,
    );
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('plus.journaux.liste.filtres : le groupe de filtres s’appelle « Filtrer les entrées »', async () => {
    await screen.findByText('Aucune entrée');
    expect(screen.getByRole('group', { name: 'Filtrer les entrées' })).toBeInTheDocument();
  });

  it('plus.journaux.outils.outils : le bouton des outils s’appelle « Outils de test »', async () => {
    await screen.findByText('Aucune entrée');
    expect(screen.getByRole('button', { name: 'Outils de test' })).toBeInTheDocument();
  });
});
