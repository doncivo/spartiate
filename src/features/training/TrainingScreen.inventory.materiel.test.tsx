import { describeInventoryPart } from '../../../tests/fixtures/training/inventoryHarness';

/**
 * TRAIN-0323 (D-1012) : garde DOM « rien ne disparaît » d'Entraînement, partie « materiel » (outillage : tests/fixtures/training/inventoryHarness.tsx).
 * Plafonds sur signal : sonde d'un élément (waitFor) et titre de l'écran (findByRole), bornent l'arrivée des blocs à la demande, jamais allongés.
 */
describeInventoryPart('materiel', { timeout: 4000, title: 3000 });
