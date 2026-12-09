import { fireEvent, screen, within } from '@testing-library/react';
import { tDisclosure } from '../../../i18n/uiDisclosureText';

/**
 * SEANCE-0323 : gestes de l'écran de séance compact pour les tests (jamais importé par l'app). Un exercice pas encore commencé ou terminé
 * est replié (séries hors de l'arbre d'accessibilité) : on l'ouvre par le bouton de son nom avant d'agir, comme Ali le toucherait.
 */

/** Ouvre le bloc de l'exercice s'il est replié ; renvoie sa région. */
export async function openExercise(name: string): Promise<HTMLElement> {
  const region = await screen.findByRole('region', { name });
  const toggle = within(region).getByRole('button', { name: (n) => n === name });
  if (toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
  return region;
}

/** Choisit une action du menu ⋯ de l'exercice (+ Série, Remplacer, Sauter, Monter, Descendre, Retirer…). */
export async function exerciseAction(name: string, label: string | RegExp): Promise<void> {
  const region = await screen.findByRole('region', { name });
  fireEvent.click(within(region).getByRole('button', { name: tDisclosure('moreActionsLabel', { subject: name }) }));
  fireEvent.click(await screen.findByRole('menuitem', { name: label }));
}

/** Libellés du menu ⋯ de l'exercice (menu ouvert puis refermé). */
export async function exerciseActions(name: string): Promise<string[]> {
  const region = await screen.findByRole('region', { name });
  const button = within(region).getByRole('button', { name: tDisclosure('moreActionsLabel', { subject: name }) });
  fireEvent.click(button);
  const menu = await screen.findByRole('menu');
  const labels = within(menu)
    .getAllByRole('menuitem')
    .filter((m) => m.getAttribute('aria-disabled') !== 'true')
    .map((m) => m.textContent ?? '');
  fireEvent.click(button);
  return labels;
}

/**
 * Bulle PC liée au bouton ⓘ ouvert (`aria-controls`), jamais la dernière note de la page ; null sur iPhone (feuille : dialogue nommé
 * par le sujet, cherché par l'appelant).
 */
export function infoPanelOf(button: HTMLElement): HTMLElement | null {
  const id = button.getAttribute('aria-controls');
  return id === null ? null : document.getElementById(id);
}

/** Texte d'une explication ⓘ (ouverte puis refermée) ; `scope` : bloc où chercher le bouton. */
export async function infoText(subject: string, scope: HTMLElement = document.body): Promise<string> {
  const button = await within(scope).findByRole('button', { name: tDisclosure('infoLabel', { subject }) });
  fireEvent.click(button);
  const panel = infoPanelOf(button) ?? (await screen.findByRole('dialog', { name: tDisclosure('infoLabel', { subject }) }));
  const text = panel.textContent ?? '';
  const close = within(panel).queryByRole('button', { name: tDisclosure('close') });
  if (close) fireEvent.click(close);
  return text;
}
