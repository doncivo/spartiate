import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyInventory } from '../../../domain/training/equipment';
import type { EquipmentInventory, ProgressionEquipment } from '../../../domain/training/types';
import { tPlates } from '../../../i18n/trainingPlatesText';
import { PlateCalculator, PlatesDisclosure } from './PlateCalculator';

/**
 * PLATES-0330 (D-1024) : calculateur de disques, composant à la demande. Barre du profil par type, masse par défaut dite, nombre de disques,
 * « Au plus près », barre guidée Smith sans poids à vide, mentions « à vérifier en salle ». Valeurs inventées.
 */

const profile = (patch: Partial<EquipmentInventory>): ProgressionEquipment => ({ inventory: { ...emptyInventory(), ...patch }, increments: {}, vestKg: null });
const HOME = profile({
  barbells: [{ type: 'Barre longue', weightKg: 20, equipmentId: 'barbell' }],
  platesPerSideKg: [20, 15, 10, 5, 2.5, 1.25].map((weightKg) => ({ weightKg, count: 2 })),
});
const sideText = (kgs: readonly string[]): string => tPlates('side', { plates: kgs.map((kg) => tPlates('item', { kg })).join(tPlates('join')) });
const calc = (): HTMLElement => screen.getByRole('group', { name: tPlates('title') });

afterEach(cleanup);

describe('PLATES-0330 : PlateCalculator', () => {
  it('82,5 kg, barre de 20 kg du profil → « Par côté : 20 kg + 10 kg + 1,25 kg »', () => {
    render(<PlateCalculator exercise={{ equipment: ['barbell', 'flat-bench'] }} profile={HOME} initialKg={82.5} />);
    expect(within(calc()).getByLabelText(tPlates('total'))).toHaveValue('82,5');
    expect(within(calc()).getByText(sideText(['20', '10', '1,25']))).toBeInTheDocument();
    expect(within(calc()).queryByText(tPlates('standard'))).toBeNull();
  });

  it('charge impossible → « Au plus près : 80 kg » et ses disques', () => {
    render(<PlateCalculator exercise={{ equipment: ['barbell'] }} profile={HOME} initialKg={81} />);
    expect(within(calc()).getByText(tPlates('nearest', { loaded: '80', total: '81' }))).toBeInTheDocument();
    expect(within(calc()).getByText(sideText(['20', '10']))).toBeInTheDocument();
  });

  it('barre EZ absente du profil → masse par défaut dite ; aucun disque → jeu standard dit', () => {
    render(<PlateCalculator exercise={{ equipment: ['ez-bar'] }} profile={profile({})} initialKg={30} />);
    expect(within(calc()).getByText(tPlates('barDefault', { name: tPlates('kindEz'), kg: '10' }))).toBeInTheDocument();
    expect(within(calc()).getByText(tPlates('standard'))).toBeInTheDocument();
    expect(within(calc()).getByText(sideText(['10']))).toBeInTheDocument();
  });

  it('Smith sans poids à vide → « à vérifier en salle », aucun disque annoncé', () => {
    render(<PlateCalculator exercise={{ equipment: ['smith-machine'] }} profile={HOME} initialKg={60} />);
    expect(within(calc()).getByText(tPlates('barUnknown'))).toBeInTheDocument();
    expect(within(calc()).queryByText(/^Par côté/)).toBeNull();
  });

  it('Smith avec poids à vide du profil → calcul avec lui', () => {
    const smith = profile({ ...HOME.inventory, barbells: [{ type: 'Guidée', weightKg: 15, equipmentId: 'smith-machine' }] });
    render(<PlateCalculator exercise={{ equipment: ['smith-machine'] }} profile={smith} initialKg={55} />);
    expect(within(calc()).getByText(sideText(['20']))).toBeInTheDocument();
    expect(within(calc()).queryByText(tPlates('barUnknown'))).toBeNull();
  });

  it('disques à vérifier dans le profil → mention « à vérifier en salle »', () => {
    render(<PlateCalculator exercise={{ equipment: ['barbell'] }} profile={profile({ ...HOME.inventory, toVerify: ['plates'] })} initialKg={60} />);
    expect(within(calc()).getByText(tPlates('toVerify'))).toBeInTheDocument();
  });

  it('choix de la barre : deux barres du profil, le calcul suit', () => {
    const two = profile({ ...HOME.inventory, barbells: [...HOME.inventory.barbells, { type: 'Barre droite', weightKg: 10, equipmentId: 'barbell' }] });
    render(<PlateCalculator exercise={{ equipment: ['barbell'] }} profile={two} initialKg={50} />);
    expect(within(calc()).getByText(sideText(['15']))).toBeInTheDocument();
    const select = within(calc()).getByLabelText(tPlates('bar')) as HTMLSelectElement;
    const straight = within(select).getByRole('option', { name: tPlates('barOption', { name: 'Barre droite', kg: '10' }) }) as HTMLOptionElement;
    fireEvent.change(select, { target: { value: straight.value } });
    expect(within(calc()).getByText(sideText(['20']))).toBeInTheDocument();
  });
});

describe('PLATES-0330 : PlatesDisclosure (fiche, proposition)', () => {
  it('bouton « Disques » qui ouvre et ferme le calculateur sur la charge donnée', () => {
    render(<PlatesDisclosure exercise={{ equipment: ['barbell'] }} profile={HOME} initialKg={82.5} />);
    expect(screen.queryByRole('group', { name: tPlates('title') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: tPlates('open') }));
    expect(within(calc()).getByText(sideText(['20', '10', '1,25']))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tPlates('close') }));
    expect(screen.queryByRole('group', { name: tPlates('title') })).toBeNull();
  });

  it('exercice sans barre → rien', () => {
    const { container } = render(<PlatesDisclosure exercise={{ equipment: ['dumbbell'] }} profile={HOME} initialKg={20} />);
    expect(container).toBeEmptyDOMElement();
  });
});
