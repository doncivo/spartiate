import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataAccess } from '../../db/repositories';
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
/** Date choisie, puis champ quitté. */
const pickDate = (value: string): void => {
  fireEvent.change(date(), { target: { value } });
  fireEvent.blur(date());
};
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
    pickDate('2026-11-20');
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
    pickDate('2026-11-02');
    const dialog = await screen.findByRole('alertdialog', { name: 'Afficher le bilan du 02/11/2026 ?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
    expect(date()).toHaveValue('2026-11-21');
    expect(field('visbody_weight_kg')).toHaveValue('78,4');
    pickDate('2026-11-02');
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Afficher ce bilan' }));
    expect(date()).toHaveValue('2026-11-02');
    expect(field('visbody_weight_kg')).toHaveValue('79');
  });

  it('bilan existant corrigé puis autre date sans bilan : question, jamais ses valeurs reportées sur une autre date', async () => {
    pickDate('2026-11-02');
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '79,5' } });
    pickDate('2026-11-20');
    const dialog = await screen.findByRole('alertdialog', { name: 'Changer de date ?' });
    expect(date()).toHaveValue('2026-11-02');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Changer de date' }));
    expect(date()).toHaveValue('2026-11-20');
    expect(field('visbody_weight_kg')).toHaveValue('');
  });

  it('date tapée au clavier : aucune question avant la sortie du champ, même en passant par une date qui a un bilan', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.change(date(), { target: { value: '2026-11-20' } });
    fireEvent.blur(date());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(date()).toHaveValue('2026-11-20');
    expect(field('visbody_weight_kg')).toHaveValue('78,4');
  });

  it('date tapée puis Entrée sans quitter le champ : la question passe avant l’enregistrement', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    fireEvent.change(date(), { target: { value: '2026-11-02' } });
    fireEvent.submit(date());
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect((await (await db.data.repos.measurements()).find('2026-11-02' as LocalDate, 'visbody_weight_kg'))?.value).toBe(79);
  });

  it('question de date ouverte : un second envoi n’écrit rien à l’ancienne date', async () => {
    fireEvent.change(field('visbody_weight_kg'), { target: { value: '78,4' } });
    const transaction = vi.spyOn(db.data, 'transaction');
    // Appui sur « Enregistrer » depuis le champ de date : la sortie du champ ouvre la question, puis l'appui arrive au bouton.
    pickDate('2026-11-02');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(screen.getByRole('button', { name: tVisbody('save'), hidden: true }));
    fireEvent.submit(date());
    expect(transaction).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer la saisie' }));
    const repo = await db.data.repos.measurements();
    fireEvent.click(screen.getByRole('button', { name: tVisbody('save') }));
    await screen.findByText(tVisbody('saved'));
    expect(transaction).toHaveBeenCalledTimes(1);
    expect((await repo.find('2026-11-21' as LocalDate, 'visbody_weight_kg'))?.value).toBe(78.4);
    transaction.mockRestore();
  });

  it('rien de saisi : la date change sans question', () => {
    pickDate('2026-11-02');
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

describe('AUDIT-0.34 (même cause qu’UI-7) : bilans non lus, un bilan existant n’est jamais effacé', () => {
  /** Dépôt réel dont les lectures de liste échouent tant que `state.fail`. */
  const failing = (state: { fail: boolean }): DataAccess => {
    const repos = Object.create(db.data.repos) as DataAccess['repos'];
    Object.defineProperty(repos, 'measurements', {
      value: async () => {
        const repo = await db.data.repos.measurements();
        return { ...repo, list: (...args: Parameters<typeof repo.list>) => (state.fail ? Promise.reject(new Error('lecture simulée en échec')) : repo.list(...args)) };
      },
    });
    return { ...db.data, repos };
  };

  it('lecture en échec : enregistrement bloqué ; « Réessayer » complète avec le bilan existant sans toucher à la saisie', async () => {
    cleanup();
    const m = await db.data.repos.measurements();
    await m.save('2026-11-21' as LocalDate, 'visbody_weight_kg', 78);
    await m.save('2026-11-21' as LocalDate, 'visbody_bmr_dakcal', 165);
    const state = { fail: true };
    mountWith({ ...db, data: failing(state) }, <VisbodySection />);
    await screen.findByText(tVisbody('loadFailed'));
    fireEvent.change(field('visbody_fat_pct'), { target: { value: '18' } });
    expect(screen.getByRole('button', { name: tVisbody('save') })).toBeDisabled();
    state.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(field('visbody_weight_kg')).toHaveValue('78'));
    expect(field('visbody_fat_pct')).toHaveValue('18');
    fireEvent.click(screen.getByRole('button', { name: tVisbody('save') }));
    await screen.findByText(tVisbody('saved'));
    const value = async (kind: 'visbody_weight_kg' | 'visbody_bmr_dakcal' | 'visbody_fat_pct') => {
      const row = await m.find('2026-11-21' as LocalDate, kind);
      return row?.deletedAt === null ? row.value : null;
    };
    expect([await value('visbody_weight_kg'), await value('visbody_bmr_dakcal'), await value('visbody_fat_pct')]).toEqual([78, 165, 18]);
  });
});
