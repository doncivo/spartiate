// PLUS-0324 (lot B) : preuves des éléments d'inventaire de Plus › À propos › Journaux (LogsScreen), chacun dans l'état qui l'affiche.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../../domain/clock';
import { createHlcClock } from '../../../domain/hlc';
import { asEntityId, type DeviceId } from '../../../domain/types';
import { tLogs } from '../../../i18n/logsText';
import { createMemoryFiles } from '../../../platform/files';
import { createLogJournal, createMemoryLogTransport, type LogEntry } from '../../../platform/logs';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { configureExcursions } from '../../security/excursion';
import { LogsScreen } from './LogsScreen';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d1');

const ENTRIES: readonly LogEntry[] = [
  { at: '2026-12-09T06:00:00.000Z', scope: 'sync', code: 'sync-now', detail: '{"reason":"open"}' },
  { at: '2026-12-09T07:00:00.000Z', scope: 'sync-rust', code: 'pin-failed', detail: '', n: 4 },
];

describe('Journaux', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    configureExcursions();
    useNavigationStore.setState(INITIAL_NAVIGATION);
  });

  function renderScreen(options: { readonly canSave?: boolean; readonly failClear?: boolean } = {}): void {
    const clock = createManualClock('2026-12-09T08:12:00.000Z');
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as never, files: createMemoryFiles({ canSave: options.canSave ?? true }), platform: { runtime: 'tauri', os: 'ios' } });
    const transport = createMemoryLogTransport(ENTRIES);
    const journal = createLogJournal(options.failClear === true ? { ...transport, clear: () => Promise.reject(new Error('effacement refusé (test)')) } : transport, { document: null, window: null });
    render(
      <AppContainerProvider container={container}>
        <LogsScreen journal={journal} version={() => Promise.resolve('0.32.0')} />
      </AppContainerProvider>,
    );
  }

  it('plus.journaux.liste.liste et plus.journaux.liste.repetitions : liste role=log nommée, compteur « ×4 »', async () => {
    renderScreen();
    const list = await screen.findByRole('log', { name: 'Entrées du journal, de la plus récente à la plus ancienne' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    const [latest] = within(list).getAllByRole('listitem');
    expect(latest).toHaveTextContent(/sync-rust pin-failed/);
    expect(tLogs('repeated', { count: 4 })).toBe('×4');
    expect(within(latest as HTMLElement).getByText(tLogs('repeated', { count: 4 }))).toHaveClass('ct-logs__count');
  });

  it('plus.journaux.actions.effacer-confirmation et .effacer-message : « Effacer les journaux ? »', async () => {
    renderScreen();
    await screen.findByRole('log');
    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Effacer les journaux ?' });
    expect(dialog).toHaveTextContent('Toutes les entrées du journal seront supprimées de cet appareil.');
  });

  it('plus.journaux.actions.export-indisponible : sans enregistrement de fichier possible, la note le dit', async () => {
    renderScreen({ canSave: false });
    await screen.findByRole('log');
    expect(screen.getByText(tLogs('exportUnavailable'))).toBeInTheDocument();
  });

  it('plus.journaux.entete.erreur-effacement : l’effacement échoue, « Le journal n’a pas pu être effacé. »', async () => {
    renderScreen({ failClear: true });
    await screen.findByRole('log');
    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Effacer les journaux ?' })).getByRole('button', { name: 'Effacer' }));
    await waitFor(() => expect(document.body).toHaveTextContent(tLogs('clearError')));
  });
});
