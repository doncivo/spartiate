import { createStore } from 'zustand';
import { plateEntries, unwrittenPlate, type Plate } from '../../../domain/nutrition';
import type { LocalDate, LocalTime } from '../../../domain/types';
import { defineFeatureStore, type AppContainer } from '../../app/container';
import type { Route } from '../../app/navigation';

/**
 * D-1422 (Q-235 B) : assiette en cours, gardée en mémoire jusqu'à la fermeture de l'app (un conteneur par lancement) ; ni base ni synchro. Elle porte
 * son jour, pris au premier aliment : ni une ouverture, ni un autre ajout, ni minuit ne le changent. Elle ne change jamais le jour du Journal.
 */
export interface PlateDraft {
  readonly plate: Plate;
  /** Jour de composition ; `null` : assiette vide. */
  readonly day: LocalDate | null;
  /** Ajout au journal en cours, même si l'écran qui l'a lancé n'est plus là : jamais deux écritures. */
  readonly saving: 'idle' | 'busy' | 'failed';
  /** Ajouts réussis : un Journal rouvert entre-temps relit ses entrées. */
  readonly saved: number;
  readonly searching: boolean;
  /** Route affichée au départ : la même au retour (onglet rouvert) n'est pas une nouvelle demande d'ajout (« + Repas »). */
  readonly route: Route | null;
}

export const plateDraftStore = defineFeatureStore<PlateDraft>(() => createStore<PlateDraft>()(() => ({ plate: [], day: null, saving: 'idle', saved: 0, searching: false, route: null })));

const withPlate = (plate: Plate, day: LocalDate | null): Pick<PlateDraft, 'plate' | 'day'> => ({ plate, day: plate.length === 0 ? null : day });

/** Nouvelle composition ; `date` : jour de la recherche ouverte, retenu seulement pour le premier aliment. */
export function changePlate(container: AppContainer, plate: Plate, date: LocalDate): void {
  plateDraftStore.get(container).setState((s) => ({ ...withPlate(plate, s.day ?? date), saving: s.saving === 'failed' ? 'idle' : s.saving }));
}

/** Écrit l'assiette à son jour ; n'en retire que ce qui est écrit. Échec : rien ne change, `saving` le dit. Rend `true` si c'est écrit. */
export async function commitPlate(container: AppContainer, time: LocalTime): Promise<boolean> {
  const store = plateDraftStore.get(container);
  const { plate, day, saving } = store.getState();
  const drafts = day === null ? null : plateEntries(plate, { date: day, time });
  if (drafts === null || saving === 'busy') return false;
  store.setState({ saving: 'busy' });
  try {
    await (await container.data.repos.mealEntries()).createMany(drafts);
  } catch {
    store.setState({ saving: 'failed' });
    return false;
  }
  store.setState((s) => ({ ...withPlate(unwrittenPlate(s.plate, plate), s.day), saving: 'idle', saved: s.saved + 1 }));
  return true;
}
