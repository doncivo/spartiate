import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSigningAlert, createFakeSigningSource, type FakeSigningSource } from '../../platform/signing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStatusStore } from '../app/appStatus';
import { replanSigning as replanNotifications } from '../signing/signingRun';
import { SigningAboutRow } from '../signing/SigningAbout';
import { setupSigning as setupReminders, type SigningHarness as ReminderHarness } from '../signing/testKit';
import { SettingsScreen } from './SettingsScreen';

/** PLUS-0324 (lot C) : ligne de signature SideStore de Plus (iPhone), états « profil illisible » et « lecture sans résultat ». Maintenant : jeudi 8 octobre 2026, 10:00 à Paris. */
describe('Plus › Signature SideStore : états (lot C)', () => {
  let h: ReminderHarness;
  let source: FakeSigningSource;
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    source = createFakeSigningSource();
    h = await setupReminders({ parts: { signing: { source, alert: createFakeSigningAlert() } } });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    useAppStatusStore.setState({ sources: {} });
    await h.db.close();
  });

  it('plus.signature.ligne.code-illisible et .echec-lecture : profil illisible, la ligne donne l’heure et le code de la dernière lecture', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    source.fail('profile-unreadable');
    await replanNotifications(h.container, 'open');
    render(
      <AppContainerProvider container={h.container}>
        <SigningAboutRow />
      </AppContainerProvider>,
    );
    expect(await screen.findByText('Dernière lecture sans résultat à 10:00 (profil de signature illisible)')).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-app.signature-sidestore : sur iPhone installé, la ligne « Signature SideStore » donne la date d’expiration dans la carte « État de l’app »', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanNotifications(h.container, 'open');
    render(
      <AppContainerProvider container={h.container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    const expiry = await screen.findByText('Expire le mer. 14 oct. à 10:00 · dans 6 jours');
    expect(screen.getByRole('region', { name: 'État de l’app' })).toContainElement(expiry);
    expect(screen.getByText('Signature SideStore')).toBeInTheDocument();
  });
});
