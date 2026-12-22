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
const show = (over: Partial<OnboardingDraft>, lean: { leanMassKg?: number | null; leanMassUnreadable?: boolean } = {}) =>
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
    expect(text()).toContain('Masse maigre importée illisible');
  });

  it('hors perte : 2,2 g/kg inchangé, même avec une masse maigre', () => {
    show({ goal: 'muscle', weeklyRatePct: 0.25 }, { leanMassKg: 60 });
    expect(text()).toContain('Protéines : 128 à 176 g par jour');
    expect(text()).toContain('1,6 à 2,2 g');
    expect(text()).not.toContain('masse maigre');
  });
});

describe('NUTRI-1812 : l’assistant lit la dernière masse maigre importée (D-1340)', () => {
  it('écran « Prêt » en perte, 60 kg de masse maigre en base : plafond 186 g', async () => {
    const device = '60000000-0000-4000-8000-0000000000ea' as DeviceId;
    const db = await openBaseDb(device, '2026-11-13T09:00:00.000Z');
    try {
      await (await db.data.repos.measurements()).save('2026-11-10' as LocalDate, 'health_lean_mass_kg', 60);
      await db.data.repos.settings.set('onboarding.draft', { ...emptyDraft(), step: 'result', weightKg: 80, goal: 'fat-loss', weeklyRatePct: -0.5 });
      render(
        <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: device }), data: db.data })}>
          <OnboardingFlow mode="first-launch" onClose={() => undefined} />
        </AppContainerProvider>,
      );
      await waitFor(() => expect(text()).toContain('128 à 186 g'));
      cleanup();
    } finally {
      await db.close();
    }
  });
});
