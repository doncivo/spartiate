import { createContext, useContext } from 'react';
import { useNavigationStore } from '../app/navigation';

/**
 * PLUS-0324 : écrans ouvrables depuis Plus. iPhone : chacun est une route `more` (le retour ramène à l'accueil de Plus) ; PC : chacun
 * s'ouvre dans le panneau de droite (fournisseur local de `SettingsScreenPc`), la liste de gauche reste affichée.
 */
export type PlusScreenId = 'profile' | 'equipment' | 'sources' | 'settings' | 'data' | 'about' | 'health' | 'sync' | 'exportimport' | 'logs' | 'licenses' | 'sidestore' | 'reset';

/** Écran parent (PC : bouton de retour du panneau) ; absent pour les six lignes de l'accueil. */
export const PLUS_PARENT: Readonly<Partial<Record<PlusScreenId, PlusScreenId>>> = {
  health: 'sources',
  sync: 'sources',
  exportimport: 'data',
  logs: 'about',
  licenses: 'about',
  sidestore: 'about',
};

const ROUTE = {
  profile: 'body',
  equipment: 'equipment',
  sources: 'sources',
  settings: 'settings',
  data: 'data',
  about: 'about',
  health: 'health',
  sync: 'sync',
  exportimport: 'exportimport',
  logs: 'logs',
  licenses: 'licenses',
  sidestore: 'sidestore',
  reset: 'reset',
} as const satisfies Record<PlusScreenId, string>;

export const PlusNavContext = createContext<((id: PlusScreenId) => void) | null>(null);

/** Ouvre un écran de Plus : le panneau (PC) ou la route (iPhone). */
export function usePlusOpen(): (id: PlusScreenId) => void {
  const local = useContext(PlusNavContext);
  const navigate = useNavigationStore((s) => s.navigate);
  return local ?? ((id) => navigate({ tab: 'more', screen: ROUTE[id] }));
}

/** Écran de Plus ouvert par la route courante (iPhone) ; `null` = l'accueil. */
export function plusScreenOfRoute(screen: string): PlusScreenId | null {
  const found = (Object.entries(ROUTE) as [PlusScreenId, string][]).find(([, route]) => route === screen);
  return found ? found[0] : null;
}
