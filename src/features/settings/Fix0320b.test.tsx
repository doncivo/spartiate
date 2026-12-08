import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeSigningAlert, createFakeSigningSource } from '../../platform/signing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { TodayScreen } from '../app/TodayScreen';
import { preloadTodayBlocks } from '../app/todayTestPreload';
import { SupplementsTodayCard } from '../nutrition/supplements/SupplementsTodayCard';
import { SupplementsView } from '../nutrition/supplements/SupplementsView';
import { replanSigning } from '../signing/signingRun';
import { SigningAboutRow } from '../signing/SigningAbout';
import { setupSigning } from '../signing/testKit';
import { BodyScreen } from './BodyScreen';
import { PC_MEDIA_QUERY } from '../../ui';

/**
 * FIX-0320b (BL-193, BL-195, BL-196 ; D-1015, D-1017) : un poids affiché dit « tendance » ou « dernière pesée le … » ; chaque valeur
 * d'un complément (heure, dose avec unité) est d'une seule pièce (espace insécable, classe ct-nowrap) ; la ligne de signature SideStore
 * a son titre. Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000f3' as DeviceId;
const NBSP = '\u00a0';
let db: TestDb;

const container = () => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });

describe('FIX-0320b (1) : poids, « tendance » ou « dernière pesée le … »', () => {
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    useNavigationStore.setState(INITIAL_NAVIGATION);
    db = await openBaseDb(DEVICE, '2026-11-04T08:00:00.000Z');
    const weights = await db.data.repos.bodyWeights();
    await weights.saveManual({ date: '2026-11-04' as LocalDate, kg: 81.4, timezone: 'Europe/Paris' }, '2026-11-04' as LocalDate);
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    await db.close();
  });

  it('Aujourd’hui : la valeur en grand est dite « dernière pesée le … »', async () => {
    await preloadTodayBlocks('2026-11-04T08:00:00.000Z', false);
    render(
      <AppContainerProvider container={container()}>
        <TodayScreen />
      </AppContainerProvider>,
    );
    const card = (await screen.findByText('81,4')).closest('section') as HTMLElement;
    expect(within(card).getByText(/dernière pesée le .*4 nov/i)).toBeInTheDocument();
    // TODAY-0321 : « tendance » est dite sur la ligne du poids avec sa valeur (« tendance : en apprentissage »), D-1013.
    expect(within(card).getByText(/dernière pesée le .*4 nov.* · tendance : /i)).toBeInTheDocument();
  });

  it('Plus › Profil et poids : la valeur en grand est dite « dernière pesée le … »', async () => {
    render(
      <AppContainerProvider container={container()}>
        <BodyScreen />
      </AppContainerProvider>,
    );
    const big = await screen.findByText('81,4');
    const block = big.closest('.ct-body__latest') as HTMLElement;
    expect(within(block).getByText(/dernière pesée le .*4 nov/i)).toBeInTheDocument();
  });
});

describe('FIX-0320b (2) : compléments, chaque valeur est d’une seule pièce', () => {
  beforeEach(async () => {
    useNavigationStore.setState(INITIAL_NAVIGATION);
    db = await openBaseDb(DEVICE, '2026-11-13T06:00:00.000Z');
    await (await db.data.repos.supplements()).create({ name: 'Créatine', dose: 5, unit: 'g', times: ['14:15' as LocalTime], days: 127, active: true });
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('carte d’Aujourd’hui : l’heure « 14:15 » et la dose « 5 g » sont chacune insécables', async () => {
    render(
      <AppContainerProvider container={container()}>
        <SupplementsTodayCard />
      </AppContainerProvider>,
    );
    const box = await screen.findByRole('checkbox');
    const time = within(box).getByText('14:15');
    const dose = within(box).getByText('5 g');
    expect(time).toHaveClass('ct-nowrap');
    expect(dose).toHaveClass('ct-nowrap');
    expect(dose.textContent).toBe(`5${NBSP}g`);
  });

  it('liste : dose, heure et jours sont des valeurs insécables séparées par « · »', async () => {
    render(
      <AppContainerProvider container={container()}>
        <SupplementsView today={'2026-11-13' as LocalDate} />
      </AppContainerProvider>,
    );
    const item = await screen.findByRole('listitem', { name: 'Créatine' });
    const dose = within(item).getByText('5 g');
    const time = within(item).getByText('14:15');
    expect(dose).toHaveClass('ct-nowrap');
    expect(dose.textContent).toBe(`5${NBSP}g`);
    expect(time).toHaveClass('ct-nowrap');
    expect(item.textContent).toContain(`5${NBSP}g · 14:15 · `);
  });
});

describe('FIX-0320b (3) : Plus, signature SideStore', () => {
  it('la ligne a le titre « Signature SideStore » ; la valeur dit « Expire le … » (D-1017, lecture prudente)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const source = createFakeSigningSource();
    const h = await setupSigning({ parts: { signing: { source, alert: createFakeSigningAlert() } } });
    source.expireAt('2026-10-14T08:00:00Z');
    await replanSigning(h.container, 'open');
    render(
      <AppContainerProvider container={h.container}>
        <SigningAboutRow />
      </AppContainerProvider>,
    );
    const row = await screen.findByText(/Expire le mer\. 14 oct\. à 10:00 · dans 6 jours/);
    const line = row.closest('[data-kind="signing"]') as HTMLElement;
    expect(within(line).getByText('Signature SideStore')).toBeInTheDocument();
    expect(row.textContent).toBe('Expire le mer. 14 oct. à 10:00 · dans 6 jours');
    expect(row).toHaveClass('ct-settings__hint');
    expect(row).not.toHaveClass('ct-settings__hint--warning');
    await waitFor(() => expect(row).toBeInTheDocument());
    cleanup();
    vi.unstubAllGlobals();
    await h.db.close();
  });

  it('expirée : la valeur porte ct-settings__hint et ct-settings__hint--warning', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const source = createFakeSigningSource();
    const h = await setupSigning({ parts: { signing: { source, alert: createFakeSigningAlert() } } });
    source.expireAt('2026-10-08T07:00:00Z');
    await replanSigning(h.container, 'open');
    render(
      <AppContainerProvider container={h.container}>
        <SigningAboutRow />
      </AppContainerProvider>,
    );
    const row = await screen.findByText(/Signature expirée depuis le/);
    expect(row).toHaveClass('ct-settings__hint');
    expect(row).toHaveClass('ct-settings__hint--warning');
    expect(within(row.closest('[data-kind="signing"]') as HTMLElement).getByText('Signature SideStore')).toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();
    await h.db.close();
  });
});
