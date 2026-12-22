import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataAccess } from '../../db/repositories';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { BodyScreen } from './BodyScreen';

/** AUDIT-0.34, UI-7 et UI-9 : un profil non lu n'est jamais effacé par « Enregistrer » ; une pesée ne se supprime qu'après confirmation. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005a7' as DeviceId;
let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-12-22T08:00:00.000Z');
});
afterEach(async () => {
  useNavigationStore.setState({ ...INITIAL_NAVIGATION });
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});
const open = (data: DataAccess = db.data) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data })}>
      <BodyScreen />
    </AppContainerProvider>,
  );
const stored = () => db.driver.select('SELECT sex, goal, birth_year, height_cm, goal_rate_kg FROM profile');

describe('AUDIT-0.34 UI-7 : profil non lu', () => {
  /** Dépôt réel dont la première lecture du profil échoue. */
  const failingOnce = (): DataAccess => {
    let failed = false;
    const repos = Object.create(db.data.repos) as DataAccess['repos'];
    Object.defineProperty(repos, 'profile', {
      value: async () => {
        const repo = await db.data.repos.profile();
        return {
          ...repo,
          get: async () => {
            if (failed) return repo.get();
            failed = true;
            throw new Error('lecture simulée en échec');
          },
        };
      },
    });
    return { ...db.data, repos };
  };
  const seed = async (): Promise<void> => {
    await (await db.data.repos.profile()).save({ sex: 'male', goal: 'loss', birthYear: 1990, heightCm: 180, goalRateKg: 0.5 }, 2026);
  };

  it('lecture en échec : échec de LECTURE dit, enregistrement bloqué ; « Réessayer » rend le profil, puis seule la taille change', async () => {
    await seed();
    open(failingOnce());
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de lire le profil');
    const save = screen.getByRole('button', { name: 'Enregistrer le profil' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(screen.getByLabelText('Année de naissance')).toHaveValue('1990'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(screen.getByLabelText('Taille (cm)'), { target: { value: '181' } });
    fireEvent.click(save);
    expect(await screen.findByText('Profil enregistré')).toBeInTheDocument();
    expect(await stored()).toEqual([{ sex: 'male', goal: 'loss', birth_year: 1990, height_cm: 181, goal_rate_kg: 0.5 }]);
  });

  it('seuls les champs modifiés sont envoyés : une valeur changée ailleurs depuis la lecture est gardée', async () => {
    await seed();
    open();
    await waitFor(() => expect(screen.getByLabelText('Année de naissance')).toHaveValue('1990'));
    await (await db.data.repos.profile()).save({ birthYear: 1991 }, 2026);
    fireEvent.change(screen.getByLabelText('Taille (cm)'), { target: { value: '181' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    expect(await screen.findByText('Profil enregistré')).toBeInTheDocument();
    expect(await stored()).toMatchObject([{ birth_year: 1991, height_cm: 181 }]);
  });
});

describe('AUDIT-0.34 UI-9 : suppression d’une pesée', () => {
  const count = async (): Promise<number> => (await db.driver.select('SELECT 1 FROM body_weight WHERE deleted_at IS NULL')).length;

  it('« × » demande confirmation ; « Annuler » garde la pesée, « Supprimer » la retire', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-12-21' as LocalDate, kg: 81.2, timezone: 'Europe/Paris' }, '2026-12-22' as LocalDate);
    open();
    const remove = await screen.findByRole('button', { name: /^Supprimer la pesée du/ });
    fireEvent.click(remove);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveAccessibleDescription('Elle disparaît aussi des autres appareils à la prochaine synchro.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await count()).toBe(1);
    fireEvent.click(remove);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByText('Aucune pesée enregistrée')).toBeInTheDocument();
    expect(await count()).toBe(0);
  });
});
