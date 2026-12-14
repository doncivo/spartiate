import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tInjuries } from '../../i18n/injuriesText';
import { createHlcClock } from '../../domain/hlc';
import { declareInjury } from '../../domain/training/injuries';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { TodayCheckinBody } from '../app/TodayCheckinBody';
import { InjuriesSection } from './injuries/InjuriesSection';

/** PLUS-0324 (lot C) : états de « Profil et poids › Blessures » (erreurs du formulaire, gênes actives et passées) et carte de suivi dans le check-in. */
const DEVICE = '60000000-0000-4000-8000-0000000003c8' as DeviceId;

describe('Plus › Profil et poids › Blessures : états (lot C)', () => {
  let db: TestDb;
  const open = (ui = <InjuriesSection />) => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    return render(<AppContainerProvider container={container}>{ui}</AppContainerProvider>);
  };
  /** Le catalogue des muscles se charge à la demande : attendre ses options. */
  const muscleSelect = async (): Promise<HTMLElement> => {
    const select = await screen.findByLabelText('Muscle ou zone gênée');
    await waitFor(() => expect(within(select).getAllByRole('option').length).toBeGreaterThan(1));
    return select;
  };

  // Carte de suivi chargée à la demande par le check-in : préchargée, hors de la mesure des attentes.
  beforeAll(async () => {
    await import('./injuries/InjuryCheckinCard');
  }, 60_000);
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-20T08:00:00.000Z');
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.blessures.section.erreur-date-requise : date de début effacée', async () => {
    open();
    fireEvent.change(await muscleSelect(), { target: { value: 'chest' } });
    fireEvent.change(screen.getByLabelText('Depuis le'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Indique la date de début.');
  });

  it('plus.blessures.section.erreur-cible : ni muscle ni mouvement', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choisis un muscle ou au moins un mouvement douloureux.');
  });

  it('plus.blessures.section.erreur-enregistrement : l’écriture de la gêne échoue, « Enregistrement impossible : réessaie. »', async () => {
    const real = await db.data.repos.injuries();
    const failing = new Proxy(real, { get: (target, key, receiver) => (key === 'save' ? () => Promise.reject(new Error('écriture refusée (test)')) : Reflect.get(target, key, receiver) as unknown) });
    vi.spyOn(db.data.repos, 'injuries').mockResolvedValue(failing);
    open();
    fireEvent.change(await muscleSelect(), { target: { value: 'chest' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tInjuries('errorSave'));
  });

  it('plus.blessures.section.erreur-date : début dans le futur', async () => {
    open();
    fireEvent.change(await muscleSelect(), { target: { value: 'chest' } });
    fireEvent.change(screen.getByLabelText('Depuis le'), { target: { value: '2026-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La date de début ne peut pas être dans le futur.');
    expect((await (await db.data.repos.injuries()).read()).items).toEqual([]);
  });

  it('plus.blessures.section.erreur-note : note de plus de 140 caractères', async () => {
    open();
    fireEvent.change(await muscleSelect(), { target: { value: 'chest' } });
    fireEvent.change(screen.getByLabelText('Note courte (facultatif)'), { target: { value: 'x'.repeat(141) } });
    fireEvent.click(screen.getByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La note est trop longue (140 caractères au plus).');
  });

  it('plus.blessures.section.actives-titre, .marquer-guerie, .passees-titre, .guerie-le : une gêne active se marque guérie et passe dans les gênes passées', async () => {
    open();
    fireEvent.change(await muscleSelect(), { target: { value: 'chest' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déclarer la gêne' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Gênes actives' })).toBeInTheDocument();
    const active = await screen.findByRole('list', { name: 'Gênes actives' });
    fireEvent.click(within(active).getByRole('button', { name: 'Marquer guérie' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Gênes passées' })).toBeInTheDocument();
    const past = await screen.findByRole('list', { name: 'Gênes passées' });
    expect(within(past).getByText(/\(guérie le ven\. 20 nov\.\)$/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gênes actives' })).toBeNull();
  });

  it('plus.blessures.section.check-in-nutrition : la carte de suivi « Où en est ta gêne ? » est montée dans le check-in du matin (ex-Compléments), pour une gêne déclarée depuis 14 jours', async () => {
    const declared = declareInjury({ v: 1, items: [] }, { id: '20000000-0000-4000-8000-0000000000a1', muscleId: 'chest', patterns: [], startedOn: '2026-11-06' as LocalDate, note: null }, '2026-11-20' as LocalDate);
    if (!declared.ok) throw new Error(declared.issue);
    await (await db.data.repos.injuries()).save(declared.value.items[0] as never);
    open(<TodayCheckinBody onChanged={() => undefined} />);
    expect(await screen.findByRole('region', { name: 'Où en est ta gêne ?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guérie' })).toBeInTheDocument();
  });
});
