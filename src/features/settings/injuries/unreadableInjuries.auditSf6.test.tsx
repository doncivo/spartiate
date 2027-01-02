// Préchargé : aucun import froid dans un test.
import '../../../../content/exercises/muscles.json';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import { declareInjury } from '../../../domain/training/injuries';
import type { DeviceId, LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tInjuries } from '../../../i18n/injuriesText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { TodayCheckin } from '../../app/TodayCheckin';
import { announceLocalChanges } from '../../sync/remoteChanges';
import { InjuriesSection } from './InjuriesSection';
import { InjuryCheckinCard } from './InjuryCheckinCard';

vi.mock('../../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

/** AUDIT-0.34 (SF-6) : gênes illisibles, jamais « Aucune gêne déclarée » ni une carte absente. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003f6' as DeviceId;
const UNREAD = 'Tes gênes n’ont pas pu être lues. Rien n’a été effacé.';
const EMPTY = 'Aucune gêne déclarée.';

let db: TestDb;
const fault = { injuries: false, measurements: false };
beforeEach(async () => {
  fault.injuries = false;
  fault.measurements = false;
  db = await openBaseDb(DEVICE, '2026-11-20T08:00:00.000Z');
  const r = declareInjury({ v: 1, items: [] }, { id: '20000000-0000-4000-8000-0000000000b1', muscleId: 'chest', patterns: [], startedOn: '2026-11-01' as LocalDate, note: 'gêne témoin' }, '2026-11-20' as LocalDate);
  if (!r.ok) throw new Error(r.issue);
  await (await db.data.repos.injuries()).save(r.value.items[0] as never);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function mount(ui: ReactElement) {
  const base = db.data.repos;
  const data: DataAccess = {
    ...db.data,
    repos: {
      ...base,
      injuries: () => (fault.injuries ? Promise.reject(new Error('lecture impossible')) : base.injuries()),
      measurements: () => (fault.measurements ? Promise.reject(new Error('lecture impossible')) : base.measurements()),
    },
  };
  return render(<AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data })}>{ui}</AppContainerProvider>);
}

describe('SF-6 : gênes illisibles', () => {
  it('Profil › Blessures : phrase d’échec et « Réessayer », jamais « Aucune gêne déclarée »', async () => {
    fault.injuries = true;
    mount(<InjuriesSection />);
    expect(await screen.findByText(UNREAD)).toHaveAttribute('role', 'alert');
    expect(screen.queryByText(EMPTY)).toBeNull();
    fault.injuries = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText(/gêne témoin/)).toBeInTheDocument();
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('D-1427, point 5 : l’échec et « Réessayer » sont en haut de la section, avant le formulaire ; la saisie en cours reste', async () => {
    fault.injuries = true;
    mount(<InjuriesSection />);
    const alert = await screen.findByText(UNREAD);
    const retry = screen.getByRole('button', { name: 'Réessayer' });
    const note = screen.getByLabelText(tInjuries('note'));
    expect(screen.getByRole('heading', { level: 2, name: tInjuries('title') }).nextElementSibling).toBe(alert);
    expect(alert.nextElementSibling).toBe(retry);
    expect(retry.compareDocumentPosition(screen.getByLabelText(tInjuries('muscle'))) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(note, { target: { value: 'saisie en cours' } });
    fault.injuries = false;
    fireEvent.click(retry);
    await screen.findByText(/gêne témoin/);
    expect(screen.getByLabelText(tInjuries('note'))).toHaveValue('saisie en cours');
  });

  it('Profil › Blessures : relecture en échec, les gênes déjà lues restent affichées', async () => {
    mount(<InjuriesSection />);
    await screen.findByText(/gêne témoin/);
    fault.injuries = true;
    act(() => announceLocalChanges(['injury']));
    expect(await screen.findByText(UNREAD)).toBeInTheDocument();
    expect(screen.getByText(/gêne témoin/)).toBeInTheDocument();
  });

  it('carte de check-in : phrase d’échec et « Réessayer », puis la question', async () => {
    fault.injuries = true;
    mount(<InjuryCheckinCard />);
    const card = await screen.findByRole('region', { name: tInjuries('checkinTitle') });
    expect(within(card).getByRole('alert')).toHaveTextContent(UNREAD);
    fault.injuries = false;
    fireEvent.click(within(card).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: tInjuries('answerSame') })).toBeInTheDocument();
    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('résumé du check-in du matin : gêne illisible dite, le reste du résumé reste affiché', async () => {
    fault.injuries = true;
    mount(<TodayCheckin />);
    const summary = await screen.findByText(/Fatigue Non noté/);
    expect(summary).toHaveTextContent('Gêne illisible');
  });

  it('résumé du check-in du matin : lecture en échec dite, jamais une ligne vide', async () => {
    fault.measurements = true;
    mount(<TodayCheckin />);
    expect(await screen.findByText('Résumé illisible : ouvre le check-in.')).toHaveAttribute('role', 'alert');
  });

  it('résumé illisible, puis check-in ouvert et replié : le résumé est relu', async () => {
    fault.measurements = true;
    mount(<TodayCheckin />);
    await screen.findByText('Résumé illisible : ouvre le check-in.');
    fault.measurements = false;
    const row = screen.getByRole('button', { name: /Check-in du matin/ });
    fireEvent.click(row);
    await screen.findAllByRole('button', { name: /Fatigue/ });
    fireEvent.click(row);
    expect(await screen.findByText(/Fatigue Non noté/)).toBeInTheDocument();
    expect(screen.queryByText('Résumé illisible : ouvre le check-in.')).toBeNull();
  });

  it('gêne illisible, « Réessayer » réussi dans le check-in, puis replié : « Gêne illisible » n’est plus dit', async () => {
    fault.injuries = true;
    mount(<TodayCheckin />);
    await screen.findByText(/Gêne illisible/);
    const row = screen.getByRole('button', { name: /Check-in du matin/ });
    fireEvent.click(row);
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    fault.injuries = false;
    fireEvent.click(retry);
    await screen.findByRole('button', { name: tInjuries('answerSame') });
    fireEvent.click(row);
    expect(await screen.findByText(/Gêne à préciser/)).toBeInTheDocument();
    expect(screen.queryByText(/Gêne illisible/)).toBeNull();
  });
});
