import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { tBody } from '../../i18n/bodyText';
import { BodyScreen } from './BodyScreen';

/** PLUS-0324 (lot C) : états de « Profil et poids » (dernier poids, courbe, date illisible, attente de la première synchro). */
const DEVICE = '60000000-0000-4000-8000-0000000003c7' as DeviceId;

describe('Plus › Profil et poids : états (lot C)', () => {
  let db: TestDb;
  const open = (extra: Partial<AppContainer> = {}) => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, ...extra });
    return render(
      <AppContainerProvider container={container}>
        <BodyScreen />
      </AppContainerProvider>,
    );
  };
  const weigh = async (days: number): Promise<void> => {
    const repo = await db.data.repos.bodyWeights();
    for (let day = 1; day <= days; day++) {
      const date = `2026-10-${String(day).padStart(2, '0')}` as LocalDate;
      await repo.saveManual({ date, kg: 80 + day / 10, timezone: 'Europe/Paris' }, '2026-10-05' as LocalDate);
    }
  };

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
  });
  afterEach(async () => {
    useNavigationStore.setState({ ...INITIAL_NAVIGATION });
    cleanup();
    await db.close();
  });

  it('plus.profil.poids.dernier-poids : avec une pesée, le dernier poids est en grand avec l’unité « kg »', async () => {
    await weigh(2);
    open();
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText('80,2')).toBeInTheDocument();
    expect(within(section).getAllByText('kg', { selector: '.ct-body__unit' })).toHaveLength(1);
  });

  it('plus.profil.poids.courbe : avec au moins deux pesées, la mini-courbe est une image nommée « Courbe des dernières pesées »', async () => {
    await weigh(3);
    open();
    expect(await screen.findByRole('img', { name: 'Courbe des dernières pesées' })).toBeInTheDocument();
  });

  it('plus.profil.poids.erreur-date-format : une date illisible est refusée (« La date n’est pas valide »), rien n’est écrit', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Poids (kg)'), { target: { value: '82' } });
    fireEvent.change(screen.getByLabelText('Date de la pesée'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La date n’est pas valide');
    expect(await db.driver.select('SELECT 1 FROM body_weight')).toEqual([]);
  });

  it('plus.profil.profil.attente-synchro-aide : sans profil et avant la première synchro, la note explique que le profil peut exister ailleurs', async () => {
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: null });
    open({ sync });
    expect(await screen.findByRole('note')).toHaveTextContent('Ce profil peut déjà exister sur un autre appareil : il s’affichera ici dès que la synchronisation aura eu lieu.');
  });

  it('plus.profil.poids.erreur-kg-format : un poids qui n’est pas un nombre est refusé', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Poids (kg)'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tBody('errorKgFormat'));
  });

  it('plus.profil.poids.erreur-kg-plage : un poids hors de 0 à 500 kg est refusé', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Poids (kg)'), { target: { value: '600' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tBody('errorKgRange'));
  });

  it('plus.profil.profil.erreur-annee : une année de naissance hors plage est refusée', async () => {
    open();
    fireEvent.change(await screen.findByLabelText(tBody('birthYear')), { target: { value: '1800' } });
    fireEvent.click(screen.getByRole('button', { name: tBody('saveProfile') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/L’année de naissance doit être comprise entre \d+ et \d+/);
  });

  it('plus.profil.poids.dernier-poids (unité) : l’unité du dernier poids est dite par le catalogue', async () => {
    await weigh(1);
    open();
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText(tBody('weightUnit'), { selector: '.ct-body__unit' })).toBeInTheDocument();
  });

  it('plus.profil.poids.erreur-date-future : une pesée datée de demain est refusée, rien n’est écrit', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Date de la pesée'), { target: { value: '2030-01-01' } });
    fireEvent.change(screen.getByLabelText('Poids (kg)'), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La date ne peut pas être dans le futur');
    expect(await db.driver.select('SELECT 1 FROM body_weight')).toEqual([]);
  });

  it('plus.profil.poids.pesee-enregistree : une pesée valide est enregistrée et annoncée', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Poids (kg)'), { target: { value: '81,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Pesée enregistrée');
    expect(await db.driver.select('SELECT 1 FROM body_weight')).toHaveLength(1);
  });
});
