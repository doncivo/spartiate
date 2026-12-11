import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, IsoDateTime, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { BodyScreen } from './BodyScreen';

/** PLUS-0324 (lot C) : états de « Profil et poids » cités en texte entier (tendance, badge Santé, erreurs). Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003c2' as DeviceId;

describe('PLUS-0324 lot C : BodyScreen', () => {
  let db: TestDb;
  const open = () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
    return render(
      <AppContainerProvider container={container}>
        <BodyScreen />
      </AppContainerProvider>,
    );
  };

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-20T08:00:00.000Z');
  });
  afterEach(async () => {
    useNavigationStore.setState({ ...INITIAL_NAVIGATION });
    vi.restoreAllMocks();
    cleanup();
    await db.close();
  });

  it('plus.profil.poids.tendance-compte : à 14 pesées, la tendance dit « 14 pesées »', async () => {
    const repo = await db.data.repos.bodyWeights();
    for (let day = 1; day <= 14; day++) {
      await repo.saveManual({ date: `2026-10-${String(day).padStart(2, '0')}` as LocalDate, kg: 80 + day / 10, timezone: 'Europe/Paris' }, '2026-10-20' as LocalDate);
    }
    open();
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText('14 pesées')).toBeInTheDocument();
  });

  it('plus.profil.poids.badge-sante : une pesée venue de Santé porte le badge « Apple Santé »', async () => {
    await (await db.data.repos.bodyWeights()).saveHealth({ kg: 81.2, measuredAt: '2026-10-19T06:00:00.000Z' as IsoDateTime, timezone: 'Europe/Paris', healthUuid: 'SYNTH-C-1' }, '2026-10-20' as LocalDate);
    open();
    const section = await screen.findByRole('region', { name: 'POIDS' });
    expect(await within(section).findByText('Apple Santé')).toBeInTheDocument();
  });

  it('plus.profil.profil.erreur-annee : une année de naissance hors plage est refusée avec ses bornes', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Année de naissance'), { target: { value: '1800' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’année de naissance doit être comprise entre 1920 et 2016');
  });

  it('plus.profil.poids.erreur-enregistrement : une écriture de pesée qui échoue dit « L’enregistrement a échoué »', async () => {
    open();
    const field = await screen.findByLabelText('Poids (kg)');
    expect(screen.queryByRole('alert')).toBeNull();
    vi.spyOn(db.data.repos, 'bodyWeights').mockRejectedValue(new Error('écriture refusée (test)'));
    fireEvent.change(field, { target: { value: '81,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pesée' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’enregistrement a échoué');
  });
});
