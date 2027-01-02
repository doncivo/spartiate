import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataAccess } from '../../db/repositories';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { UndoToast } from '../app/UndoToast';
import { formatDayLabel } from '../../i18n/format';
import { BodyScreen } from './BodyScreen';

/** AUDIT-0.34, UI-7 et UI-9 : un profil non lu n'est jamais effacé par « Enregistrer » ; une pesée effacée se rétablit par « Annuler » (Q-203 B). Valeurs inventées. */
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
      <UndoToast />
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
    const profile = within(await screen.findByRole('region', { name: 'PROFIL' }));
    expect(await profile.findByRole('alert')).toHaveTextContent('Impossible de lire le profil');
    // Carte Poids : l'échec est dit, jamais « aucune pesée ».
    const weight = within(screen.getByRole('region', { name: 'POIDS' }));
    expect(weight.getByRole('alert')).toHaveTextContent('Impossible de lire les pesées');
    expect(weight.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(weight.queryByText(/Aucune pesée|en apprentissage/)).toBeNull();
    const save = screen.getByRole('button', { name: 'Enregistrer le profil' });
    expect(save).toBeDisabled();
    fireEvent.click(profile.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(screen.getByLabelText('Année de naissance')).toHaveValue('1990'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(screen.getByLabelText('Taille (cm)'), { target: { value: '181' } });
    fireEvent.click(save);
    expect(await screen.findByText('Profil enregistré')).toBeInTheDocument();
    expect(await stored()).toEqual([{ sex: 'male', goal: 'loss', birth_year: 1990, height_cm: 181, goal_rate_kg: 0.5 }]);
  });

  it('lecture en échec puis pesée enregistrée et relue : l’échec des pesées n’est plus dit ; celui du profil reste, enregistrement bloqué', async () => {
    await seed();
    open(failingOnce());
    const weight = within(await screen.findByRole('region', { name: 'POIDS' }));
    expect(await weight.findByRole('alert')).toHaveTextContent('Impossible de lire les pesées');
    fireEvent.change(weight.getByLabelText('Poids (kg)'), { target: { value: '81,2' } });
    fireEvent.click(weight.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await weight.findByText('Pesée enregistrée')).toBeInTheDocument();
    expect(weight.getByText('81,2 kg')).toBeInTheDocument();
    expect(weight.queryByRole('alert')).toBeNull();
    expect(weight.getByText(/en apprentissage/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'PROFIL' })).getByRole('alert')).toHaveTextContent('Impossible de lire le profil');
    expect(screen.getByRole('button', { name: 'Enregistrer le profil' })).toBeDisabled();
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

describe('AUDIT-0.34 UI-9, Q-203 B : pesée effacée aussitôt, puis « Annuler »', () => {
  const TODAY = '2026-12-22' as LocalDate;
  const DAY = '2026-12-21' as LocalDate;
  const weigh = async (date: LocalDate, kg: number) => (await db.data.repos.bodyWeights()).saveManual({ date, kg, timezone: 'Europe/Paris' }, TODAY);
  const row = () => db.driver.select('SELECT kg, deleted_at FROM body_weight WHERE id = ?', [`weight|${DAY}|manual`]);
  const weights = () => within(screen.getByRole('region', { name: 'POIDS' }));
  const removeIt = async (): Promise<void> => {
    fireEvent.click(await screen.findByRole('button', { name: /^Supprimer la pesée du 2026-12-21/ }));
    await screen.findByText(MESSAGE);
  };
  const MESSAGE = `Pesée du ${formatDayLabel(DAY)} effacée`;
  const undo = () => screen.getByRole('button', { name: 'Annuler' });

  it('« × » efface sans question ; « Annuler » rend la pesée, à l’écran et pour la synchro', async () => {
    await weigh(DAY, 81.2);
    open();
    await removeIt();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Aucune pesée enregistrée')).toBeInTheDocument();
    const [gone] = await db.driver.select('SELECT hlc, deleted_at FROM body_weight');
    expect(gone?.deleted_at).not.toBeNull();
    await db.driver.execute('DELETE FROM sync_outbox');
    fireEvent.click(undo());
    expect(await weights().findByText('81,2 kg')).toBeInTheDocument();
    const [back] = await db.driver.select('SELECT hlc, deleted_at FROM body_weight');
    expect(back?.deleted_at).toBeNull();
    // Nouvelle écriture, plus récente que l'effacement, et rétablissement (« + ») à publier : l'autre appareil la retrouve aussi.
    expect(String(back?.hlc) > String(gone?.hlc)).toBe(true);
    expect(await db.driver.select("SELECT field FROM sync_outbox WHERE table_name = 'body_weight' AND field IN ('+', 'deleted_at') ORDER BY field")).toEqual([{ field: '+' }, { field: 'deleted_at' }]);
  });

  it('double appui sur « × » : la pesée qui suit n’est pas effacée ; une autre pesée s’efface aussitôt', async () => {
    for (const day of ['19', '20', '21']) await weigh(`2026-12-${day}` as LocalDate, 60 + Number(day));
    open();
    await weights().findByText('81 kg');
    /** Appui au même endroit de l'écran : le « × » de la première ligne, s'il y en a un. */
    const tapFirst = (): void => {
      const button = within(weights().getAllByRole('listitem')[0] as HTMLElement).queryByRole('button');
      if (button !== null) fireEvent.click(button);
    };
    const kept = async () => (await db.driver.select('SELECT date FROM body_weight WHERE deleted_at IS NULL ORDER BY date')).map((r) => r.date);
    tapFirst();
    tapFirst();
    await screen.findByText(MESSAGE);
    await waitFor(() => expect(weights().queryByText('81 kg')).toBeNull());
    tapFirst();
    // Effacement voulu de la suivante, sans attente ; son annonce prouve que l'appui précédent n'a rien écrit entre les deux.
    fireEvent.click(screen.getByRole('button', { name: /^Supprimer la pesée du 2026-12-19/ }));
    await screen.findByText(`Pesée du ${formatDayLabel('2026-12-19')} effacée`);
    expect(await kept()).toEqual(['2026-12-20']);
  });

  it('plus de 30 pesées : une pesée rétablie qui n’est plus parmi les 30 dernières n’est plus dite « effacée »', async () => {
    for (let day = 1; day <= 30; day += 1) await weigh(`2026-11-${String(day).padStart(2, '0')}` as LocalDate, 60 + day);
    open();
    fireEvent.click(await weights().findByRole('button', { name: /^Pesées plus anciennes/ }));
    fireEvent.click(weights().getByRole('button', { name: /^Supprimer la pesée du 2026-11-01/ }));
    await screen.findByText(`Pesée du ${formatDayLabel('2026-11-01')} effacée`);
    expect(await weights().findByText('effacée')).toBeInTheDocument();
    // Une pesée plus récente, saisie avant « Annuler », fait passer la pesée rétablie au 31e rang.
    fireEvent.change(weights().getByLabelText('Poids (kg)'), { target: { value: '95' } });
    fireEvent.click(weights().getByRole('button', { name: 'Enregistrer la pesée' }));
    await weights().findByText('95 kg');
    fireEvent.click(undo());
    await waitFor(() => expect(weights().queryByText('effacée')).toBeNull());
    expect(await db.driver.select("SELECT deleted_at FROM body_weight WHERE date = '2026-11-01'")).toEqual([{ deleted_at: null }]);
  });

  it('« Pesée enregistrée » s’efface avec la pesée enregistrée, sa place est gardée ; une autre pesée effacée n’y change rien', async () => {
    await weigh(DAY, 81.2);
    open();
    await weights().findByText('81,2 kg');
    fireEvent.change(weights().getByLabelText('Poids (kg)'), { target: { value: '80' } });
    fireEvent.click(weights().getByRole('button', { name: 'Enregistrer la pesée' }));
    const message = await weights().findByText('Pesée enregistrée');
    await removeIt();
    expect(message).toHaveTextContent('Pesée enregistrée');
    fireEvent.click(weights().getByRole('button', { name: /^Supprimer la pesée du 2026-12-22/ }));
    await screen.findByText(`Pesée du ${formatDayLabel(TODAY)} effacée`);
    await waitFor(() => expect(weights().queryByText('Pesée enregistrée')).toBeNull());
    // Même ligne, non vide (espace insécable) : la liste ne remonte pas sous le doigt.
    expect(message).toBeInTheDocument();
    expect(message.textContent).toBe('\u00a0');
  });

  it('D-1428 : deux pesées effacées à la suite, « Annuler » repropose la précédente ; les deux sont rétablies', async () => {
    await weigh(DAY, 81.2);
    await weigh('2026-12-20' as LocalDate, 82);
    open();
    await removeIt();
    fireEvent.click(screen.getByRole('button', { name: /^Supprimer la pesée du 2026-12-20/ }));
    await screen.findByText(`Pesée du ${formatDayLabel('2026-12-20')} effacée`);
    fireEvent.click(undo());
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    db.clock.advance(1000);
    fireEvent.click(undo());
    expect(await weights().findByText('81,2 kg')).toBeInTheDocument();
    expect(weights().getByText('82 kg')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM body_weight WHERE deleted_at IS NULL')).toEqual([{ n: 2 }]);
  });

  it('pesée ressaisie entre-temps : « Annuler » n’écrase rien et le dit', async () => {
    await weigh(DAY, 81.2);
    open();
    await removeIt();
    await weigh(DAY, 80.4);
    fireEvent.click(undo());
    expect(await screen.findByText(/^Action impossible à annuler/)).toBeInTheDocument();
    expect(await row()).toEqual([{ kg: 80.4, deleted_at: null }]);
  });

  it('effacement en échec : dit à l’écran, la pesée reste, rien à annuler', async () => {
    await weigh(DAY, 81.2);
    const repos = Object.create(db.data.repos) as DataAccess['repos'];
    Object.defineProperty(repos, 'bodyWeights', { value: async () => ({ ...(await db.data.repos.bodyWeights()), softDelete: () => Promise.reject(new Error('écriture simulée en échec')) }) });
    open({ ...db.data, repos });
    fireEvent.click(await screen.findByRole('button', { name: /^Supprimer la pesée du/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’enregistrement a échoué');
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    expect(weights().getByText('81,2 kg')).toBeInTheDocument();
  });

  it('les 5 dernières pesées sont dépliées, le reste derrière une ligne « › »', async () => {
    for (let day = 10; day <= 16; day += 1) await weigh(`2026-12-${String(day)}` as LocalDate, 70 + day);
    open();
    await weights().findByText('86 kg');
    expect(weights().getAllByText(/^\d+ kg$/)).toHaveLength(5);
    expect(weights().queryByText('81 kg')).toBeNull();
    fireEvent.click(weights().getByRole('button', { name: /^Pesées plus anciennes/ }));
    expect(weights().getAllByText(/^\d+ kg$/)).toHaveLength(7);
    expect(weights().getByText('80 kg')).toBeInTheDocument();
  });
});
