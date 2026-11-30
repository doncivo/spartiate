import { describe, expect, it } from 'vitest';
import { catalogText } from './catalogText';
import { formatQuantity } from './units';
import { tNutrition } from './nutritionText';
import { tTraining } from './trainingText';

/**
 * I18N-0314 (C-084, Q-59 A, D-1007) : un paramètre de message suivi de kcal, pas, m, g ou ml n'accepte qu'un « nombre formaté » produit par
 * `formatQuantity` (espace fine insécable U+202F des milliers). Le refus d'un `number`, d'une chaîne ou d'une variable est vérifié par le
 * compilateur : les `@ts-expect-error` ci-dessous font échouer `npm run typecheck` le jour où le type cesse de refuser.
 */
const tLocal = catalogText({ energy: '{n} kcal', steps: '{count} pas ({percent} %)', range: '{min} à {max} m', duration: '{n} min', plain: 'Jour {day}', over: '{n} minutes' } as const);

describe('I18N-0314 : nombre formaté obligatoire', () => {
  it('affiche « 1 250 kcal » avec l’espace fine insécable, sans changement sous 1 000', () => {
    expect(tLocal('energy', { n: formatQuantity(1250) })).toBe('1\u202F250 kcal');
    expect(tLocal('energy', { n: formatQuantity(850) })).toBe('850 kcal');
    expect(tLocal('range', { min: formatQuantity(1000), max: formatQuantity(22.5) })).toBe('1\u202F000 à 22,5 m');
    expect(tNutrition('kcalValue', { n: formatQuantity(2400) })).toBe('2\u202F400 kcal');
    expect(tTraining('sessionDoneDistance', { n: formatQuantity(12000) })).toBe('12\u202F000 m');
  });

  it('refuse à la compilation un nombre brut, une variable ou un objet non formatés', () => {
    const kcal = 1250;
    const params = { n: kcal };
    const text = '1250';
    const compiled = [
      // @ts-expect-error un number brut n'est pas un nombre formaté
      () => tLocal('energy', { n: 1250 }),
      // @ts-expect-error une variable number non plus
      () => tLocal('energy', { n: kcal }),
      // @ts-expect-error ni un objet passé par une variable
      () => tLocal('energy', params),
      // @ts-expect-error ni une chaîne quelconque
      () => tLocal('energy', { n: text }),
      // @ts-expect-error `steps` : seul `count` est suivi de « pas », le nombre brut y est refusé
      () => tLocal('steps', { count: 8000, percent: 80 }),
      // @ts-expect-error catalogue réel (Nutrition)
      () => tNutrition('kcalValue', { n: 1250 }),
      // @ts-expect-error catalogue réel (Entraînement)
      () => tTraining('sessionDoneDistance', { n: 1250 }),
    ];
    expect(compiled).toHaveLength(7);
  });

  it('laisse les autres paramètres libres (« min » n’est pas « m », « Jour {day} » sans unité)', () => {
    expect(tLocal('steps', { count: formatQuantity(8000), percent: 80 })).toBe('8\u202F000 pas (80 %)');
    expect(tLocal('duration', { n: 45 })).toBe('45 min');
    expect(tLocal('over', { n: 3 })).toBe('3 minutes');
    expect(tLocal('plain', { day: 'lundi' })).toBe('Jour lundi');
  });
});
