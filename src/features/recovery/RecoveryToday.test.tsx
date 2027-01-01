import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { Contributor, RecoveryDayOutput, RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { RecoveryToday } from './RecoveryToday';
import { RecoverySteps } from './RecoverySteps';

/** TODAY-0321 (D-1013) : explications derrière ⓘ, exertion et zone derrière ›, pas dans le check-in (RecoverySteps). */
const open = (...steps: string[]): Promise<void> => openPath(createUser(), screen, steps);

/** I5-02 point 2.1 : cadrans Recovery, Exertion, Sommeil et tuile Pas d'Aujourd'hui ; jamais de faux zéro, jamais de diagnostic. */
const DEVICE = '60000000-0000-4000-8000-0000000000e2' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z';
let db: TestDb;

const contributors: Contributor[] = [
  { key: 'hrv', value: 1.1, weight: 0.7 },
  { key: 'resting_hr', value: -0.9, weight: 0.3 },
  { key: 'sleep', value: 0.9, weight: null },
];
const summary = (patch: Partial<RecoveryDaySummary> = {}): RecoveryDaySummary => ({
  day: '2026-11-10',
  level: 'A',
  recovery: 72,
  abstainReason: null,
  quality: 'good',
  exertion: 3.46,
  exertionPrevDay: 0,
  sleepMinutes: 432,
  sleepNeedMinutes: 450,
  sleepScore: 96,
  bedtimeSigmaMinutes: 20,
  targetZone: { from: 6, to: 8 },
  hrvMs: 60,
  restingHr: 50,
  learningNights: 14,
  contributors,
  explanationKeys: ['exertion_cardio_not_counted'],
  computedAt: '2026-11-10T07:00:00.000Z',
  ...patch,
});
const save = async (s: RecoveryDaySummary): Promise<void> => {
  const output: RecoveryDayOutput = { summary: s, muscles: [] };
  await (await db.data.repos.recovery()).saveDay(output);
};
/**
 * Texte de l'écran SANS le journal de facteurs de la veille (I6-01) : ses libellés sont des cases à cocher choisies par Ali (PRD § 16.7 : « Caféine
 * après 16 h », « Maladie »), pas un texte de l'app sur son état ; les gardes « aucun chiffre sans donnée » et « aucun mot de diagnostic » portent
 * sur les cadrans et les avis de récupération, qu'elles continuent de couvrir en entier.
 */
const textWithoutJournal = (): string => {
  const clone = document.body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.ct-factors').forEach((node) => node.remove());
  return clone.textContent ?? '';
};
const mount = (os: 'ios' | 'other' = 'ios') =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os } })}>
      <RecoveryToday />
    </AppContainerProvider>,
  );
const mountSteps = (os: 'ios' | 'other' = 'ios') =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os } })}>
      <RecoverySteps />
    </AppContainerProvider>,
  );

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('états', () => {
  it('chargement : message de chargement annoncé', () => {
    mount();
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la récupération');
  });

  it('jamais importé (iPhone) : invite vers Plus, Apple Santé, Raccourcis, sans erreur ni chiffre', async () => {
    mount();
    expect(await screen.findByText('Aucune donnée de récupération importée pour l’instant.')).toBeInTheDocument();
    await open('ⓘ Récupération');
    expect(screen.getByText(/Plus → Apple Santé → Raccourcis/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(textWithoutJournal()).not.toMatch(/\d/);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Apple Santé' }));
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'health' });
  });

  it('jamais reçu (PC) : le dit sans bouton ni erreur', async () => {
    mount('other');
    expect(await screen.findByText('Aucun résumé de récupération reçu de l’iPhone.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ouvrir Apple Santé' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('échec de lecture : message et Réessayer, puis les cadrans', async () => {
    await save(summary());
    const spy = vi.spyOn(db.data.repos, 'recovery').mockRejectedValueOnce(new Error('boom'));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Lecture impossible des données de récupération.');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('img', { name: /Recovery : 72 sur 100/ })).toBeInTheDocument();
    expect(spy).toHaveBeenCalled();
  });

  it('données périmées : le dernier résumé reçu est ancien, le texte le dit', async () => {
    await save(summary({ day: '2026-11-05', computedAt: '2026-11-05T07:00:00.000Z' }));
    mount('other');
    expect(await screen.findByText(/Dernier résumé reçu il y a 5 jours/)).toBeInTheDocument();
    await open('ⓘ Récupération');
    expect(screen.getByText(/Résumé du/)).toBeInTheDocument();
  });

  it('PC : un résumé vieux de 20 jours est affiché, avec la date et l’avis périmé (jamais « aucun résumé »)', async () => {
    await save(summary({ day: '2026-10-21', computedAt: '2026-10-21T07:00:00.000Z' }));
    mount('other');
    expect(await screen.findByText(/Dernier résumé reçu il y a 20 jours/)).toBeInTheDocument();
    await open('ⓘ Récupération');
    expect(screen.getByText(/Résumé du/)).toBeInTheDocument();
    expect(screen.queryByText('Aucun résumé de récupération reçu de l’iPhone.')).toBeNull();
  });

  it('iPhone : résumé sans état d’import (historique restauré) : l’ancienneté vient de son instant de calcul', async () => {
    await save(summary({ day: '2026-11-04', computedAt: '2026-11-04T07:00:00.000Z' }));
    mount();
    expect(await screen.findByText(/Dernier import il y a 6 jours/)).toBeInTheDocument();
  });

  it('import ancien sur iPhone : le dit', async () => {
    await save(summary({ day: '2026-11-06', computedAt: '2026-11-06T07:00:00.000Z' }));
    await (await db.data.repos.recoverySamples()).recordImport({ type: 'hrv', importedAt: '2026-11-06T07:00:00.000Z', newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 });
    mount();
    expect(await screen.findByText(/Dernier import il y a 4 jours/)).toBeInTheDocument();
  });
});

describe('cadrans', () => {
  it('valeurs, qualité, contributeurs, explication et mention « pas un avis médical »', async () => {
    await save(summary());
    mount('other');
    expect(await screen.findByRole('img', { name: /Recovery : 72 sur 100/ })).toBeInTheDocument();
    // Trois cases : HRV, FC au repos, Sommeil (valeur et effet sur le score).
    const cases = within(screen.getByRole('list', { name: 'Ce qui compte' }));
    expect(cases.getByText('60 ms')).toBeInTheDocument();
    expect(cases.getByText('50 bpm')).toBeInTheDocument();
    expect(cases.getByText('7 h 12')).toBeInTheDocument();
    expect(screen.getByText('Bonne forme, séance normale')).toBeInTheDocument();
    expect(screen.getByText('HRV au-dessus de ta base')).toBeInTheDocument();
    expect(screen.getByText('FC de repos au-dessus de ta base')).toBeInTheDocument();
    expect(screen.getByText('Sommeil court : score ajusté')).toBeInTheDocument();
    // Exertion et zone cible derrière ›.
    await open('› Exertion et zone cible');
    expect(screen.getByText(/Exertion : 3,5 sur 10/)).toBeInTheDocument();
    // Qualité, explication et mention « pas un avis médical » derrière ⓘ Récupération ; le besoin derrière ⓘ Sommeil.
    await open('ⓘ Récupération');
    expect(screen.getByText(/Données de la nuit : complètes/)).toBeInTheDocument();
    expect(screen.getByText(/Résumé calculé avant que le cardio saisi ne soit compté : l’Exertion de ce jour ne porte que sur la musculation\./)).toBeInTheDocument();
    expect(screen.getByText(/Estimation, pas un avis médical\./)).toBeInTheDocument();
    await open('ⓘ Sommeil');
    expect(screen.getByText('Besoin : 7 h 30')).toBeInTheDocument();
  });

  // SUITES-0347 (D-1412, D-1413) : tests qui figeaient l'ⓘ séparé du score et la phrase de D-1361 réécrits.
  it('D-1412 (Q-226 B) : un seul ⓘ dans la carte pour le score, dans l’en-tête, la méthode à la suite des explications', async () => {
    await save(summary());
    mount('other');
    await screen.findByRole('img', { name: /Recovery : 72 sur 100/ });
    expect(screen.getByRole('button', { name: 'Explication : Récupération' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Explication : Recovery' })).toBeNull();
    await open('ⓘ Récupération');
    expect(screen.getByText(/Données de la nuit : complètes/)).toHaveTextContent(/Estimation, pas un avis médical\. Le score compare/);
  });

  it('D-1413 (Q-227 B) : la méthode dit « en deux à trois jours », sans « logarithme »', async () => {
    await save(summary());
    mount('other');
    await screen.findByRole('img', { name: /Recovery : 72 sur 100/ });
    await open('ⓘ Récupération');
    expect(screen.getByText(/Données de la nuit : complètes/)).toHaveTextContent(
      'Le score compare la moyenne sur 7 jours de la HRV à ta base, avec la FC de repos de la nuit. Une mauvaise nuit isolée pèse moins ; une fatigue qui dure apparaît en deux à trois jours.',
    );
    expect(document.body.textContent).not.toMatch(/logarithme|un à deux jours/);
  });

  it('D-1367 (Q-215 B) : nuit écartée, l’ⓘ de la carte l’ajoute après la méthode, une seule fois ; sinon rien', async () => {
    const sentence = /Une nuit à HRV très haute n’entre pas dans la moyenne sur 7 jours\./;
    await save(summary({ explanationKeys: ['hrv_night_excluded'] }));
    const view = mount('other');
    await screen.findByRole('img', { name: /Recovery : 72 sur 100/ });
    await open('ⓘ Récupération');
    const shown = screen.getByText(sentence).textContent ?? '';
    expect(shown).toMatch(/en deux à trois jours\. Une nuit à HRV très haute/);
    expect(shown.split('Une nuit à HRV très haute')).toHaveLength(2);
    view.unmount();
    await save(summary());
    mount('other');
    await screen.findByRole('img', { name: /Recovery : 72 sur 100/ });
    await open('ⓘ Récupération');
    expect(screen.getByText(/moyenne sur 7 jours de la HRV/)).toBeInTheDocument();
    expect(screen.queryByText(sentence)).toBeNull();
  });

  it('baseline non prête : « En apprentissage J+5/14 », aucun score, aucun 0', async () => {
    await save(summary({ recovery: null, abstainReason: 'baseline_incomplete', quality: 'insufficient', learningNights: 5 }));
    mount('other');
    expect(await screen.findByRole('img', { name: /Recovery : en apprentissage J\+5\/14/ })).toBeInTheDocument();
    expect(screen.getByText('J+5/14')).toBeInTheDocument();
    await open('ⓘ Récupération');
    expect(screen.getByText(/Données de la nuit : insuffisantes/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Recovery' })).queryByText('0')).toBeNull();
  });

  it('Recovery nulle pour une mesure absente : la raison, jamais 0', async () => {
    await save(summary({ recovery: null, abstainReason: 'measure_missing_hrv', quality: 'insufficient' }));
    mount('other');
    expect(await screen.findByText('Pas de HRV mesurée cette nuit : aucun score calculé.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Recovery : aucun score/ })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Recovery' })).queryByText('0')).toBeNull();
  });

  it('Exertion à zéro : « aucune séance comptée », pas de zéro ; sommeil inconnu : non mesuré', async () => {
    await save(summary({ exertion: 0, sleepMinutes: null, sleepScore: null }));
    mount('other');
    expect(await screen.findByText('Sommeil non mesuré')).toBeInTheDocument();
    await open('› Exertion et zone cible');
    expect(screen.getByText('Aucune séance de musculation comptée')).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('aucun mot de diagnostic', async () => {
    await save(summary({ explanationKeys: ['sleep_short', 'sleep_debt', 'baseline_outliers_excluded', 'level_b_absolute_thresholds', 'exertion_cardio_not_counted'] }));
    mount('other');
    await screen.findByRole('img', { name: /Recovery/ });
    expect(textWithoutJournal()).not.toMatch(/diagnostic|maladie|malade|pathologi|surentra|danger|alerte/i);
  });
});

describe('Pas (déplacés dans le check-in du matin : RecoverySteps)', () => {
  it('iPhone : pas du jour et moyenne 7 jours, sans classement', async () => {
    await save(summary());
    const samples = await db.data.repos.recoverySamples();
    const input = (day: string, value: number) => ({ type: 'pas' as const, startAt: `${day}T12:00:00.000Z`, endAt: `${day}T12:00:00.000Z`, value, stage: null, source: 'pas.csv' });
    await samples.upsertTotals([input('2026-11-08', 6000), input('2026-11-10', 8000)], '2026-11-10T08:00:00.000Z');
    await samples.recordImport({ type: 'pas', importedAt: '2026-11-10T08:00:00.000Z', newestSampleAt: '2026-11-10T12:00:00.000Z', added: 2, duplicates: 0, rejected: 0 });
    mountSteps();
    const tile = await screen.findByRole('region', { name: 'Pas' });
    expect(await within(tile).findByText(/8\s000/)).toBeInTheDocument();
    expect(within(tile).getByText(/7\s000/)).toBeInTheDocument();
    expect(within(tile).getByText('Moyenne sur 2 jours connus (sur 7)')).toBeInTheDocument();
  });

  it('PC : « sur l’iPhone », aucune valeur inventée', async () => {
    await save(summary());
    mountSteps('other');
    const tile = await screen.findByRole('region', { name: 'Pas' });
    expect(within(tile).getByText('Les pas restent sur l’iPhone : ils ne sont pas publiés vers le PC.')).toBeInTheDocument();
    expect(tile.textContent ?? '').not.toMatch(/\d/);
  });

  it('iPhone sans pas importés : le dit', async () => {
    await save(summary());
    await (await db.data.repos.recoverySamples()).recordImport({ type: 'hrv', importedAt: '2026-11-10T08:00:00.000Z', newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 });
    mountSteps();
    expect(await screen.findByText('Aucun pas importé ces 7 derniers jours.')).toBeInTheDocument();
  });
});

/** C-070 : le cardio saisi compte dans l'Exertion (`cardioCounted`, D-220) : aucun texte ne dit le contraire. */
describe('portée de l’Exertion (C-070)', () => {
  it('le cadran dit que le cardio saisi est compté, jamais « non compté »', async () => {
    await save(summary({ explanationKeys: ['exertion_cardio_not_counted'] }));
    mount();
    await screen.findByRole('img', { name: /Recovery : 72 sur 100/ });
    await open('› Exertion et zone cible');
    await open('ⓘ Récupération');
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/cardio non compté/);
    expect(text).not.toMatch(/cardio n’est pas compté/);
    expect(text).toMatch(/Musculation et cardio saisi/);
    expect(text).not.toMatch(/non compté/);
  });
});
