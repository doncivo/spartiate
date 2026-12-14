/**
 * PLUS-0324 (D-1022) : mot à taper pour confirmer une action destructive de la zone « Avancé » de Plus. Casse ignorée, accents facultatifs,
 * espaces de bord ignorés ; tout autre texte refuse.
 */
export type TypedConfirmWord = 'EFFACER' | 'OUBLIER' | 'RÉINITIALISER';

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toUpperCase();

/** Vrai quand `typed` est exactement `word` (casse et accents ignorés). */
export function isTypedConfirmed(typed: string, word: TypedConfirmWord): boolean {
  return fold(typed) === fold(word);
}
