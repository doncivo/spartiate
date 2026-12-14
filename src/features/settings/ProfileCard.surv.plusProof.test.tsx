import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ProfileCard } from './ProfileCard';

/** PLUS-0324 (survivants des mutants) : ligne « Profil et poids » du groupe MOI sans profil ni pesée. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003e3' as DeviceId;

describe('PLUS-0324 survivants : ProfileCard', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-04T08:00:00.000Z');
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <ProfileCard />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.accueil-iphone.groupe-moi.profil-resume-vide : sans rien de saisi, le résumé dit « Taille, poids et objectif »', async () => {
    expect(await screen.findByText('Taille, poids et objectif')).toHaveClass('ct-settings__hint');
  });

  it('plus.accueil-iphone.groupe-moi.profil-et-poids : la ligne porte le libellé « Profil et poids »', async () => {
    await screen.findByText('Taille, poids et objectif');
    expect(screen.getByText('Profil et poids')).toBeInTheDocument();
  });
});
