import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { BodyScreen } from './BodyScreen';

/** PLUS-0324 (survivants des mutants) : écran « Profil et poids », titres, retour, badge de saisie, aide du profil, section Blessures. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003e4' as DeviceId;

describe('PLUS-0324 survivants : BodyScreen', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-20T08:00:00.000Z');
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-10-19' as LocalDate, kg: 81.2, timezone: 'Europe/Paris' }, '2026-10-20' as LocalDate);
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <BodyScreen />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    useNavigationStore.setState({ ...INITIAL_NAVIGATION });
    vi.restoreAllMocks();
    cleanup();
    await db.close();
  });

  it('plus.profil.poids.tendance : avec une seule pesée, la tendance dit « tendance en apprentissage · 1 / 14 pesées »', async () => {
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText('tendance en apprentissage · 1 / 14 pesées')).toHaveClass('ct-body__hint');
  });

  it('plus.profil.entete.titre : le titre de l’écran est « Profil et poids »', async () => {
    expect(await screen.findByRole('heading', { level: 1, name: 'Profil et poids' })).toBeInTheDocument();
  });

  it('plus.profil.entete.retour : le bouton de retour s’appelle « Retour »', async () => {
    expect(await screen.findByRole('button', { name: 'Retour' })).toBeInTheDocument();
  });

  it('plus.profil.poids.badge-manuel : une pesée saisie à la main porte le badge « saisie »', async () => {
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText('saisie')).toHaveClass('ct-body__badge');
  });

  it('plus.profil.profil.aide-profil : l’aide du profil dit « Tout est facultatif : une case vide reste vide, sans valeur par défaut. »', async () => {
    expect(await screen.findByText('Tout est facultatif : une case vide reste vide, sans valeur par défaut.')).toBeInTheDocument();
  });

  it('plus.profil.profil.titre : la section du profil est titrée « PROFIL »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'PROFIL' })).toBeInTheDocument();
  });

  it('plus.blessures.section.section : l’écran affiche la section « BLESSURES » avec sa mise en garde', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'BLESSURES' })).toBeInTheDocument();
    expect(await screen.findByText('Spartiate évite ces mouvements dans ses propositions ; il ne remplace pas un avis médical. Ces informations sont synchronisées entre tes appareils, chiffrées, et présentes dans l’export, qui, lui, n’est pas chiffré.')).toBeInTheDocument();
  });
});
