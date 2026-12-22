import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate, LocalTime } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { announceLocalChanges } from '../../sync/remoteChanges';
import { SupplementsTodayCard } from './SupplementsTodayCard';

vi.mock('../../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

/** AUDIT-0.34 (SF-3) : compléments illisibles, la carte d'Aujourd'hui le dit (son absence veut dire « rien à prendre », D-214). */
const DEVICE = '60000000-0000-4000-8000-0000000003f3' as DeviceId;
const UNREAD = 'Les compléments n’ont pas pu être lus.';
let db: TestDb;
const fault = { read: false, write: false };

beforeEach(async () => {
  fault.read = false;
  fault.write = false;
  db = await openBaseDb(DEVICE, '2026-11-13T06:00:00.000Z');
  await (await db.data.repos.supplements()).create({ name: 'Créatine', dose: 5, unit: 'g', times: ['08:00' as LocalTime], days: 127, active: true });
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function mount() {
  const base = db.data.repos.supplements;
  const data: DataAccess = {
    ...db.data,
    repos: {
      ...db.data.repos,
      supplements: async () => {
        const repo = await base();
        return {
          ...repo,
          intakes: (from: LocalDate, to: LocalDate) => (fault.read ? Promise.reject(new Error('lecture impossible')) : repo.intakes(from, to)),
          setTaken: (...args: Parameters<typeof repo.setTaken>) => (fault.write ? Promise.reject(new Error('écriture impossible')) : repo.setTaken(...args)),
        };
      },
    },
  };
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data })}>
      <SupplementsTodayCard />
    </AppContainerProvider>,
  );
}

describe('SF-3 : carte « Compléments », lecture en échec', () => {
  it('première lecture en échec : carte, phrase et « Réessayer », qui rend les prises dues', async () => {
    fault.read = true;
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent(UNREAD);
    expect(screen.getByRole('heading', { name: 'Compléments' })).toBeInTheDocument();
    fault.read = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('checkbox', { name: '08:00 · Créatine, 5 g' })).toBeInTheDocument();
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('l’échec durable de « Pris » reste visible quand les prises sont illisibles', async () => {
    await db.data.repos.settings.set('notifications.actionTrouble' as 'notifications.status', { v: 1, failed: true, days: ['2026-11-13'], lost: false } as never);
    fault.read = true;
    mount();
    expect(await screen.findByText('Une prise cochée depuis la notification n’a pas pu être enregistrée. Coche-la ici.')).toBeInTheDocument();
    expect(await screen.findByText(UNREAD)).toBeInTheDocument();
  });

  it('relecture en échec : la liste déjà lue reste, avec la phrase', async () => {
    mount();
    await screen.findByRole('checkbox');
    fault.read = true;
    act(() => announceLocalChanges(['supplement_intake']));
    expect(await screen.findByText(UNREAD)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '08:00 · Créatine, 5 g' })).toBeInTheDocument();
  });

  it('cocher échoue puis la relecture échoue : la prise redevient non cochée et l’échec d’enregistrement est dit', async () => {
    mount();
    const box = await screen.findByRole('checkbox');
    fault.read = true;
    fault.write = true;
    fireEvent.click(box);
    expect(await screen.findByText('La prise n’a pas pu être enregistrée. Réessaie.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'false'));
    expect(screen.getByText(UNREAD)).toBeInTheDocument();
  });
});
