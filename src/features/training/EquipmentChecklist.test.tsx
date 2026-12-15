import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EquipmentChecklist } from './EquipmentChecklist';

const ITEMS = [
  { id: 'barbell', nameFr: 'Barre droite', family: 'barre' },
  { id: 'ez-bar', nameFr: 'Barre EZ', family: 'barre' },
  { id: 'dumbbell', nameFr: 'Haltère', family: 'haltère' },
  { id: 'leg-press-machine', nameFr: 'Presse à cuisses', family: 'machine' },
  { id: 'low-pulley', nameFr: 'Poulie basse', family: 'poulie' },
  { id: 'flat-bench', nameFr: 'Banc plat', family: 'banc' },
  { id: 'mat', nameFr: 'Tapis', family: 'accessoire' },
];

afterEach(cleanup);

describe('PLUS-0324 (D-1020) : cases de matériel regroupées par famille', () => {
  it('six familles repliées, compteur global « 3 sur 7 » et par famille', () => {
    render(<EquipmentChecklist items={ITEMS} checked={['barbell', 'ez-bar', 'mat']} onToggle={vi.fn()} />);
    expect(screen.getByText('3 sur 7')).toBeInTheDocument();
    const names = Array.from(document.querySelectorAll('summary')).map((s) => s.textContent);
    expect(names).toEqual(['Barres · 2 sur 2', 'Haltères et kettlebells · 0 sur 1', 'Machines · 0 sur 1', 'Poulies · 0 sur 1', 'Bancs · 0 sur 1', 'Accessoires · 1 sur 1']);
    for (const details of Array.from(document.querySelectorAll('details'))) expect(details.open).toBe(false);
  });

  it('chaque case reste atteignable et signale son changement', () => {
    const onToggle = vi.fn();
    render(<EquipmentChecklist items={ITEMS} checked={[]} onToggle={onToggle} />);
    const group = screen.getByText(/^Machines/).closest('details') as HTMLElement;
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Presse à cuisses' }));
    expect(onToggle).toHaveBeenCalledWith('leg-press-machine', true);
    expect(screen.getAllByRole('checkbox', { hidden: true })).toHaveLength(ITEMS.length);
  });
});
