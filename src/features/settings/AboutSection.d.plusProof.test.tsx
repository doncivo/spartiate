import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tLogs } from '../../i18n/logsText';
import { installLogJournal } from '../../platform/desktop/log';
import { createFakeDesktop, type FakeDesktop } from '../../platform/desktop/testing';
import { createLogJournal, createMemoryLogTransport } from '../../platform/logs';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AboutSection } from './AboutSection';

/** PLUS-0324 (lot D) : Plus › À propos › Version : échec d'écriture du journal, recherche de mise à jour en cours, lien vers la dernière version (PC). */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d5');

describe('Plus › À propos : états (lot D)', () => {
  let db: TestDb;
  let desktop: FakeDesktop;
  const transport = createMemoryLogTransport();
  const journal = createLogJournal(transport, { document: null, window: null });
  const mount = (withDesktop: boolean) => {
    const container = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      desktop: withDesktop ? desktop : null,
      platform: { runtime: 'web', os: withDesktop ? 'windows' : 'ios' },
    });
    return render(
      <AppContainerProvider container={container}>
        <AboutSection heading={false} />
      </AppContainerProvider>,
    );
  };

  beforeEach(async () => {
    db = await openTestDb(DEVICE, '2026-12-09T08:00:00.000Z');
    desktop = createFakeDesktop();
    installLogJournal(journal);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    transport.failAppend(null);
    useNavigationStore.setState(INITIAL_NAVIGATION);
    await db.close();
  });

  it('plus.a-propos.version.journal-ecriture : le journal ne s’écrit plus, la ligne Version le dit avec le code', async () => {
    transport.failAppend('disk-full');
    mount(false);
    await act(async () => {
      journal.record('sync', 'sync-now');
      await journal.flush();
    });
    const alert = await screen.findByText(`${tLogs('writeError')} ${tLogs('errorCode', { code: 'disk-full' })}`);
    expect(alert).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Le journal n’a pas pu être écrit. Code : disk-full')).toBeInTheDocument();
  });

  it('plus.a-propos.mise-a-jour.recherche-en-cours : pendant la vérification, la ligne Version dit « Recherche en cours… »', async () => {
    desktop.checkForUpdate = () => new Promise(() => undefined);
    mount(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Rechercher une mise à jour' }));
    expect(await screen.findByText('Recherche en cours…')).toBeInTheDocument();
  });

  it('plus.a-propos.mise-a-jour.ouvrir : sur PC, la ligne « Dernière version » porte le bouton « Ouvrir »', async () => {
    mount(true);
    expect(await screen.findByText('Ouvrir')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir la page de la dernière version' })).toHaveTextContent('Ouvrir');
  });
});
