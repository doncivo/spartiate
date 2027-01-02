import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import { declareInjury } from '../../../domain/training/injuries';
import type { DeviceId, LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { tSession } from '../../../i18n/trainingSessionText';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';
import { exerciseAction } from './sessionTestUtils';

/** AUDIT-0.34 (SF-1) : gênes ou exercices écartés illisibles, la séance proposée et le remplacement le disent. Base réelle, données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003f1' as DeviceId;
const u = (n: number): string => `4d3c2b01-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 90, position: 0 }] }],
};
const INJURIES_UNREAD = 'Gênes déclarées illisibles : la séance proposée n’en tient pas compte.';
const EXCLUSIONS_UNREAD = 'Exercices « ne plus proposer » illisibles : la séance proposée n’en tient pas compte.';

// Blocs à la demande préchargés : aucun import froid dans un test.
beforeAll(async () => {
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
}, 60_000);

let db: TestDb;
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

function open(fault: Partial<DataAccess['repos']>): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  const data: DataAccess = { ...db.data, repos: { ...db.data.repos, ...fault } };
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data });
  render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os: 'other' }} />
    </AppContainerProvider>,
  );
}
async function proposal(fault: Partial<DataAccess['repos']>): Promise<HTMLElement> {
  open(fault);
  fireEvent.click(await screen.findByRole('button', { name: 'Proposer une séance' }));
  const region = await screen.findByRole('region', { name: 'Séance proposée' });
  await within(region).findByRole('list', { name: 'Exercices proposés' });
  return region;
}
const unreadable = () => Promise.reject(new Error('lecture impossible'));

describe('SF-1 : lectures en échec dites', () => {
  it('gênes illisibles : la séance proposée dit qu’elle n’en tient pas compte', async () => {
    const region = await proposal({ injuries: unreadable });
    expect(await within(region).findByText(INJURIES_UNREAD)).toHaveAttribute('role', 'alert');
    expect(within(region).queryByText(EXCLUSIONS_UNREAD)).toBeNull();
  });

  it('exercices écartés illisibles : la séance proposée le dit', async () => {
    const region = await proposal({ exerciseExclusions: unreadable });
    expect(await within(region).findByText(EXCLUSIONS_UNREAD)).toHaveAttribute('role', 'alert');
    expect(within(region).queryByText(INJURIES_UNREAD)).toBeNull();
  });

  it('lectures réussies : aucune de ces phrases', async () => {
    const region = await proposal({});
    expect(within(region).queryByText(/illisibles/)).toBeNull();
    expect(within(region).queryByRole('button', { name: 'Réessayer' })).toBeNull();
  });

  it('en séance, exercices écartés illisibles : le remplacement le dit', async () => {
    open({ exerciseExclusions: unreadable });
    fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
    await screen.findByRole('region', { name: BENCH });
    await exerciseAction(BENCH, tSession('replace'));
    const sheet = await screen.findByRole('region', { name: tSession('replaceTitle', { name: BENCH }) });
    expect(await within(sheet).findByText('Exercices « ne plus proposer » illisibles : les remplaçants proposés n’en tiennent pas compte.')).toHaveAttribute('role', 'status');
  });
});

/** D-1427 (Q-240 B), points 2 et 3 : relire sur place, sans perdre les choix déjà faits. */
describe('D-1427 : « Réessayer » dans la séance proposée et au remplacement', () => {
  /** Lecture en échec tant que `broken` est vrai ; `calls` : lectures demandées. */
  const flaky = <K extends 'injuries' | 'exerciseExclusions'>(key: K) => {
    const state = { broken: true, calls: 0 };
    const read = (() => {
      state.calls += 1;
      return state.broken ? unreadable() : db.data.repos[key]();
    }) as DataAccess['repos'][K];
    return { state, read };
  };
  const benchInjury = async (): Promise<void> => {
    const r = declareInjury({ v: 1, items: [] }, { id: u(9), muscleId: null, patterns: ['push-horizontal'], startedOn: '2026-11-01' as LocalDate, note: null }, '2026-11-09' as LocalDate);
    if (!r.ok) throw new Error(r.issue);
    await (await db.data.repos.injuries()).save(r.value.items[0] as never);
  };

  it('séance proposée : gênes et exercices écartés relus par un seul bouton, proposition refaite, réglages gardés', async () => {
    await benchInjury();
    const injuries = flaky('injuries');
    const exclusions = flaky('exerciseExclusions');
    const region = await proposal({ injuries: injuries.read, exerciseExclusions: exclusions.read });
    await within(region).findByText(INJURIES_UNREAD);
    await within(region).findByText(EXCLUSIONS_UNREAD);
    fireEvent.click(within(region).getByRole('radio', { name: '45 min' }));
    expect(within(region).getByRole('heading', { level: 4, name: BENCH })).toBeInTheDocument();
    injuries.state.broken = false;
    fireEvent.click(within(region).getByRole('button', { name: 'Réessayer' }));
    // La gêne relue est appliquée ; l'autre lecture, toujours en échec, est dite de nouveau avec son bouton.
    await waitFor(() => expect(within(region).queryByRole('heading', { level: 4, name: BENCH })).toBeNull());
    expect(await within(region).findByText(EXCLUSIONS_UNREAD)).toBeInTheDocument();
    expect(within(region).queryByText(INJURIES_UNREAD)).toBeNull();
    expect(within(region).getByRole('radio', { name: '45 min' })).toBeChecked();
    const injuryReads = injuries.state.calls;
    exclusions.state.broken = false;
    fireEvent.click(within(region).getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(within(region).queryByRole('button', { name: 'Réessayer' })).toBeNull());
    expect(within(region).queryByText(EXCLUSIONS_UNREAD)).toBeNull();
    // Ce qui était déjà lu n'est pas relu.
    expect(injuries.state.calls).toBe(injuryReads);
  });

  /** Lecture en échec à l'ouverture, puis retenue jusqu'à `fail()`. */
  const held = () => {
    const state: { calls: number; fail: () => void; hold: boolean } = { calls: 0, fail: () => undefined, hold: false };
    const read = () => {
      state.calls += 1;
      return state.hold ? new Promise<never>((_resolve, reject) => void (state.fail = () => reject(new Error('lecture impossible')))) : unreadable();
    };
    return { state, read };
  };
  /** D-1444 (Q-257 B) : pendant l'essai « Lecture… » annoncé, bouton gardé mais sans effet ; puis l'échec de nouveau, annoncé. */
  const retryFailsAgain = async (area: HTMLElement, reads: readonly ReturnType<typeof held>[], phrases: readonly string[]) => {
    for (const phrase of phrases) await within(area).findByText(phrase);
    for (const { state } of reads) state.hold = true;
    const before = reads.map(({ state }) => state.calls);
    const button = within(area).getByRole('button', { name: 'Réessayer' });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect((await within(area).findByText('Lecture…')).closest('[role="status"]')).not.toBeNull();
    for (const phrase of phrases) expect(within(area).queryByText(phrase)).toBeNull();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(reads.map(({ state }) => state.calls)).toEqual(before.map((n) => n + 1));
    await act(async () => reads.forEach(({ state }) => state.fail()));
    for (const phrase of phrases) expect(await within(area).findByText(phrase)).toHaveAttribute('role', 'alert');
    expect(within(area).queryByText('Lecture…')).toBeNull();
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
  };

  it('D-1444, séance proposée : « Lecture… » pendant l’essai, puis l’échec de nouveau ; réglages gardés', async () => {
    const injuries = held();
    const exclusions = held();
    const region = await proposal({ injuries: injuries.read, exerciseExclusions: exclusions.read });
    fireEvent.click(within(region).getByRole('radio', { name: '45 min' }));
    await retryFailsAgain(region, [injuries, exclusions], [INJURIES_UNREAD, EXCLUSIONS_UNREAD]);
    expect(within(region).getByRole('radio', { name: '45 min' })).toBeChecked();
  });

  it('D-1444, remplacement : « Lecture… » pendant l’essai, puis l’échec de nouveau ; exercice choisi gardé', async () => {
    const injuries = held();
    const exclusions = held();
    open({ injuries: injuries.read, exerciseExclusions: exclusions.read });
    fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
    await screen.findByRole('region', { name: BENCH });
    await exerciseAction(BENCH, tSession('replace'));
    const sheet = await screen.findByRole('region', { name: tSession('replaceTitle', { name: BENCH }) });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Développé couché aux haltères' }));
    await retryFailsAgain(sheet, [injuries, exclusions], [tSession('replaceInjuriesUnread'), tSession('replaceExclusionsUnread')]);
    expect(within(sheet).getByRole('group', { name: 'Par « Développé couché aux haltères »' })).toBeInTheDocument();
  });

  it('remplacement : relu sur place, l’exercice choisi et la case « routine » restent', async () => {
    const injuries = flaky('injuries');
    const exclusions = flaky('exerciseExclusions');
    open({ injuries: injuries.read, exerciseExclusions: exclusions.read });
    fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
    await screen.findByRole('region', { name: BENCH });
    await exerciseAction(BENCH, tSession('replace'));
    const sheet = await screen.findByRole('region', { name: tSession('replaceTitle', { name: BENCH }) });
    await within(sheet).findByText(tSession('replaceInjuriesUnread'));
    await within(sheet).findByText(tSession('replaceExclusionsUnread'));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Développé couché aux haltères' }));
    fireEvent.click(await within(sheet).findByRole('checkbox', { name: tSession('replaceRoutine') }));
    injuries.state.broken = false;
    exclusions.state.broken = false;
    fireEvent.click(within(sheet).getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(within(sheet).queryByRole('button', { name: 'Réessayer' })).toBeNull());
    expect(within(sheet).queryByText(/illisibles/)).toBeNull();
    expect(within(sheet).getByRole('group', { name: 'Par « Développé couché aux haltères »' })).toBeInTheDocument();
    expect(within(sheet).getByRole('checkbox', { name: tSession('replaceRoutine') })).toBeChecked();
  });
});
