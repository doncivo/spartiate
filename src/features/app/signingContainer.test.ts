import { describe, expect, it } from 'vitest';
import { createAppContainer } from './container';

/** BL-145 (SHELL-0306) : déplacé de src/platform/signing/signing.test.ts, qui franchissait la couche platform → features. */
describe('conteneur de l’app : signature', () => {
  it('le résolveur n’est consommé que par bootstrap : le conteneur par défaut est non pris en charge', () => {
    const container = createAppContainer({ hlc: {} as never, data: {} as never });
    expect(container.signing.source.supported).toBe(false);
  });
});
