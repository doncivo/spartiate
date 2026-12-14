import { describe, expect, it } from 'vitest';
import { isTypedConfirmed } from './typedConfirm';

describe('isTypedConfirmed (D-1022)', () => {
  it('accepte le mot, sans casse ni accents', () => {
    expect(isTypedConfirmed('OUBLIER', 'OUBLIER')).toBe(true);
    expect(isTypedConfirmed(' oublier ', 'OUBLIER')).toBe(true);
    expect(isTypedConfirmed('reinitialiser', 'RÉINITIALISER')).toBe(true);
    expect(isTypedConfirmed('RÉINITIALISER', 'RÉINITIALISER')).toBe(true);
    expect(isTypedConfirmed('effacer', 'EFFACER')).toBe(true);
  });
  it('refuse tout autre texte', () => {
    for (const bad of ['', ' ', 'OUBLI', 'OUBLIERR', 'O U B L I E R', 'effacer', 'OUI']) expect(isTypedConfirmed(bad, 'OUBLIER'), bad).toBe(false);
    expect(isTypedConfirmed('OUBLIER', 'RÉINITIALISER')).toBe(false);
  });
});
