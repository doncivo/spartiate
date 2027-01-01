import { describe, expect, it } from 'vitest';
import { trainingSessionFr } from './fr.trainingSession';

/** MYO-1912 (D-1353, D-1354 ; Q-173 B, Q-174 B) : le texte d'aide du sélecteur dit la règle de volume des myo-reps et du rest-pause (déplacé de src/domain, BL-145). */
describe('texte d’aide du sélecteur (D-1353, D-1354)', () => {
  it('myo-reps et rest-pause : 1 série plus ⅔ par mini-série validée, 3 séries au plus ; l’ancienne règle a disparu', () => {
    expect(trainingSessionFr.kindHelpTechnique).toMatch(/^Myo-reps : .*Volume : 1 série plus ⅔ par mini-série validée, 3 séries au plus\.\nRest-pause : .*Volume : 1 série plus ⅔ par mini-série validée, 3 séries au plus\.$/);
    expect(trainingSessionFr.kindHelpTechnique).not.toMatch(/⅓|entière/);
  });
});
