import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { tAppleIntelligence } from '../../i18n/appleIntelligenceText';
import { createFakeAppleIntelligence } from '../../platform/appleIntelligence';
import { AppleIntelligenceTestRow } from './AppleIntelligenceTestRow';

/**
 * PLUS-0324, lot A de l'inventaire : Plus › À propos › Journaux › Outils de test › « Essai Apple Intelligence ». Aide avant lancement et réponse
 * sans durée, construites par le faux de plateforme et citées en entier. Texte d'essai synthétique.
 */
afterEach(() => cleanup());

describe('PLUS-0324 lot A : outils de test › Apple Intelligence', () => {
  it('plus.test-apple-intelligence.ligne.aide : aide avant lancement, aucun appel', () => {
    const fake = createFakeAppleIntelligence([]);
    render(<AppleIntelligenceTestRow appleIntelligence={fake} />);
    expect(screen.getByText('Interroge le modèle local d’Apple (iPhone, iOS 26) avec un texte d’essai fixe. Aucune de tes données n’est envoyée.')).toBeInTheDocument();
    expect(fake.calls()).toBe(0);
  });

  it('plus.test-apple-intelligence.ligne.reponse-sans-duree : réponse sans durée mesurée', async () => {
    const fake = createFakeAppleIntelligence([{ kind: 'answered', prompt: 'Texte synthétique fixe', response: 'Réponse synthétique.', elapsedMs: null }]);
    render(<AppleIntelligenceTestRow appleIntelligence={fake} />);
    fireEvent.click(screen.getByRole('button', { name: tAppleIntelligence('start') }));
    expect(await screen.findByText('Réponse du modèle :')).toBeInTheDocument();
    expect(screen.getByText('Réponse synthétique.')).toBeInTheDocument();
    expect(screen.queryByText(tAppleIntelligence('rowHint'))).toBeNull();
  });
});
