import { tDisclosure } from '../../i18n/uiDisclosureText';
import type { screen as testingScreen } from '@testing-library/react';
import type { UserEvent } from './user';

/** Requêtes de Testing Library : l'objet `screen` ou le résultat de `within(conteneur)`. */
type Queries = Pick<typeof testingScreen, 'findByRole'>;

const STEP = /^(›|ⓘ|⋯|↳)\s+(.+)$/u;

/**
 * UI-0320b (BL-191, D-1012, D-1013) : ouvre une suite d'éléments repliés par leurs NOMS ACCESSIBLES, pour les tests d'inventaire
 * « rien ne disparaît ». Chaque étape est « glyphe nom » :
 * - `› Titre` : ligne `DisclosureRow` (bouton dont le nom commence par Titre) ;
 * - `ⓘ Sujet` : bouton « Explication : Sujet » ;
 * - `⋯ Sujet` : bouton « Plus d'actions : Sujet » ;
 * - `↳ Libellé` : élément du menu ouvert à l'étape précédente.
 * Une étape introuvable échoue avec son nom. Une ligne déjà ouverte (aria-expanded=true) n'est pas refermée.
 *
 * @example
 * await openPath(user, screen, ['› Réglages', 'ⓘ Seuil', '⋯ Seuil', '↳ Réinitialiser']);
 */
export async function openPath(user: UserEvent, screen: Queries, steps: readonly string[]): Promise<void> {
  for (const step of steps) {
    const match = STEP.exec(step);
    if (!match) throw new Error(`openPath : étape « ${step} » sans glyphe connu (›, ⓘ, ⋯ ou ↳) suivi d'un nom.`);
    const glyph = match[1];
    const name = match[2] ?? '';
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let control: HTMLElement;
    try {
      if (glyph === '›') control = await screen.findByRole('button', { name: new RegExp(`^${escaped}`) });
      else if (glyph === 'ⓘ') control = await screen.findByRole('button', { name: tDisclosure('infoLabel', { subject: name }) });
      else if (glyph === '⋯') control = await screen.findByRole('button', { name: tDisclosure('moreActionsLabel', { subject: name }) });
      else control = await screen.findByRole('menuitem', { name });
    } catch {
      throw new Error(`openPath : « ${step} » introuvable (nom accessible ${name}).`);
    }
    if (control.getAttribute('aria-expanded') === 'true') continue;
    await user.click(control);
  }
}
