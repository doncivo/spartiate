import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RecoveryDayOutput, RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { RecoveryToday } from './RecoveryToday';

/**
 * SUITES-0347b : carte Récupération, date du résumé en clair (D-1425, Q-238 B), bouton vers Apple Santé dès l'échec d'import (D-1426, Q-239 B), un
 * seul encadré après 48 h (D-1427, Q-240 B, point 4). Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-00000003470b' as DeviceId;
const NOW = '2026-11-08T10:00:00.000Z';
const TODAY = '2026-11-08';
const YESTERDAY = '2026-11-07';
const OLD = '2026-11-04';

let db: TestDb;
const save = async (day: string): Promise<void> => {
  const summary: RecoveryDaySummary = {
    day,
    level: 'A',
    recovery: 72,
    abstainReason: null,
    quality: 'good',
    exertion: 0,
    exertionPrevDay: 0,
    sleepMinutes: 432,
    sleepNeedMinutes: 450,
    sleepScore: 96,
    bedtimeSigmaMinutes: 20,
    targetZone: null,
    hrvMs: 60,
    restingHr: 50,
    learningNights: 14,
    contributors: [],
    explanationKeys: [],
    computedAt: `${day}T07:00:00.000Z`,
  };
  await (await db.data.repos.recovery()).saveDay({ summary, muscles: [] } as RecoveryDayOutput);
};
const imported = async (day: string): Promise<void> =>
  (await db.data.repos.recoverySamples()).recordImport({ type: 'hrv', importedAt: `${day}T07:00:00.000Z`, newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 });
const fail = (trouble: object = { whole: { cause: 'folder', at: NOW } }): Promise<void> => db.data.repos.settings.set('recovery.importTrouble', { v: 1, whole: null, files: [], recomputeAt: null, ...trouble });
const card = async (os: 'ios' | 'other'): Promise<HTMLElement> => {
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os } })}>
      <RecoveryToday />
    </AppContainerProvider>,
  );
  return screen.findByRole('region', { name: 'Récupération' });
};
const FAILURE = /Dernier import en échec .* dossier iCloud inaccessible/;
const healthButtons = (region: HTMLElement): HTMLElement[] => within(region).queryAllByRole('button', { name: 'Ouvrir Apple Santé' });

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('D-1425 : date du résumé en clair', () => {
  it.each(['ios', 'other'] as const)('%s, résumé d’hier : sa date est lisible sans ouvrir ⓘ, juste sous le titre, et n’est dite qu’une fois', async (os) => {
    await save(YESTERDAY);
    await imported(YESTERDAY);
    const region = await card(os);
    const line = within(region).getByText(/^Résumé du .*7 nov/);
    const title = within(region).getByRole('heading', { level: 2, name: 'Récupération' });
    expect(title.parentElement?.nextElementSibling).toBe(line);
    fireEvent.click(within(region).getByRole('button', { name: 'Explication : Récupération' }));
    await screen.findByText(/Estimation, pas un avis médical/);
    expect(screen.getAllByText(/Résumé du/)).toHaveLength(1);
  });

  it.each(['ios', 'other'] as const)('%s, résumé du jour : aucune ligne de plus', async (os) => {
    await save(TODAY);
    await imported(TODAY);
    expect(within(await card(os)).queryByText(/Résumé du/)).toBeNull();
  });
});

describe('D-1426 : bouton vers Apple Santé dès l’échec d’import', () => {
  it('import raté ce matin, moins de 48 h : un bouton, qui mène à Apple Santé', async () => {
    await save(YESTERDAY);
    await imported(YESTERDAY);
    await fail();
    const region = await card('ios');
    expect(within(region).getByText(FAILURE)).toBeInTheDocument();
    expect(healthButtons(region)).toHaveLength(1);
    fireEvent.click(healthButtons(region)[0] as HTMLElement);
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'health' });
  });

  it('import raté et plus de 48 h sans import : toujours un seul bouton', async () => {
    await save(OLD);
    await imported(OLD);
    await fail();
    expect(healthButtons(await card('ios'))).toHaveLength(1);
  });

  it('import raté, aucun résumé encore calculé : un seul bouton', async () => {
    await imported(YESTERDAY);
    await fail();
    const region = await card('ios');
    expect(within(region).getByText(FAILURE)).toBeInTheDocument();
    expect(healthButtons(region)).toHaveLength(1);
  });

  it('aucun échec, import récent : pas de bouton ; PC : jamais', async () => {
    await save(YESTERDAY);
    await imported(YESTERDAY);
    expect(healthButtons(await card('ios'))).toHaveLength(0);
    cleanup();
    await fail();
    expect(healthButtons(await card('other'))).toHaveLength(0);
  });
});

describe('D-1427, point 4 : un seul encadré', () => {
  it('échec et ancienneté de plus de 48 h : les deux phrases dans le même encadré', async () => {
    await save(OLD);
    await imported(OLD);
    await fail();
    const region = await card('ios');
    const failure = within(region).getByText(FAILURE);
    expect(failure).toHaveAttribute('role', 'alert');
    const stale = within(region).getByText('Dernier import réussi il y a 4 jours.');
    expect(region.querySelectorAll('.ct-recovery__notice')).toHaveLength(1);
    expect(failure.closest('.ct-recovery__notice')).toBe(stale.closest('.ct-recovery__notice'));
  });

  it('D-1443 : échec qui dit déjà « valeurs dépassées » : l’avertissement n’est écrit qu’une fois', async () => {
    await save(OLD);
    await imported(OLD);
    for (const trouble of [{ whole: { cause: 'folder', at: NOW } }, { whole: { cause: 'failed', at: NOW } }, { whole: { cause: 'none', at: NOW } }, { recomputeAt: NOW }]) {
      await fail(trouble);
      const region = await card('ios');
      expect(within(region).getByText('Dernier import réussi il y a 4 jours.')).toBeInTheDocument();
      expect(within(region).getAllByText(/valeurs peuvent être dépassées/)).toHaveLength(1);
      cleanup();
    }
  });

  it('D-1443 : import seulement incomplet, qui ne dit pas « valeurs dépassées » : l’avertissement reste', async () => {
    await save(OLD);
    await imported(OLD);
    await fail({ files: [{ type: 'hrv', cause: 'unread', at: NOW }] });
    const region = await card('ios');
    expect(within(region).getByText(/Dernier import incomplet/)).toBeInTheDocument();
    expect(within(region).getByText('Dernier import réussi il y a 4 jours : les valeurs peuvent être dépassées.')).toBeInTheDocument();
  });

  it('D-1443 : le dernier import est lui-même l’import incomplet : jamais dit « réussi »', async () => {
    await save(OLD);
    await imported(OLD);
    await fail({ files: [{ type: 'sommeil', cause: 'unread', at: `${OLD}T07:00:02.000Z` }] });
    const region = await card('ios');
    expect(within(region).getByText(/Dernier import incomplet/)).toBeInTheDocument();
    expect(within(region).getByText('Dernier import il y a 4 jours : les valeurs peuvent être dépassées.')).toBeInTheDocument();
    expect(within(region).queryByText(/réussi/)).toBeNull();
  });

  it('D-1443 : aucun import enregistré (âge venu du calcul du résumé) ou aucun échec : « réussi » n’est pas écrit', async () => {
    await save(OLD);
    await fail();
    expect(within(await card('ios')).getByText('Dernier import il y a 4 jours : les valeurs peuvent être dépassées.')).toBeInTheDocument();
    expect(screen.queryByText(/réussi/)).toBeNull();
    cleanup();
    await imported(OLD);
    await db.data.repos.settings.set('recovery.importTrouble', null);
    expect(within(await card('ios')).getByText('Dernier import il y a 4 jours : les valeurs peuvent être dépassées.')).toBeInTheDocument();
    expect(screen.queryByText(/réussi/)).toBeNull();
  });

  it('ni échec ni ancienneté : aucun encadré vide', async () => {
    await save(YESTERDAY);
    await imported(YESTERDAY);
    expect((await card('ios')).querySelectorAll('.ct-recovery__notice')).toHaveLength(0);
  });
});
