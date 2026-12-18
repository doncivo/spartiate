import { describe, expect, it } from 'vitest';
import { trainingSessionFr } from './fr.trainingSession';

/** MYO-1912 (D-1342, Q-164 B) : le texte d'aide du sélecteur dit la règle de volume des myo-reps et du rest-pause (déplacé de src/domain, BL-145). */
describe('texte d’aide du sélecteur (D-1342)', () => {
  it('myo-reps : ⅓ par mini-série, 3 au plus ; rest-pause : 1 série', () => {
    expect(trainingSessionFr.kindHelpTechnique).toContain('⅓');
    expect(trainingSessionFr.kindHelpTechnique).toContain('3 au plus');
    expect(trainingSessionFr.kindHelpTechnique).toContain('rest-pause entière vaut 1 série');
  });
});
