import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../../domain/clock';
import { createHlcClock } from '../../../domain/hlc';
import { asEntityId, type DeviceId } from '../../../domain/types';
import { tLogs } from '../../../i18n/logsText';
import { createMemoryFiles } from '../../../platform/files';
import { createLogJournal, createMemoryLogTransport } from '../../../platform/logs';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { LogsScreen } from './LogsScreen';
import { LOG_JOURNAL_WAIT_MS } from './useLogJournal';

/** PLUS-0324 (lot D) : en-tête de Plus › À propos › Journaux, états d'échec du journal (écriture, lecture, indisponible), chacun construit puis cité en entier. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d4');

function container() {
  const clock = createManualClock('2026-12-09T08:12:00.000Z');
  return createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as never, files: createMemoryFiles({ canSave: true }), platform: { runtime: 'tauri', os: 'ios' } });
}

describe('Plus › Journaux : états d’échec (lot D)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plus.journaux.entete.erreur-ecriture : le transport refuse l’écriture, le message rouge porte le code', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const transport = createMemoryLogTransport([]);
    transport.failAppend('disk-full');
    const journal = createLogJournal(transport, { document: null, window: null });
    render(
      <AppContainerProvider container={container()}>
        <LogsScreen journal={journal} version={() => Promise.resolve('0.32.0')} />
      </AppContainerProvider>,
    );
    await act(async () => {
      journal.record('sync', 'sync-now');
      await journal.flush();
    });
    expect(await screen.findByText(`${tLogs('writeError')} ${tLogs('errorCode', { code: 'disk-full' })}`)).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Le journal n’a pas pu être écrit. Code : disk-full')).toBeInTheDocument();
  });

  it('plus.journaux.entete.erreur-lecture : le transport refuse la lecture, le message rouge porte le code', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const transport = createMemoryLogTransport([]);
    transport.failRead('unreadable');
    const journal = createLogJournal(transport, { document: null, window: null });
    render(
      <AppContainerProvider container={container()}>
        <LogsScreen journal={journal} version={() => Promise.resolve('0.32.0')} />
      </AppContainerProvider>,
    );
    expect(await screen.findByText(`${tLogs('readError')} ${tLogs('errorCode', { code: 'unreadable' })}`)).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Le journal n’a pas pu être lu : seules les entrées de cette session sont affichées. Code : unreadable')).toBeInTheDocument();
  });

  it('plus.journaux.entete.indisponible : aucun journal installé après l’attente, « Journal indisponible » avec son code', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <AppContainerProvider container={container()}>
        <LogsScreen />
      </AppContainerProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOG_JOURNAL_WAIT_MS);
    });
    expect(screen.getByText(`${tLogs('unavailable')} ${tLogs('errorCode', { code: 'not-installed' })}`)).toBeInTheDocument();
    expect(screen.getByText('Journal indisponible. Code : not-installed')).toBeInTheDocument();
  });
});
