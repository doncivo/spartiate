import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { tAppleIntelligence } from '../../i18n/appleIntelligenceText';
import type { AppleIntelligence, AppleIntelligenceResult } from '../../platform/appleIntelligence';
import { AppleIntelligenceTestRow } from './AppleIntelligenceTestRow';

/** PLUS-0324 (lot s1) : outils de test › Apple Intelligence : l'essai lancé, sa réponse pas encore arrivée. */
afterEach(() => cleanup());

describe('PLUS-0324 lot s1 : outils de test › Apple Intelligence', () => {
  it('plus.test-apple-intelligence.ligne.en-cours : « Essai en cours… » tant que le modèle n’a pas répondu', () => {
    const pending: AppleIntelligence = { probe: () => new Promise<AppleIntelligenceResult>(() => undefined) };
    render(<AppleIntelligenceTestRow appleIntelligence={pending} />);
    fireEvent.click(screen.getByRole('button', { name: tAppleIntelligence('start') }));
    expect(screen.getByText(tAppleIntelligence('running'))).toBeInTheDocument();
  });
});
