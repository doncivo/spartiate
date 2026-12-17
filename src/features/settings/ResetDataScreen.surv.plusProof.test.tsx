// PLUS-0324 (survivants) : Plus › Repartir de zéro, chaque ligne de l'écran est dite en entier, en français littéral.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ResetDataScreen } from './ResetDataScreen';

const DEVICE = '60000000-0000-4000-8000-0000000003f1' as DeviceId;

describe('Plus › Repartir de zéro : lignes de l’écran (survivants)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-12-09T08:00:00.000Z');
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync: null });
    render(
      <AppContainerProvider container={container}>
        <ResetDataScreen onDone={() => undefined} />
      </AppContainerProvider>,
    );
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.repartir-de-zero.ecran.intro : l’introduction est dite en entier', () => {
    expect(screen.getByText('Efface toutes tes données pour commencer l’usage réel avec une app comme neuve.')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-profil : la ligne du profil effacé est dite en entier', () => {
    expect(screen.getByText('Profil, objectifs, gênes déclarées et onboarding')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-entrainement : la ligne de l’entraînement effacé est dite en entier', () => {
    expect(screen.getByText('Exercices perso, programmes, routines, profils de matériel, séances et séries, progression et décisions, cycles, liens vidéo choisis')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-complements : la ligne des compléments effacés est dite en entier', () => {
    expect(screen.getByText('Compléments et prises')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-cardio : la ligne du cardio effacé est dite en entier', () => {
    expect(screen.getByText('Séances de cardio et tracés GPS')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-nutrition : la ligne de la nutrition effacée est dite en entier', () => {
    expect(screen.getByText('Journal alimentaire, aliments perso, recettes, favoris, cibles et check-ins, journées complètes, verres d’eau')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-corps : la ligne du corps effacé est dite en entier', () => {
    expect(screen.getByText('Pesées, mensurations, photos (fiches et fichiers), entrées Renpho')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-recuperation : la ligne de la récupération effacée est dite en entier', () => {
    expect(screen.getByText('Récupération : résumés, échantillons importés, facteurs')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.retour : le bouton de retour porte son nom entier', () => {
    expect(screen.getByRole('button', { name: 'Retour à Plus' })).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.efface-technique : la ligne technique effacée est dite en entier', () => {
    expect(screen.getByText('Conflits de synchro et comptes rendus de report (ils contiennent des valeurs)')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.garde-reglages : la ligne des réglages gardés est dite en entier', () => {
    expect(screen.getByText('Tes réglages de cet appareil : apparence, notifications, raccourcis, verrouillage')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.garde-contenu : la ligne du contenu gardé est dite en entier', () => {
    expect(screen.getByText('Le contenu fourni avec l’app : la bibliothèque d’exercices embarquée, les programmes de départ, la table Ciqual (tes exercices perso sont effacés)')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.garde-exclusions : la ligne des exercices écartés gardés est dite en entier', () => {
    expect(screen.getByText('Les exercices que tu as écartés (« ne plus proposer ») : ils restent écartés, ici et sur tes autres appareils')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.garde-sante : la ligne du dossier Santé gardé est dite en entier', () => {
    expect(screen.getByText('Le dossier Santé d’iCloud Drive n’est pas touché : le prochain import relira les fichiers présents.')).toBeInTheDocument();
  });

  it('plus.repartir-de-zero.ecran.confirmation-placeholder : le champ de confirmation montre EFFACER en suggestion', () => {
    expect(screen.getByLabelText('Pour confirmer, tape EFFACER')).toHaveAttribute('placeholder', 'EFFACER');
  });
});
