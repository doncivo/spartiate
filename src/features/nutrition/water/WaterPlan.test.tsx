import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { openPath } from '../../../ui/testing/openPath';
import { createUser } from '../../../ui/testing/user';
import { NutritionScreen } from '../NutritionScreen';

/**
 * EAU-0330 (BL-208, D-1026) : Nutrition › Plan règle la cible quotidienne (2 500 ml par défaut) et la taille du verre (250 ml par défaut). Réglage local
 * (`nutrition.water`, jamais publié, D-55) ; une valeur hors bornes est refusée et dite, l'ancienne reste.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000d5' as DeviceId;
let db: TestDb;
const open = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: 'strategy' }));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const region = () => screen.findByRole('region', { name: 'Nutrition' });
const openWater = async () => {
  const r = await region();
  await openPath(createUser(), screen, ['› Eau']);
  return within(r);
};

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('EAU-0330 : réglage de l’eau dans Plan', () => {
  it('valeurs par défaut montrées : cible 2 500 ml, verre 250 ml ; rien n’est écrit tant qu’Ali n’a pas enregistré', async () => {
    open();
    const w = await openWater();
    expect(await w.findByLabelText('Cible quotidienne (ml)')).toHaveValue('2500');
    expect(w.getByLabelText('Taille du verre (ml)')).toHaveValue('250');
    expect(await db.data.repos.settings.get('nutrition.water')).toBeNull();
  });

  it('enregistrer : cible et verre gardés dans le réglage local, confirmés ; relus à la réouverture', async () => {
    open();
    const w = await openWater();
    await w.findByLabelText('Cible quotidienne (ml)');
    fireEvent.change(w.getByLabelText('Cible quotidienne (ml)'), { target: { value: '3000' } });
    fireEvent.change(w.getByLabelText('Taille du verre (ml)'), { target: { value: '330' } });
    fireEvent.click(w.getByRole('button', { name: 'Enregistrer l’eau' }));
    expect(await w.findByText('Réglage de l’eau enregistré.')).toBeInTheDocument();
    expect(await db.data.repos.settings.get('nutrition.water')).toEqual({ v: 1, targetMl: 3000, glassMl: 330 });
    cleanup();
    open();
    const again = await openWater();
    expect(await again.findByLabelText('Cible quotidienne (ml)')).toHaveValue('3000');
    expect(again.getByLabelText('Taille du verre (ml)')).toHaveValue('330');
  });

  it('valeur hors bornes ou illisible : refusée et dite, aucune écriture', async () => {
    open();
    const w = await openWater();
    await w.findByLabelText('Cible quotidienne (ml)');
    fireEvent.change(w.getByLabelText('Cible quotidienne (ml)'), { target: { value: '100' } });
    fireEvent.click(w.getByRole('button', { name: 'Enregistrer l’eau' }));
    expect(await w.findByRole('alert')).toHaveTextContent('La cible doit être comprise entre 500 et 10 000 ml.');
    fireEvent.change(w.getByLabelText('Cible quotidienne (ml)'), { target: { value: '2500' } });
    fireEvent.change(w.getByLabelText('Taille du verre (ml)'), { target: { value: 'beaucoup' } });
    fireEvent.click(w.getByRole('button', { name: 'Enregistrer l’eau' }));
    expect(await w.findByRole('alert')).toHaveTextContent('Le verre doit être compris entre 50 et 1 000 ml.');
    await waitFor(async () => expect(await db.data.repos.settings.get('nutrition.water')).toBeNull());
  });
});
