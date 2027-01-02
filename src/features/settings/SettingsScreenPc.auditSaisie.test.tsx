import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { tTraining } from '../../i18n/trainingText';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { readTrainingData } from '../training/trainingState';
import { SettingsScreenPc } from './SettingsScreenPc';

/** Q-205 B (relecture ergonomie) : Plus sur PC change de panneau sans route ; la question passe aussi par là. Valeurs inventées. */
const DEVICE = '60000000-0000-4000-8000-0000000005a8' as DeviceId;
let db: TestDb;
// Écran à la demande et données d'entraînement (catalogue, programmes), lus une fois avant le cas : aucun import à froid pendant une attente d'une seconde.
beforeAll(async () => {
  await import('./PlusEquipment');
  const warm = await openBaseDb(DEVICE, '2026-12-22T08:00:00.000Z');
  await readTrainingData(warm.data);
  await warm.close();
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-12-22T08:00:00.000Z');
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

it('Matériel modifié, puis une autre ligne de gauche : question ; ligne déjà ouverte : rien', async () => {
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop: createFakeDesktop() })}>
      <SettingsScreenPc />
    </AppContainerProvider>,
  );
  const list = within(screen.getByRole('complementary'));
  const panel = (): string | null => screen.getByRole('region', { name: /^(Matériel|À propos)$/ }).getAttribute('data-panel');
  const name = (): HTMLElement => screen.getByLabelText(tTraining('profileName'));
  fireEvent.click(await list.findByRole('button', { name: /^Matériel/ }));
  fireEvent.click(await screen.findByRole('button', { name: tTraining('duplicate') }));
  fireEvent.click(await screen.findByRole('button', { name: tTraining('editProfile') }));
  fireEvent.change(await screen.findByLabelText(tTraining('profileName')), { target: { value: 'Salle inventée' } });
  fireEvent.click(list.getByRole('button', { name: /^Matériel/ }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(name()).toHaveValue('Salle inventée');
  fireEvent.click(list.getByRole('button', { name: /^À propos/ }));
  fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' })).getByRole('button', { name: 'Continuer la saisie' }));
  expect(panel()).toBe('equipment');
  expect(name()).toHaveValue('Salle inventée');
  fireEvent.click(list.getByRole('button', { name: /^À propos/ }));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
  expect(panel()).toBe('about');
});
