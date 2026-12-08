import { fireEvent, screen } from '@testing-library/react';

/** NUTRI-0322 : ouvre l'explication ⓘ « Explication : <sujet> » (aide des tests seulement). */
export async function openInfo(subject: string): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: `Explication : ${subject}` }));
}

/** Ouvre une ligne « › » (DisclosureRow) par le début de son nom (aide des tests seulement). */
export async function openRow(title: string): Promise<void> {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const row = await screen.findByRole('button', { name: new RegExp(`^${escaped}`) });
  if (row.getAttribute('aria-expanded') !== 'true') fireEvent.click(row);
}

/** Texte d'une explication ouverte : plusieurs phrases y sont réunies, la recherche est donc par sous-chaîne. */
export const tipText = (matcher: string | RegExp): HTMLElement => screen.getByText(matcher, { exact: false });
