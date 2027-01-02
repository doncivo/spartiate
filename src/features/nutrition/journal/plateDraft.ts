import { createStore } from 'zustand';
import { plateEntries, plateToRecipeDraft, unwrittenPlate, type MealEntryDraft, type Plate, type Recipe } from '../../../domain/nutrition';
import type { SearchableFood } from '../../../domain/nutrition/foodSearch';
import type { LocalDate, LocalTime } from '../../../domain/types';
import { defineFeatureStore, type AppContainer } from '../../app/container';
import type { Route } from '../../app/navigation';

type Saving = 'idle' | 'busy' | 'failed';

/** Aliment choisi dans la recherche, pas encore ajouté (D-1449). `openedAt` : heure proposée à l'ouverture ; une autre valeur de `time` est un choix d'Ali. */
export interface FoodStep {
  readonly kind: 'food';
  /** Identité de l'étape, gardée par ses modifications : la fin de l'écriture d'une étape ne touche jamais la suivante. */
  readonly id: symbol;
  readonly food: SearchableFood;
  readonly grams: string;
  readonly time: string;
  readonly openedAt: string;
  readonly saving: Saving;
  /** Fiche Open Food Facts périmée proposée faute de réseau : cause dite. */
  readonly staleCause?: string;
  /** Calories recalculées depuis les kJ d'Open Food Facts (D-342). */
  readonly energyFromKj?: boolean;
  /** C-100 : « scan » quand le code vient de la caméra. */
  readonly method?: 'scan';
}

/** Recette choisie dans la recherche, pas encore ajoutée. */
export interface RecipeStep {
  readonly kind: 'recipe';
  readonly id: symbol;
  readonly recipe: Recipe;
  readonly mode: 'servings' | 'grams';
  readonly amount: string;
  readonly time: string;
  readonly saving: Saving;
}

/** Texte tapé pour la quantité d'un aliment ; valable tant que l'assiette porte toujours `grams`. */
export type TypedGrams = Readonly<Record<string, { readonly text: string; readonly grams: number }>>;

export interface DayDraft {
  readonly plate: Plate;
  /** D-1450 : heure du premier aliment, proposée à tous ; `null` : assiette vide. */
  readonly time: string | null;
  /** Ajout de l'assiette au journal en cours, même si l'écran qui l'a lancé n'est plus là : jamais deux écritures. */
  readonly saving: Saving;
  /** Part de l'assiette en cours d'écriture ; un aliment retiré entre-temps en sort : remis ensuite, c'est une nouvelle saisie. */
  readonly writing: Plate;
  readonly step: FoodStep | RecipeStep | null;
  readonly recipeName: string;
  readonly typed: TypedGrams;
}

/**
 * D-1422, D-1448, D-1449 : saisies du Journal pas encore écrites, UNE PAR JOUR, gardées en mémoire jusqu'à la fermeture de l'app (un conteneur par
 * lancement) ; ni base ni synchro. Une assiette ne change jamais de jour et n'est jamais mêlée à celle d'un autre jour.
 */
export interface PlateDrafts {
  readonly days: Readonly<Record<string, DayDraft>>;
  /** Dernière écriture réussie : le Journal affiché relit ses entrées, même si un autre écran l'a lancée. */
  readonly saved: { readonly n: number; readonly day: LocalDate | null; readonly from: 'plate' | 'step' };
  /** Recherche ouverte au départ, et la route d'alors : la même au retour n'est pas une nouvelle demande d'ajout (« + Repas »). */
  readonly searching: LocalDate | null;
  readonly route: Route | null;
}

export const EMPTY_DAY: DayDraft = { plate: [], time: null, saving: 'idle', writing: [], step: null, recipeName: '', typed: {} };

export const plateDraftStore = defineFeatureStore<PlateDrafts>(() => createStore<PlateDrafts>()(() => ({ days: {}, saved: { n: 0, day: null, from: 'plate' }, searching: null, route: null })));

export const hasWork = (draft: DayDraft | undefined): boolean => draft !== undefined && (draft.plate.length > 0 || draft.step !== null);

/** Jours dont une saisie attend, hors jour affiché, du plus ancien au plus récent. */
export const waitingDays = (days: PlateDrafts['days'], shown: LocalDate): readonly LocalDate[] => (Object.keys(days) as LocalDate[]).filter((day) => day !== shown && hasWork(days[day])).sort();

export function changeDay(container: AppContainer, day: LocalDate, change: (draft: DayDraft) => Partial<DayDraft>): void {
  plateDraftStore.get(container).setState((s) => {
    const now = s.days[day] ?? EMPTY_DAY;
    return { days: { ...s.days, [day]: { ...now, ...change(now) } } };
  });
}

/** Assiette vidée : heure, nom de recette et textes tapés partent avec elle. */
const withPlate = (plate: Plate, time: string | null): Partial<DayDraft> => (plate.length === 0 ? { plate, time: null, recipeName: '', typed: {} } : { plate, time });

/** Nouvelle composition ; `start` : heure retenue seulement pour le premier aliment (celle affichée quand il a été choisi). */
export function changePlate(container: AppContainer, day: LocalDate, change: (plate: Plate) => Plate, start: string | null = null): void {
  changeDay(container, day, (d) => {
    const plate = change(d.plate);
    const writing = d.writing.filter((w) => plate.some((i) => i.food.ref === w.food.ref));
    return { ...withPlate(plate, d.time ?? start), writing, saving: d.saving === 'failed' ? 'idle' : d.saving };
  });
}

const draftOf = (container: AppContainer, day: LocalDate): DayDraft => plateDraftStore.get(container).getState().days[day] ?? EMPTY_DAY;
const announce = (container: AppContainer, day: LocalDate, from: 'plate' | 'step'): void => plateDraftStore.get(container).setState((s) => ({ saved: { n: s.saved.n + 1, day, from } }));

/** `kept` : pas écrit, la saisie est toujours là et dit son état ; `dropped` : pas écrit et plus affiché nulle part, à dire par l'appelant. */
export type Written = 'saved' | 'kept' | 'dropped';

/** Écrit l'assiette à son jour ; n'en retire que ce qui est écrit. Échec : rien ne change, `saving` le dit. */
export async function commitPlate(container: AppContainer, day: LocalDate): Promise<Written> {
  const { plate, time, saving } = draftOf(container, day);
  const drafts = time === null ? null : plateEntries(plate, { date: day, time: time as LocalTime });
  if (drafts === null || saving === 'busy') return 'kept';
  changeDay(container, day, () => ({ saving: 'busy', writing: plate }));
  try {
    await (await container.data.repos.mealEntries()).createMany(drafts);
  } catch {
    changeDay(container, day, (d) => ({ saving: d.plate.length === 0 ? 'idle' : 'failed', writing: [] }));
    return draftOf(container, day).plate.length === 0 ? 'dropped' : 'kept';
  }
  changeDay(container, day, (d) => ({ ...withPlate(unwrittenPlate(d.plate, d.writing), d.time), saving: 'idle', writing: [] }));
  announce(container, day, 'plate');
  return 'saved';
}

/** Écrit l'aliment ou la recette en cours ; une étape rouverte entre-temps sur un autre choix n'est pas touchée. */
export async function commitStep(container: AppContainer, day: LocalDate, entry: MealEntryDraft): Promise<Written> {
  const step = draftOf(container, day).step;
  if (step === null || step.saving === 'busy') return 'kept';
  const settle = (next: (now: FoodStep | RecipeStep) => FoodStep | RecipeStep | null): void => changeDay(container, day, (d) => (d.step?.id === step.id ? { step: next(d.step) } : {}));
  changeDay(container, day, () => ({ step: { ...step, saving: 'busy' } }));
  try {
    await (await container.data.repos.mealEntries()).create(entry);
  } catch {
    settle((now) => ({ ...now, saving: 'failed' }));
    return draftOf(container, day).step?.id === step.id ? 'kept' : 'dropped';
  }
  settle(() => null);
  announce(container, day, 'step');
  return 'saved';
}

export type RecipeSaved = 'saved' | 'invalid' | 'error';
const savingRecipes = new WeakMap<AppContainer, Map<LocalDate, Promise<RecipeSaved>>>();

/** Enregistre l'assiette en recette ; un appel pendant le précédent (écran quitté puis rouvert) attend le même résultat. Enregistrée : nom oublié. */
export function savePlateRecipe(container: AppContainer, day: LocalDate, name: string): Promise<RecipeSaved> {
  const running = savingRecipes.get(container) ?? new Map<LocalDate, Promise<RecipeSaved>>();
  savingRecipes.set(container, running);
  const before = running.get(day);
  if (before !== undefined) return before;
  const draft = plateToRecipeDraft(draftOf(container, day).plate, name);
  if (draft === null) return Promise.resolve('invalid');
  const run = (async (): Promise<RecipeSaved> => {
    try {
      await (await container.data.repos.recipes()).create(draft);
      changeDay(container, day, (d) => (d.recipeName === name ? { recipeName: '' } : {}));
      return 'saved';
    } catch {
      return 'error';
    } finally {
      running.delete(day);
    }
  })();
  running.set(day, run);
  return run;
}
