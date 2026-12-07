import { act, fireEvent } from '@testing-library/react';

/**
 * UI-0320b : mini-pilote d'utilisateur (clic, clavier, Tab) au-dessus de `fireEvent`. `@testing-library/user-event` n'est pas une
 * dépendance du projet (une dépendance nouvelle est une décision de l'architecte) : ce pilote couvre ce que les composants de `src/ui` exigent.
 */
export interface UserEvent {
  click(element: Element): Promise<void>;
  /** Touches au format `{Escape}{ArrowDown}{Enter}{End}{Home}{Tab}` envoyées à l'élément actif. */
  keyboard(keys: string): Promise<void>;
  tab(): Promise<void>;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function press(key: string): void {
  const target = document.activeElement ?? document.body;
  const proceed = fireEvent.keyDown(target, { key });
  if (proceed && target instanceof HTMLElement) {
    if (key === 'Enter' && target.tagName === 'BUTTON') fireEvent.click(target);
    if (key === 'Tab') focusNext(false);
  }
  fireEvent.keyUp(target, { key });
}

function focusNext(backwards: boolean): void {
  const all = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE));
  const index = all.indexOf(document.activeElement as HTMLElement);
  const next = all[backwards ? (index <= 0 ? all.length - 1 : index - 1) : (index + 1) % all.length];
  next?.focus();
}

export function createUser(): UserEvent {
  return {
    async click(element) {
      await act(async () => {
        fireEvent.pointerDown(element);
        fireEvent.mouseDown(element);
        if (element instanceof HTMLElement && element.matches(FOCUSABLE)) element.focus();
        fireEvent.pointerUp(element);
        fireEvent.mouseUp(element);
        fireEvent.click(element);
      });
    },
    async keyboard(keys) {
      // Pas d'act() englobant : chaque fireEvent vide ses mises à jour avant l'action par défaut simulée (Tab), comme un navigateur.
      for (const match of keys.matchAll(/\{(\w+)\}/g)) press(match[1] ?? '');
    },
    async tab() {
      press('Tab');
    },
  };
}
