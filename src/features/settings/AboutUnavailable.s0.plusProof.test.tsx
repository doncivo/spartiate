import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { tLogs } from '../../i18n/logsText';
import { createMemoryFiles } from '../../platform/files';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { AboutSection } from './AboutSection';
import { LOG_JOURNAL_WAIT_MS } from './logs/useLogJournal';

/** PLUS-0324, lot s0 : À propos sans journal installé (fichier à part : le journal est global au module), « Journal indisponible » avec son code. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003b2');

describe('PLUS-0324 lot s0 : À propos, journal indisponible', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plus.a-propos.version.journal-indisponible : au bout de l’attente sans journal, la ligne le dit avec le code', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clock = createManualClock('2026-10-08T08:00:00.000Z');
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as never, files: createMemoryFiles({ canSave: false }), platform: { runtime: 'web', os: 'ios' } });
    render(
      <AppContainerProvider container={container}>
        <AboutSection heading={false} />
      </AppContainerProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOG_JOURNAL_WAIT_MS);
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(`${tLogs('unavailable')} ${tLogs('errorCode', { code: 'not-installed' })}`);
    expect(alert).toHaveAttribute('role', 'alert');
  });
});
