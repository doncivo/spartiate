import { render, screen } from '@testing-library/react';
import { createUser } from './user';
import { describe, expect, it } from 'vitest';
import { DisclosureRow } from '../DisclosureRow';
import { InfoTip } from '../InfoTip';
import { OverflowMenu } from '../OverflowMenu';
import { Tabs } from '../Tabs';
import { estimateTabsWidth, expectTabsFit } from './expectTabsFit';
import { openPath } from './openPath';

describe('openPath', () => {
  it('ouvre une suite › ⓘ ⋯ par leurs noms accessibles, puis un élément de menu', async () => {
    window.innerWidth = 1440;
    const user = createUser();
    let picked = '';
    render(
      <DisclosureRow title={'Réglages avancés'}>
        <InfoTip subject="Seuil" text="Seuil d’alerte." />
        <OverflowMenu subject="Seuil" items={[{ id: 'r', label: 'Réinitialiser', onSelect: () => (picked = 'r') }]} />
      </DisclosureRow>,
    );
    await openPath(user, screen, ['› Réglages avancés', 'ⓘ Seuil']);
    expect(screen.getByText('Seuil d’alerte.')).toBeInTheDocument();
    // Ouvrir le menu ⋯ ferme la bulle ⓘ (clic à l'extérieur) : chaque chemin d'inventaire s'ouvre donc séparément.
    await openPath(user, screen, ['⋯ Seuil', '↳ Réinitialiser']);
    expect(picked).toBe('r');
  });

  it('échoue clairement sur une étape introuvable', async () => {
    const user = createUser();
    render(<DisclosureRow title={'A'}>{'x'}</DisclosureRow>);
    await expect(openPath(user, screen, ['› Absent'])).rejects.toThrow(/Absent/);
  });

  it('refuse une étape sans glyphe connu', async () => {
    const user = createUser();
    await expect(openPath(user, screen, ['Absent'])).rejects.toThrow(/›|ⓘ|⋯/);
  });
});

describe('expectTabsFit', () => {
  const items = (labels: string[]) => labels.map((label) => ({ id: label, label }));
  const mount = (labels: string[]) =>
    render(
      <Tabs label="Vues" idBase="t" items={items(labels)} value={labels[0] ?? ''} onChange={() => undefined}>
        {'x'}
      </Tabs>,
    ).container;

  it('accepte 4 onglets courts à 440 px', () => {
    expect(expectTabsFit(mount(['Semaine', 'Mois', 'Année', 'Tout']), 440)).toBe('estimated');
  });

  it('refuse 6 onglets longs à 440 px', () => {
    const container = mount(['Vue d’ensemble', 'Entraînement', 'Nutrition', 'Récupération', 'Composition', 'Mensurations']);
    expect(() => expectTabsFit(container, 440)).toThrow(/440/);
  });

  it('estime la largeur depuis les libellés (limite jsdom : pas de mise en page)', () => {
    expect(estimateTabsWidth(['Semaine'])).toBe(88); // 7 × 8 + 24 de marge + 8 de rembourrage
    expect(estimateTabsWidth(['a', 'b'])).toBe(2 * 44 + 4 + 8);
  });

  it('exige une rangée d’onglets', () => {
    const { container } = render(<div />);
    expect(() => expectTabsFit(container, 440)).toThrow(/tablist/);
  });
});

describe('expectTabsFit : mesure réelle (moteur avec mise en page)', () => {
  const measured = (clientWidth: number, scrollWidth: number) => {
    const { container } = render(
      <Tabs label="Vues" idBase="m" items={[{ id: 'a', label: 'A' }]} value="a" onChange={() => undefined}>
        {'x'}
      </Tabs>,
    );
    const list = container.querySelector('[role="tablist"]') as HTMLElement;
    Object.defineProperty(list, 'clientWidth', { value: clientWidth });
    Object.defineProperty(list, 'scrollWidth', { value: scrollWidth });
    return container;
  };

  it('rend « measured » quand la rangée tient', () => {
    expect(expectTabsFit(measured(400, 400), 440)).toBe('measured');
  });

  it('refuse un défilement caché', () => {
    expect(() => expectTabsFit(measured(400, 520), 440)).toThrow(/défilement caché/);
  });

  it('refuse une mesure faite dans une fenêtre plus large que la largeur demandée', () => {
    expect(() => expectTabsFit(measured(1380, 1380), 440)).toThrow(/non probante/);
  });
});
