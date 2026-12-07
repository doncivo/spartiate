import type { ReactNode } from 'react';
import { NONE } from '../i18n/units';
import './EmptyLine.css';

/** Valeurs qui ne portent aucune information : 0, absence, « — » (tiret long ou court), chaîne vide. */
export type EmptyCandidate = number | string | null | undefined;

/**
 * UI-0320b (BL-191, D-1013 point 2) : vrai si toutes les valeurs sont 0, absentes ou « — » (liste vide comprise) ; la liste est alors
 * masquée et remplacée par une `EmptyLine`. Une valeur négative ou un texte porte une information.
 */
export function allEmpty(values: readonly EmptyCandidate[]): boolean {
  return values.every((value) => {
    if (value === null || value === undefined) return true;
    if (typeof value === 'number') return value === 0 || Number.isNaN(value);
    const text = value.trim();
    return text === '' || text === NONE || text === '-' || text === '0';
  });
}

/**
 * UI-0320b (BL-191, D-1013 point 2) : état vide en une seule ligne (jamais un paragraphe d'explication).
 * Importé directement (`../../ui/EmptyLine`), jamais par le barrel.
 *
 * @example
 * {allEmpty(values) ? <EmptyLine>{t('x.empty')}</EmptyLine> : <List … />}
 */
export function EmptyLine({ children }: { readonly children: ReactNode }) {
  return <div className="ct-empty-line">{children}</div>;
}
