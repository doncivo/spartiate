import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import type { Exercise } from '../../../domain/training/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { ProgressionTuning } from './ProgressionTuning';

/** MOTEUR-0307 (§ 11, D-902) : réglages du moteur d'un exercice, dans sa fiche. Base SQLite réelle, données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003a7' as DeviceId;
const BENCH = { id: 'bench-press-barbell', nameFr: 'Développé couché', metric: 'load-reps' } as unknown as Exercise;
let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-29T17:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});
const stored = async () => (await db.data.repos.progression()).configOverrides('bench-press-barbell');

async function open(): Promise<void> {
  render(<ProgressionTuning access={db.data} exercise={BENCH} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Réglages du moteur' }));
}

describe('MOTEUR-0307 : réglages du moteur dans la fiche', () => {
  it('fermé par défaut ; ouvert : un champ par réglage, vide, valeur par défaut et bornes dites', async () => {
    await open();
    const gain = screen.getByLabelText('Hausse maximale par séance (%)');
    expect(gain).toHaveValue('');
    expect(screen.getByText('Par défaut : 10 · de 1 à 10')).toBeInTheDocument();
    expect(screen.getByLabelText('Charge en deload (%)')).toBeInTheDocument();
  });

  it('enregistrer : la surcharge est écrite (fraction), relue au prochain affichage ; message dit', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Hausse maximale par séance (%)'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));
    expect(await screen.findByText('Réglages enregistrés : la prochaine proposition en tient compte.')).toBeInTheDocument();
    expect(await stored()).toEqual({ maxGainPerSession: 0.05 });
    cleanup();
    await open();
    await waitFor(() => expect(screen.getByLabelText('Hausse maximale par séance (%)')).toHaveValue('5'));
  });

  it('hors bornes : rien n’est écrit, le champ est désigné', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Hausse maximale par séance (%)'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));
    expect(await screen.findByText('Valeur hors des bornes : Hausse maximale par séance (%).')).toBeInTheDocument();
    expect(await stored()).toEqual({});
  });

  it('valeurs par défaut : toutes les surcharges effacées', async () => {
    await (await db.data.repos.progression()).saveConfigOverrides('bench-press-barbell', { stallSessions: 5 });
    await open();
    await waitFor(() => expect(screen.getByLabelText('Séances sans progrès avant stagnation')).toHaveValue('5'));
    fireEvent.click(screen.getByRole('button', { name: 'Revenir aux valeurs par défaut' }));
    await waitFor(async () => expect(await stored()).toEqual({}));
    expect(screen.getByLabelText('Séances sans progrès avant stagnation')).toHaveValue('');
  });
});
