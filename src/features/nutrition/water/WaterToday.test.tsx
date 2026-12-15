import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { announceLocalChanges } from '../../sync/remoteChanges';
import { NutritionRemainingCard } from '../NutritionRemainingCard';

/**
 * EAU-0330 (BL-208, D-1026) : « + verre » d'un geste sur Aujourd'hui (bloc Nutrition), total du jour et cible, annulation d'un verre ajouté par erreur.
 * Un jour sans verre dit « aucun verre saisi », jamais « 0 ml » ; une annulation est dite et se rétablit ; une écriture refusée est dite.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000d4' as DeviceId;
const TODAY = '2026-11-09' as LocalDate;
let db: TestDb;
/** Testing Library normalise les espaces du DOM (fines insécables comprises) : même normalisation côté attendu. */
const fr = (n: number): string => n.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ');
const mount = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionRemainingCard />
    </AppContainerProvider>,
  );
const water = async () => within(await screen.findByRole('group', { name: 'Eau' }));
const stored = async () => (await db.data.repos.waterIntakes()).listBetween(TODAY, TODAY);

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('EAU-0330 : « + verre » sur Aujourd’hui', () => {
  it('journée sans verre : « aucun verre saisi » et la cible, jamais « 0 ml » ; le bouton porte la taille du verre par défaut (250 ml)', async () => {
    mount();
    const w = await water();
    expect(w.getByText('Aucun verre saisi aujourd’hui')).toBeInTheDocument();
    expect(w.getByText(`Cible : ${fr(2500)} ml`)).toBeInTheDocument();
    expect(w.getByRole('button', { name: '+ Verre de 250 ml' })).toBeInTheDocument();
    expect(w.queryByText(/\b0 ml/)).toBeNull();
    expect(w.queryByRole('button', { name: 'Annuler le dernier verre' })).toBeNull();
  });

  it('un geste = un verre : le total et la cible se mettent à jour, le verre est écrit pour le jour local', async () => {
    mount();
    const w = await water();
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 250 ml' }));
    expect(await w.findByText(`250 ml sur ${fr(2500)} ml`)).toBeInTheDocument();
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 250 ml' }));
    expect(await w.findByText(`500 ml sur ${fr(2500)} ml`)).toBeInTheDocument();
    const rows = await stored();
    expect(rows.map((g) => [g.date, g.ml])).toEqual([[TODAY, 250], [TODAY, 250]]);
  });

  it('taille du verre et cible venues du réglage du Plan', async () => {
    await db.data.repos.settings.set('nutrition.water', { v: 1, targetMl: 3000, glassMl: 330 });
    mount();
    const w = await water();
    expect(w.getByText(`Cible : ${fr(3000)} ml`)).toBeInTheDocument();
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 330 ml' }));
    expect(await w.findByText(`330 ml sur ${fr(3000)} ml`)).toBeInTheDocument();
  });

  it('annuler le dernier verre : le total revient, l’annulation est dite, « Rétablir » le remet ; tout annuler redonne « aucun verre saisi »', async () => {
    mount();
    const w = await water();
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 250 ml' }));
    await w.findByText(`250 ml sur ${fr(2500)} ml`);
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 250 ml' }));
    await w.findByText(`500 ml sur ${fr(2500)} ml`);
    fireEvent.click(w.getByRole('button', { name: 'Annuler le dernier verre' }));
    expect(await w.findByText(`250 ml sur ${fr(2500)} ml`)).toBeInTheDocument();
    expect(w.getByText('Verre de 250 ml annulé.')).toBeInTheDocument();
    fireEvent.click(w.getByRole('button', { name: 'Rétablir' }));
    expect(await w.findByText(`500 ml sur ${fr(2500)} ml`)).toBeInTheDocument();
    expect(w.queryByText('Verre de 250 ml annulé.')).toBeNull();
    fireEvent.click(w.getByRole('button', { name: 'Annuler le dernier verre' }));
    await w.findByText(`250 ml sur ${fr(2500)} ml`);
    fireEvent.click(w.getByRole('button', { name: 'Annuler le dernier verre' }));
    expect(await w.findByText('Aucun verre saisi aujourd’hui')).toBeInTheDocument();
    expect(w.queryByRole('button', { name: 'Annuler le dernier verre' })).toBeNull();
    // Rien n'est perdu sans le dire : les deux lignes existent encore (annulées), seul le total les ignore.
    expect(await db.driver.select('SELECT COUNT(*) AS n FROM water_intake')).toEqual([{ n: 2 }]);
    expect(await stored()).toEqual([]);
  });

  it('écriture refusée : le verre n’est pas affiché comme saisi, l’échec est dit', async () => {
    mount();
    const w = await water();
    await db.driver.execute('DROP TABLE water_intake');
    fireEvent.click(w.getByRole('button', { name: '+ Verre de 250 ml' }));
    expect(await w.findByRole('alert')).toHaveTextContent('Verre non enregistré.');
    expect(w.getByText('Aucun verre saisi aujourd’hui')).toBeInTheDocument();
  });

  it('un verre reçu de l’autre appareil (synchro) apparaît au total du jour', async () => {
    mount();
    await water();
    await (await db.data.repos.waterIntakes()).add({ date: TODAY, time: '08:00', ml: 500 });
    // Rechargement par la synchro : même signal que les autres données du bloc.
    act(() => announceLocalChanges(['water_intake']));
    expect(await (await water()).findByText(`500 ml sur ${fr(2500)} ml`)).toBeInTheDocument();
  });
});
