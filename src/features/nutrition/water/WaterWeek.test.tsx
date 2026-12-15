import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../../app/navigation';
import { NutritionScreen } from '../NutritionScreen';

/**
 * EAU-0330 (BL-208, D-1026) : Nutrition › Bilan montre l'eau des 7 derniers jours (du plus ancien au jour en cours). Un jour sans verre dit « aucun verre »,
 * jamais « 0 ml » ; la moyenne ne compte que les jours saisis. Données synthétiques, jour local 2026-11-09.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000d6' as DeviceId;
const day = (s: string) => s as LocalDate;
let db: TestDb;
const fr = (n: number): string => n.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ');
const open = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'nutrition', screen: 'dashboard' }));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
};
const weekList = async () => within(await screen.findByRole('list', { name: 'Eau sur 7 jours' }));

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('EAU-0330 : eau sur 7 jours dans Bilan', () => {
  it('semaine sans verre : sept lignes « aucun verre », aucune moyenne, jamais 0', async () => {
    open();
    const list = await weekList();
    expect(list.getAllByRole('listitem')).toHaveLength(7);
    expect(list.getAllByText('aucun verre')).toHaveLength(7);
    expect(screen.queryByText(/\b0 ml/)).toBeNull();
    expect(screen.getByText('Aucune moyenne : aucun verre saisi')).toBeInTheDocument();
  });

  it('verres de la semaine : total par jour, cible atteinte dite, moyenne des seuls jours saisis ; le jour 8 est hors fenêtre', async () => {
    const repo = await db.data.repos.waterIntakes();
    await repo.add({ date: day('2026-11-09'), time: '09:00', ml: 2000 });
    await repo.add({ date: day('2026-11-09'), time: '15:00', ml: 600 });
    await repo.add({ date: day('2026-11-07'), time: '10:00', ml: 1500 });
    await repo.add({ date: day('2026-11-02'), time: '10:00', ml: 4000 });
    open();
    const list = await weekList();
    const items = list.getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(items[6]).toHaveTextContent(`${fr(2600)} ml`);
    expect(items[6]).toHaveTextContent('cible atteinte');
    expect(items[4]).toHaveTextContent(`${fr(1500)} ml`);
    expect(items[4]).not.toHaveTextContent('cible atteinte');
    expect(items[5]).toHaveTextContent('aucun verre');
    expect(screen.getByText(`Moyenne des jours saisis : ${fr(2050)} ml`)).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toContain(fr(4000));
  });
});
