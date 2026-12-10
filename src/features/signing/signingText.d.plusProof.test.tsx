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
 * PLUS-0324 (lot D) : textes de signingText (délai restant de la ligne « Signature SideStore », titre de l'alerte avant expiration), états construits
 * par la source et l'alerte factices. Maintenant : jeudi 8 octobre 2026, 10:00 à Paris.
 */
describe('Plus › Signature SideStore : délais et alerte (lot D)', () => {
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
    source = createFakeSigningSource();
    alert = createFakeSigningAlert();
    h = await setupSigning({ parts: { signing: { source, alert } } });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    useAppStatusStore.setState({ sources: {} });
    await h.db.close();
  });

  it('plus.signature.ligne.delai-jours : à six jours de l’expiration, la ligne dit « dans 6 jours »', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(/^Expire le/)).toHaveTextContent(t('signing.about.remainingDays', { n: 6 }));
    expect(screen.getByText(/^Expire le/)).toHaveTextContent('dans 6 jours');
  });

  it('plus.signature.ligne.delai-heures : à trente heures de l’expiration, la ligne dit « dans 30 h »', async () => {
    source.expireAt('2026-10-09T14:00:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(/^Expire le/)).toHaveTextContent(t('signing.about.remainingHours', { n: 30 }));
    expect(screen.getByText(/^Expire le/)).toHaveTextContent('dans 30 h');
  });

  it('plus.signature.ligne.delai-minutes : à quarante minutes de l’expiration, la ligne dit « dans 40 min »', async () => {
    source.expireAt('2026-10-08T08:40:00Z');
    await replanSigning(h.container, 'open');
    row();
    expect(await screen.findByText(/^Expire le/)).toHaveTextContent(t('signing.about.remainingMinutes', { n: 40 }));
    expect(screen.getByText(/^Expire le/)).toHaveTextContent('dans 40 min');
  });

  it('plus.signature.ligne.notification-alerte : l’alerte programmée avant l’expiration a pour titre « Spartiate va expirer »', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanSigning(h.container, 'open');
    expect(alert.scheduled).toHaveLength(1);
    expect(alert.scheduled[0]?.title).toBe(t('signing.alertTitle'));
    expect(alert.scheduled[0]?.title).toBe('Spartiate va expirer');
  });
});
