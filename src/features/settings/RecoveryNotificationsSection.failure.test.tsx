import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppContainerProvider } from '../app/AppContainerContext';
import type { AppContainer } from '../app/container';
import { RecoveryNotificationsSection } from './RecoveryNotificationsSection';

const service = {
  readPrefs: vi.fn(),
  readProposal: vi.fn(),
  requestPermissionAndReplan: vi.fn(),
};
vi.mock('../notifications', () => ({ recoveryNotificationsFor: () => service }));
const logFailure = vi.fn();
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: (...a: unknown[]) => logFailure(...a) }));

/** SHELL-0294d, C-129 : promesses sans catch des réglages « Sommeil et rappels » ; l'état « en cours » n'est annoncé qu'à la réponse. */
const container = { platform: { runtime: 'tauri', os: 'ios' } } as unknown as AppContainer;
const renderSection = () =>
  render(
    <AppContainerProvider container={container}>
      <RecoveryNotificationsSection />
    </AppContainerProvider>,
  );

describe('Section « Sommeil et rappels » : échecs', () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('lecture des réglages en échec : message « Impossible de lire », journal, aucun rejet non géré', async () => {
    service.readPrefs.mockRejectedValue(new Error('lecture'));
    service.readProposal.mockResolvedValue(null);
    renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de lire les réglages');
    expect(logFailure).toHaveBeenCalledWith('recovery-notifications', expect.any(Error));
  });

  it('SF-2, D-1427 : réglage illisible, aucun interrupteur (ni état inventé, ni choix qui écraserait le réglage), « Non lu » à leur place, aucune fausse cause sur l’heure proposée', async () => {
    service.readPrefs.mockRejectedValue(new Error('lecture'));
    service.readProposal.mockResolvedValue(null);
    renderSection();
    await screen.findByRole('alert');
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getAllByText('Non lu')).toHaveLength(2);
    expect(screen.queryByText(/importe tes fichiers Raccourcis/)).toBeNull();
  });

  it('D-1427 : lecture en cours, aucun interrupteur ni proposition annoncés', async () => {
    service.readPrefs.mockReturnValue(new Promise(() => undefined));
    service.readProposal.mockReturnValue(new Promise(() => undefined));
    renderSection();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getAllByText('Lecture…')).toHaveLength(2);
    expect(screen.queryByText(/Pas encore de proposition/)).toBeNull();
  });

  it('D-1427 : « Réessayer » relit sur place et montre l’état gardé ; il n’écrit ni ne replanifie rien (les rappels posés restent)', async () => {
    service.readPrefs.mockRejectedValueOnce(new Error('lecture')).mockRejectedValueOnce(new Error('lecture')).mockResolvedValue({ bedtime: true, morning: false });
    service.readProposal.mockResolvedValue({ day: '2026-11-10', time: '23:00' });
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(service.readPrefs).toHaveBeenCalledTimes(2));
    // Nouvel échec : dit de nouveau, toujours avec le bouton.
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de lire les réglages');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('switch', { name: 'Rappel de coucher' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Notification du matin' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('23:00')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(service.requestPermissionAndReplan).not.toHaveBeenCalled();
  });

  it('planification qui rejette : l’interrupteur revient à son état, message d’échec, bouton libéré', async () => {
    service.readPrefs.mockResolvedValue({ bedtime: false, morning: false });
    service.readProposal.mockResolvedValue(null);
    service.requestPermissionAndReplan.mockRejectedValue(new Error('plan'));
    renderSection();
    const bedtime = await screen.findByRole('switch', { name: 'Rappel de coucher' });
    fireEvent.click(bedtime);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('n’ont pas pu être planifiées'));
    expect(screen.getByRole('switch', { name: 'Rappel de coucher' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: 'Rappel de coucher' })).not.toBeDisabled();
  });
});
