import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { LocalDate } from '../../domain/types';
import { tVisbody, type VisbodyPlainKey } from '../../i18n/visbodyText';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { DEVICE, mountWith, NOW } from '../tracking/testKit';
import { VisbodySection } from './VisbodySection';

/** AUDIT-0.34, UI-6 : un bilan VISBODY en cours de saisie ne disparaît ni en changeant la date, ni en changeant d'onglet. Valeurs inventées. */
let db: TestDb;
const field = (kind: string): HTMLElement => screen.getByLabelText(tVisbody(`field_${kind}` as VisbodyPlainKey));
const date = (): HTMLElement => screen.getByLabelText(tVisbody('date'));
beforeEach(async () => {
  useNavigationStore.setState({ ...INITIAL_NAVIGATION, route: { tab: 'progress' }, progressView: { tab: 'body', body: 'visbody' } });
  db = await openBaseDb(DEVICE, NOW);
  await (await db.data.repos.measurements()).save('2026-11-02' as LocalDate, 'visbody_weight_kg', 79);
  mountWith(db, <VisbodySection />);
  await screen.findByText(tVisbody('first'));
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState({ ...INITIAL_NAVIGATION });
  await db.close();
});
/** Demande de quitter l'écran (barre d'onglets, Ctrl+1 à 5, ou section) : question, « Continuer » garde tout, « Quitter » change d'écran. */
async function expectGuard(leave: () => void, left: () => boolean, kept: () => void): Promise<void> {
  act(leave);
  const dialog = await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
  expect(left()).toBe(false);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(left()).toBe(false);
  kept();
  act(leave);
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
  expect(left()).toBe(true);
  expect(screen.queryByRole('alertdialog')).toBeNull();
}
const nav = () => useNavigationStore.getState();

describe('AUDIT-0.34 UI-6 : bilan VISBODY en cours de saisie', () => {
  it('date corrigée après la saisie, sans bilan ce jour-là : la saisie reste et s’enregistre à la nouvelle date', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    fireEvent.change(date(), { target: { value: '2026-11-20' } });
    expect(field('visbody_weight_kg')).toHaveValue('78,4');
    fireEvent.click(screen.getByRole('button', { name: tVisbody('save') }));
    await screen.findByText(tVisbody('saved'));
    expect((await (await db.data.repos.measurements()).find('2026-11-20' as LocalDate, 'visbody_weight_kg'))?.value).toBe(78.4);
    await waitFor(() => expect(field('visbody_weight_kg')).toHaveValue('78,4'));
    // Enregistré : plus rien à protéger.
    act(() => nav().goToTab('today'));
    expect(nav().route.tab).toBe('today');
  });

  it('date qui a déjà un bilan : question ; « Continuer la saisie » garde date et valeurs, « Afficher ce bilan » le charge', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    const dialog = await screen.findByRole('alertdialog', { name: 'Afficher le bilan du 02/11/2026 ?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
    expect(date()).toHaveValue('2026-11-21');
    expect(field('visbody_weight_kg')).toHaveValue('78,4');
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Afficher ce bilan' }));
    expect(date()).toHaveValue('2026-11-02');
    expect(field('visbody_weight_kg')).toHaveValue('79');
  });

  it('bilan existant corrigé puis autre date sans bilan : question, jamais ses valeurs reportées sur une autre date', async () => {
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '79,5' } });
    fireEvent.change(date(), { target: { value: '2026-11-20' } });
    const dialog = await screen.findByRole('alertdialog', { name: 'Changer de date ?' });
    expect(date()).toHaveValue('2026-11-02');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Changer de date' }));
    expect(date()).toHaveValue('2026-11-20');
    expect(field('visbody_weight_kg')).toHaveValue('');
  });

  it('rien de saisi : la date change sans question', () => {
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(field('visbody_weight_kg')).toHaveValue('79');
  });

  it('autre onglet de Progrès, puis autre onglet de l’app : question ; la saisie est gardée', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    act(() => nav().setProgressView({ body: 'photos' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer la saisie' }));
    expect(nav().progressView.body).toBe('visbody');
    await expectGuard(
      () => nav().goToTab('today'),
      () => nav().route.tab === 'today',
      () => expect(field('visbody_weight_kg')).toHaveValue('78,4'),
    );
  });
});
