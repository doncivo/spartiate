import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tToday } from '../../i18n/todayText';
import { tTracking } from '../../i18n/trackingText';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { TrackingProgress } from './TrackingProgress';

import { CheckinSuivis, DEVICE, mountWith, NOW, seedSteps } from './testKit';
import type { FormattedNumber } from '../../i18n/types';

/** SUIVIS-029a : objectif de pas sur Aujourd'hui et moyenne hebdomadaire dans Progrès › Suivis. */
let db: TestDb;
/** Le texte du DOM est normalisé par Testing Library (espaces fines insécables → espace), pas la chaîne attendue : même normalisation ici. */
/** TODAY-0321 (D-1013) : la raison d'un pas absent est derrière ⓘ « Objectif de pas ». */
const openReason = (): Promise<void> => openPath(createUser(), screen, [`ⓘ ${tTracking('stepsGoalTitle')}`]);
const fr = (n: number): FormattedNumber => n.toLocaleString('fr-FR').replace(/\s/g, ' ') as FormattedNumber;

beforeEach(async () => {
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Aujourd’hui : objectif de pas', () => {
  it('iPhone, total du jour : « 6 500 / 8 000 pas (81 %) » et une barre doublée du texte', async () => {
    await seedSteps(db, [['2026-11-20', 9000], ['2026-11-21', 6500]]);
    mountWith(db, <CheckinSuivis />);
    const card = await screen.findByRole('region', { name: tToday('checkinTitle') });
    expect(await within(card).findByText(tTracking('stepsProgress', { steps: fr(6500), goal: fr(8000), percent: 81 }))).toBeInTheDocument();
    const bar = within(card).getByRole('progressbar', { name: tTracking('stepsGoalTitle') });
    expect(bar).toHaveAttribute('aria-valuenow', '81');
    expect(within(card).queryByText(tTracking('stepsReached'))).toBeNull();
  });

  it('objectif réglé et atteint : le dit', async () => {
    await db.data.repos.settings.set('today.prefs', { v: 1, stepsDaily: 6000, zone2WeeklyMin: 150, hrMax: null });
    await seedSteps(db, [['2026-11-21', 6500]]);
    mountWith(db, <CheckinSuivis />);
    expect(await screen.findByText(tTracking('stepsReached'))).toBeInTheDocument();
    expect(screen.getByText(tTracking('stepsProgress', { steps: fr(6500), goal: fr(6000), percent: 108 }))).toBeInTheDocument();
  });

  it('pas.csv jamais lu (absent ou illisible) : « — » et la raison, aucun 0', async () => {
    mountWith(db, <CheckinSuivis />);
    await screen.findByText(tTracking('stepsGoalTitle'));
    await openReason();
    await screen.findByText(tTracking('stepsReason_never_read'));
    const block = document.querySelector('[data-steps]');
    expect(block).not.toBeNull();
    // TODAY-0321 (D-1013) : plus de « — » seul, la raison remplace la valeur.
    expect(block?.textContent ?? '').not.toMatch(/\b0\b/);
    expect(block?.textContent ?? '').not.toContain('—');
  });

  it('fichier lu sans total aujourd’hui : la raison', async () => {
    await seedSteps(db, [['2026-11-20', 9000]]);
    mountWith(db, <CheckinSuivis />);
    await screen.findByText(tTracking('stepsGoalTitle'));
    await openReason();
    expect(await screen.findByText(tTracking('stepsReason_no_today'))).toBeInTheDocument();
  });

  it('PC : pas locaux à l’iPhone, la raison, aucune valeur', async () => {
    await seedSteps(db, [['2026-11-21', 6500]]);
    mountWith(db, <CheckinSuivis />, 'other');
    await screen.findByText(tTracking('stepsGoalTitle'));
    await openReason();
    expect(await screen.findByText(tTracking('stepsReason_on_pc'))).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});

describe('Progrès › Suivis : objectif et moyenne hebdomadaire', () => {
  it('moyennes des 4 semaines (jours connus, jours à l’objectif) ; semaine sans pas masquée (PROG-0322, D-1013)', async () => {
    await seedSteps(db, [['2026-11-16', 10000], ['2026-11-17', 6000], ['2026-11-21', 8000]]);
    mountWith(db, <TrackingProgress />);
    const steps = await screen.findByRole('region', { name: tTracking('stepsWeeksTitle') });
    expect(await within(steps).findByText(tTracking('stepsWeekLine', { avg: fr(8000), n: 3, g: 2 }))).toBeInTheDocument();
    expect(within(steps).queryAllByText(tTracking('missing'))).toHaveLength(0);
    expect(within(steps).getAllByRole('listitem')).toHaveLength(1);
  });

  it('régler l’objectif : enregistré dans le réglage local ; hors bornes : refusé avec la plage, rien d’écrit', async () => {
    mountWith(db, <TrackingProgress />);
    const input = await screen.findByLabelText(tTracking('goalSteps'));
    fireEvent.change(input, { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: tTracking('goalsSave') }));
    expect(await screen.findByText(tTracking('issue_range', { min: fr(1000), max: fr(50000) }))).toBeInTheDocument();
    expect(await db.data.repos.settings.get('today.prefs')).toBeNull();
    fireEvent.change(input, { target: { value: '10000' } });
    fireEvent.click(screen.getByRole('button', { name: tTracking('goalsSave') }));
    expect(await screen.findByText(tTracking('goalsSaved'))).toBeInTheDocument();
    expect(await db.data.repos.settings.get('today.prefs')).toEqual({ v: 1, stepsDaily: 10000, zone2WeeklyMin: 150, hrMax: null });
  });

  it('PC : la raison, aucune moyenne inventée', async () => {
    await seedSteps(db, [['2026-11-21', 8000]]);
    mountWith(db, <TrackingProgress />, 'other');
    const steps = await screen.findByRole('region', { name: tTracking('stepsWeeksTitle') });
    expect(await within(steps).findByText(tTracking('stepsReason_on_pc'))).toBeInTheDocument();
  });
});
