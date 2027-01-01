import { createStore } from 'zustand';
import type { Plate } from '../../../domain/nutrition';
import type { LocalDate } from '../../../domain/types';
import { defineFeatureStore } from '../../app/container';
import type { Route } from '../../app/navigation';

/**
 * D-1422 (Q-235 B) : assiette en cours, gardée en mémoire jusqu'à la fermeture de l'app (un conteneur par lancement) ; ni base ni synchro. Le Journal
 * la retrouve à son retour, avec le jour affiché et la recherche ouverte ou fermée au départ.
 */
export interface PlateDraft {
  readonly plate: Plate;
  readonly date: LocalDate | null;
  readonly searching: boolean;
  /** Route affichée au départ : la même au retour (onglet rouvert) n'est pas une nouvelle demande d'ajout (« + Repas »). */
  readonly route: Route | null;
}

export const plateDraftStore = defineFeatureStore<PlateDraft>(() => createStore<PlateDraft>()(() => ({ plate: [], date: null, searching: false, route: null })));
