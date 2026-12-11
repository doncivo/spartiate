import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { createFakeSigningAlert, createFakeSigningSource, type FakeSigningAlert, type FakeSigningSource } from '../../platform/signing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStatusStore } from '../app/appStatus';
import { replanSigning as replanNotifications } from '../signing/signingRun';
import { SigningAboutRow } from '../signing/SigningAbout';
import { setupSigning as setupReminders, type SigningHarness as ReminderHarness } from '../signing/testKit';

/** PLUS-0324 (lot s0) : ligne de signature SideStore (iPhone) : délai en minutes, notifications refusées, titre de la notification avant expiration. Maintenant : jeudi 8 octobre 2026, 10:00 à Paris. */
describe('PLUS-0324 lot s0 : Plus › Signature SideStore', () => {
  let h: ReminderHarness;
  let source: FakeSigningSource;
  let alert: FakeSigningAlert;
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    source = createFakeSigningSource();
    alert = createFakeSigningAlert();
    h = await setupReminders({ parts: { signing: { source, alert } } });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    useAppStatusStore.setState({ sources: {} });
    await h.db.close();
  });
  const renderRow = () =>
    render(
      <AppContainerProvider container={h.container}>
        <SigningAboutRow />
      </AppContainerProvider>,
    );

  it('plus.signature.ligne.delai-minutes : expiration dans 40 minutes, la ligne dit « dans 40 min »', async () => {
    source.expireAt('2026-10-08T08:40:00Z');
    await replanNotifications(h.container, 'open');
    renderRow();
    expect(await screen.findByText(/^Expire le /)).toHaveTextContent(t('signing.about.remainingMinutes', { n: 40 }));
    expect(screen.getByText(/^Expire le /)).toHaveTextContent('10:40');
  });

  it('plus.signature.ligne.notifications-refusees : autorisation refusée, l’avertissement remplace l’alerte prévue', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    h.fake.setPermission('denied');
    await replanNotifications(h.container, 'open');
    renderRow();
    expect(await screen.findByText(t('signing.about.notificationsDenied'))).toBeInTheDocument();
    expect(screen.getByText('Expire le mer. 14 oct. à 10:00 · dans 6 jours')).toBeInTheDocument();
  });

  it('plus.signature.ligne.notification-alerte : l’alerte planifiée avant expiration porte le titre « Spartiate va expirer »', async () => {
    source.expireAt('2026-10-14T08:00:00Z');
    await replanNotifications(h.container, 'open');
    expect(alert.scheduled).toHaveLength(1);
    expect(alert.scheduled[0]).toMatchObject({ title: t('signing.alertTitle') });
    expect(alert.scheduled[0]?.zone).toBe('Europe/Paris');
  });
});
