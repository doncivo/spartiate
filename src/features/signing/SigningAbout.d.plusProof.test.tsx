import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { createFakeSigningAlert, createFakeSigningSource, type FakeSigningAlert, type FakeSigningSource } from '../../platform/signing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStatusStore } from '../app/appStatus';
import { SigningAboutRow } from './SigningAbout';
import { replanSigning } from './signingRun';
import { setupSigning, type SigningHarness } from './testKit';

/**
 * PLUS-0324 (lot D) : ligne « Signature SideStore » de Plus (iPhone), chaque état construit par la source et l'alerte factices puis cité en entier.
 * Maintenant : jeudi 8 octobre 2026, 10:00 à Paris.
 */
describe('Plus › Signature SideStore : états (lot D)', () => {
  let h: SigningHarness;
  let source: FakeSigningSource;
  let alert: FakeSigningAlert;
  const row = () =>
    render(
      <AppContainerProvider container={h.container}>
        <SigningAboutRow />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    source = createFakeSigningSource();
    alert = createFakeSigningAlert();
    h = await setupSigning({ parts: { signing: { source, alert } } });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useAppStatusStore.setState({ sources: {} });
    await h.db.close();
  });

  it('plus.signature.ligne.expire-le : une signature valable dit « Expire le … à … · dans … »', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.expires', { date: 'mer. 14 oct.', time: '10:00', remaining: 'dans 6 jours' }))).toBeInTheDocument();
  });

  it('plus.signature.ligne.expiree : une signature dépassée dit « Signature expirée depuis le … à … »', async () => {
    source.expireAt('2026-10-08T07:00:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.expired', { date: 'jeu. 8 oct.', time: '09:00' }))).toBeInTheDocument();
  });

  it('plus.signature.ligne.inconnue : une lecture sans résultat dit « Date d’expiration inconnue » et que l’alerte est désactivée', async () => {
    source.fail('profile-unreadable');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.unknown'))).toHaveAttribute('data-kind', 'signing-unknown');
    expect(screen.getByText('Date d’expiration inconnue : l’alerte avant expiration est désactivée')).toBeInTheDocument();
  });

  it('plus.signature.ligne.echec-lecture : la dernière lecture sans résultat donne son heure et son code', async () => {
    source.fail('profile-unreadable');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.unknownAt', { time: '10:00', code: t('signing.about.codeUnreadable') }))).toBeInTheDocument();
  });

  it('plus.signature.ligne.code-illisible : le code dit « profil de signature illisible »', async () => {
    source.fail('profile-unreadable');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(/Dernière lecture sans résultat/)).toHaveTextContent(t('signing.about.codeUnreadable'));
    expect(screen.getByText(/Dernière lecture sans résultat/)).toHaveTextContent('profil de signature illisible');
  });

  it('plus.signature.ligne.code-absent : le code dit « profil de signature absent »', async () => {
    source.fail('profile-missing');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(/Dernière lecture sans résultat/)).toHaveTextContent(t('signing.about.codeMissing'));
    expect(screen.getByText(/Dernière lecture sans résultat/)).toHaveTextContent('profil de signature absent');
  });

  it('plus.signature.ligne.alerte-prevue : l’alerte avant expiration est annoncée avec son jour et son heure', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.alertAt', { date: 'mar. 13 oct.', time: '10:00' }))).toHaveAttribute('role', 'status');
  });

  it('plus.signature.ligne.autoriser : notifications non autorisées, le bouton « Autoriser » est proposé', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    h.fake.setPermission('undetermined');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(t('signing.about.allow'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Autoriser les notifications pour l’alerte d’expiration' })).toHaveTextContent('Autoriser');
  });
});
