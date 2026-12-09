import { fireEvent, screen } from '@testing-library/react';
import { tNutrition } from '../../../i18n/nutritionText';

/** NUTRI-0322 : ouvre « + Ajouter » puis choisit l'entrée du menu (Rechercher, Ajout rapide, Repas rapides, Recettes). Aide des tests seulement. */
export async function chooseAdd(label: string): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: tNutrition('addMenu') }));
  fireEvent.click(await screen.findByRole('menuitem', { name: label }));
}
