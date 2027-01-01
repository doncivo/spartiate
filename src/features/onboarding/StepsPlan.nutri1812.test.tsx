import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { emptyDraft, type OnboardingDraft } from '../../domain/onboarding';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { OnboardingFlow } from './OnboardingFlow';
import { StepResult } from './StepsPlan';

/** NUTRI-1812 (D-1340) : le repère de protéines de l'écran « Prêt » suit le même plafond que le check-in. */
const show = (over: Partial<OnboardingDraft>, lean: { leanMassKg?: number | null; leanMassUnreadable?: boolean; leanMassOutdated?: boolean } = {}) =>
  render(
    <StepResult
      draft={{ ...emptyDraft(), weightKg: 80, ...over }}
      patch={() => undefined}
      issues={[]}
      today={'2026-11-13' as LocalDate}
      texts={{} as never}
      setText={() => undefined}
      content={null}
      layout="mobile"
      year={2026}
      prefillWeightKg={null}
      healthSource={null}
      {...lean}
    />,
  );
const text = (): string => (screen.getByRole('region', { name: 'Cibles du jour' }).textContent ?? '').replace(/\s/g, ' ');

afterEach(cleanup);

describe('NUTRI-1812 : repère de protéines de l’accueil (D-1340)', () => {
  it('en perte sans masse maigre : 128 à 208 g, repère 2,6 g/kg', () => {
    show({ goal: 'fat-loss', weeklyRatePct: -0.5 });
    expect(text()).toContain('Protéines : 128 à 208 g par jour');
    expect(text()).toContain('1,6 à 2,6 g');
    expect(text()).not.toContain('2,2');
  });

  it('en perte avec 60 kg de masse maigre : jusqu’à 186 g, « 3,1 g/kg de masse maigre (60 kg) »', () => {
    show({ goal: 'fat-loss', weeklyRatePct: -0.5 }, { leanMassKg: 60 });
    expect(text()).toContain('Protéines : 128 à 186 g par jour');
    expect(text()).toContain('jusqu’à 3,1 g/kg de masse maigre (60 kg)');
    expect(text()).not.toContain('2,6');
  });

  it('en perte, masse maigre illisible : plafond sur le poids, et c’est dit', () => {
    show({ goal: 'fat-loss', weeklyRatePct: -0.5 }, { leanMassKg: null, leanMassUnreadable: true });
    expect(text()).toContain('128 à 208 g');
    // SUITES-0347 (D-1421) : ce qui est utilisé à la place, et le geste à faire.
    expect(text()).toContain('Masse maigre importée illisible : le plafond de protéines se calcule sur le poids (2,6 g/kg). Réimporte-la sur l’iPhone : Plus → Apple Santé.');
  });

  it('SUITES-0347 (D-1404) : 130 kg dont 55 kg maigres, 208 à 208 g, jamais « 208 à 170 g »', () => {
    show({ goal: 'fat-loss', weeklyRatePct: -0.5, weightKg: 130 }, { leanMassKg: 55 });
    expect(text()).toContain('Protéines : 208 à 208 g par jour');
    // D-1431 (Q-250 B) : l'explication dit pourquoi les deux nombres sont égaux.
    expect(text()).toContain('Repère en perte : 1,6 g par kilo de poids de corps. Plafond relevé au minimum de 1,6 g/kg : la masse maigre (55 kg) donnerait moins.');
    expect(text()).not.toContain('3,1');
  });

  it('D-1432 (Q-251 B) : masse maigre de plus de 90 jours dite en perte seulement', () => {
    const OUTDATED = 'Masse maigre de plus de 90 jours : plafond calculé sur le poids.';
    show({ goal: 'fat-loss', weeklyRatePct: -0.5 }, { leanMassKg: null, leanMassOutdated: true });
    expect(text()).toContain(OUTDATED);
    expect(text()).not.toContain('illisible');
    cleanup();
    show({ goal: 'muscle', weeklyRatePct: 0.25 }, { leanMassKg: null, leanMassOutdated: true });
    expect(text()).not.toContain(OUTDATED);
  });

  // Relecture à froid de #391 : l'accueil arrondissait au plus proche, le moteur au-dessus.
  it('SUITES-0347 (D-1404) : en perte, même minimum que le check-in, arrondi au-dessus (81,3 kg : 131 g)', () => {
    show({ goal: 'fat-loss', weeklyRatePct: -0.5, weightKg: 81.3 }, { leanMassKg: 40 });
    expect(text()).toContain('Protéines : 131 à 131 g par jour');
    cleanup();
    show({ goal: 'fat-loss', weeklyRatePct: -0.5, weightKg: 81.3 });
    expect(text()).toContain('Protéines : 131 à 211 g par jour');
  });

  it('hors perte : 2,2 g/kg inchangé, même avec une masse maigre', () => {
    show({ goal: 'muscle', weeklyRatePct: 0.25 }, { leanMassKg: 60 });
    expect(text()).toContain('Protéines : 128 à 176 g par jour');
    expect(text()).toContain('1,6 à 2,2 g');
    expect(text()).not.toContain('masse maigre');
  });
});

describe('NUTRI-1812 : l’assistant lit la dernière masse maigre importée (D-1340)', () => {
  // SUITES-0347 (D-1405) : la mesure sert 90 jours (15/08 au 13/11), plus au 91e.
  it.each([
    ['2026-11-10', '128 à 186 g'],
    ['2026-08-15', '128 à 186 g'],
    ['2026-08-14', '128 à 208 g'],
  ])('écran « Prêt » en perte, 60 kg de masse maigre mesurés le %s : %s', async (measuredOn, range) => {
    const device = '60000000-0000-4000-8000-0000000000ea' as DeviceId;
    const db = await openBaseDb(device, '2026-11-13T09:00:00.000Z');
    try {
      await (await db.data.repos.measurements()).save(measuredOn as LocalDate, 'health_lean_mass_kg', 60);
      await db.data.repos.settings.set('onboarding.draft', { ...emptyDraft(), step: 'result', weightKg: 80, goal: 'fat-loss', weeklyRatePct: -0.5 });
      render(
        <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: device }), data: db.data })}>
          <OnboardingFlow mode="first-launch" onClose={() => undefined} />
        </AppContainerProvider>,
      );
      await waitFor(() => expect(text()).toContain(range));
      expect(text().includes('Masse maigre de plus de 90 jours')).toBe(measuredOn === '2026-08-14');
      cleanup();
    } finally {
      await db.close();
    }
  });
});
