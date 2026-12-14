import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { InjuriesSection } from './InjuriesSection';

/** PLUS-0324 (survivants des mutants) : section Blessures sans gêne déclarée. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003e5' as DeviceId;

describe('PLUS-0324 survivants : InjuriesSection', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-20T08:00:00.000Z');
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    render(
      <AppContainerProvider container={container}>
        <InjuriesSection />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.blessures.section.titre : la section est titrée « BLESSURES »', async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'BLESSURES' })).toBeInTheDocument();
  });

  it('plus.blessures.section.mouvements : le groupe des mouvements dit « Mouvements douloureux (facultatif) »', async () => {
    expect(await screen.findByRole('group', { name: 'Mouvements douloureux (facultatif)' })).toBeInTheDocument();
    expect(screen.getByText('Mouvements douloureux (facultatif)')).toBeInTheDocument();
  });

  it('plus.blessures.section.muscle-aucun : la liste des muscles commence par « Aucun »', async () => {
    expect(await screen.findByRole('option', { name: 'Aucun' })).toHaveValue('');
  });
});
