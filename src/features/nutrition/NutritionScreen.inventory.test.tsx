import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { addDays } from '../../domain/localDate';
import type { MealEntryDraft, RecipeDraft } from '../../domain/nutrition';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tNutrition } from '../../i18n/nutritionText';
import { tRecipes } from '../../i18n/recipesText';
import { tSupplements } from '../../i18n/supplementsText';
import { PC_MEDIA_QUERY } from '../../ui';
import { estimateTabsWidth } from '../../ui/testing/expectTabsFit';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { NutritionScreen } from './NutritionScreen';
import { quickAddDraft, saveManualTarget, saveNutritionPrefs } from './useCases';

/**
 * NUTRI-0322 (D-1012, D-1013, D-1020, D-1030) : garde DOM « rien ne disparaît » de Nutrition (6 onglets devenus 3 : Journal, Bilan, Plan).
 * Pour chaque élément de docs/refonte/inventaire/nutrition.json, sur iPhone (disposition mobile) et sur PC, le test rend le nouvel écran sur
 * une base SQLite réelle (données synthétiques), ouvre le chemin ›, ⓘ ou ⋯ de l'élément (`openPath`), puis vérifie son texte (clé de
 * l'inventaire, paramètres remplacés par « n'importe quoi ») ou sa sonde. Un élément sans règle fait échouer le test ; un élément « vérifié
 * ailleurs » (`own`) nomme le test existant qui le prouve (états d'échec, saisie clavier PC, scanner).
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;
const NOW = '2026-11-09T11:00:00.000Z'; // lundi 9 novembre 2026
const TODAY = '2026-11-09' as LocalDate;
const d = (n: number): LocalDate => addDays(TODAY, n);

type Layout = 'mobile' | 'pc';
interface InventoryElement {
  readonly id: string;
  readonly cle: string | readonly string[] | null;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
  readonly cible: string;
}
const inventory = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/refonte/inventaire/nutrition.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };

// --- Textes : résolution des clés `<module>#<chemin>` de l'inventaire en regex. ---
const modules = import.meta.glob('../../i18n/fr*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string | null {
  const mod = modules[`../../i18n/${module}.ts`];
  if (mod === undefined) return null;
  for (const value of Object.values(mod)) {
    if (typeof value !== 'object' || value === null) continue;
    const direct = (value as Record<string, unknown>)[path];
    if (typeof direct === 'string') return direct;
  }
  return null;
}
const SPACES = new RegExp(`[${String.fromCharCode(160, 8239, 8201)}]`, "g");
const norm = (text: string): string => text.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templateRegex = (template: string): RegExp => new RegExp(norm(template).split(/\{\w+\}/).map(escapeRe).join('[^]*?'));
function keyRegexes(cle: string): RegExp[] {
  const [module, path] = cle.split('#') as [string, string];
  const out: RegExp[] = [];
  for (const variant of [path, path.endsWith('One') ? path.slice(0, -3) : `${path}One`, `${path}Many`, `${path}Plural`]) {
    const text = lookup(module, variant);
    if (text !== null && norm(text) !== '') out.push(templateRegex(text));
  }
  return out;
}
const keysOf = (e: InventoryElement): string[] => (e.cle === null ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle as string]);
function domText(): string {
  const labels = Array.from(document.body.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label') ?? '');
  const values = Array.from(document.body.querySelectorAll('input, select')).map((n) => (n as HTMLInputElement).value ?? '');
  return norm(`${document.body.textContent ?? ''} ${labels.join(' ')} ${values.join(' ')}`);
}
async function seen(patterns: readonly (RegExp | string)[], timeout = 3000): Promise<boolean> {
  try {
    await waitFor(
      () => {
        const text = domText();
        if (!patterns.some((p) => (typeof p === 'string' ? text.includes(norm(p)) : p.test(text)))) throw new Error('absent');
      },
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

// --- Libellés propres au nouvel écran (les clés existantes viennent du catalogue). ---
const L = {
  bilan: 'Bilan',
  plan: 'Plan',
  add: '+ Ajouter',
  recipes: 'Recettes',
  toFill: 'À renseigner',
  whyBanner: 'Pourquoi rien ne se calcule',
};

// --- Données synthétiques. ---
let db: TestDb;
const seeds = {
  food: async () => {
    const foods = await db.data.repos.foods();
    const record = await foods.create({ source: 'custom', barcode: null, name: 'Skyr maison', brand: null, per100g: { kcal: 60, proteinG: 11, fatG: 0.2, carbG: 4, fiberG: null }, fetchedAt: null });
    await foods.addPortion(record.id, { label: 'pot', grams: 150 });
    return record.id;
  },
  foodEntry: async (date: LocalDate, time: string, foodId: string | null = null) =>
    (await db.data.repos.mealEntries()).create({ date, time: time as LocalTime, foodId: foodId ?? (await seeds.food()), foodName: 'Skyr maison', source: 'custom', grams: 150, kcal: 90, proteinG: 16.5, fatG: 0.3, carbG: 6, method: 'search', confidence: null } as MealEntryDraft),
  quick: async (date: LocalDate, time: string, kcal: number, name = 'Repas', macros: number | null = 20) =>
    (await db.data.repos.mealEntries()).create(quickAddDraft({ date, time: time as LocalTime, name, kcal, proteinG: macros, fatG: macros, carbG: macros })),
  target: (restPlan = false) =>
    saveManualTarget(db.data, {
      weekStart: d(-14),
      target: { kcal: 2400, proteinG: 170, fatG: 75, carbG: 261 },
      lowFloorConfirmed: false,
      ...(restPlan ? { restPlan: { rest: { kcal: 2200, proteinG: 170, fatG: 70, carbG: 220 }, trainingDays: [1, 2, 4, 5, 6] } } : {}),
    } as never),
  history: async () => {
    const drafts: MealEntryDraft[] = [];
    for (let i = -28; i <= -1; i += 1) for (const time of ['07:00', '13:00', '19:00']) drafts.push(quickAddDraft({ date: d(i), time: time as LocalTime, name: 'Repas', kcal: 800, proteinG: 50, fatG: 25, carbG: 100 }));
    await db.data.transaction(async (repos) => {
      await (await repos.mealEntries()).createMany(drafts);
    });
    const weights = await db.data.repos.bodyWeights();
    for (let i = -28; i <= -1; i += 2) await weights.saveManual({ date: d(i), kg: 80, timezone: 'Europe/Paris' }, TODAY);
    await (await db.data.repos.profile()).save({ sex: 'male', birthYear: 1990, heightCm: 180, goal: 'maintain' } as never, 2026);
    await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'collaborative', goal: { kind: 'maintain' }, checkInWeekday: 1 });
    await seeds.target(true);
  },
  recipe: async () => {
    const draft: RecipeDraft = {
      name: 'Bol de riz',
      servings: 2,
      cookedWeightG: null,
      ingredients: [{ name: 'Riz test', source: 'custom', foodRef: null, grams: 200, per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbG: 28, fiberG: 0.4 } }],
    };
    await (await db.data.repos.recipes()).create(draft);
  },
  supplement: async () => (await db.data.repos.supplements()).create({ name: 'Créatine', dose: 5, unit: 'g', times: ['08:00' as LocalTime], days: 127, active: true }),
  declare: async (state: 'complete' | 'incomplete'): Promise<void> => void (await (await db.data.repos.dayCompleteness()).declare(TODAY, state)),
  foodHistory: async () => {
    const id = await seeds.food();
    for (const n of [-1, -2, -3]) await seeds.foodEntry(d(n), '12:00', id);
  },
};

// --- États : données, route de départ, gestes d'ouverture (une fois par état et par disposition). ---
type User = ReturnType<typeof createUser>;
interface State {
  readonly seed?: () => Promise<void>;
  readonly route?: Route;
  /** Chemin d'ouverture de l'état (menu « + Ajouter », ligne ›). */
  readonly act?: (user: User) => Promise<void>;
  readonly layouts?: readonly Layout[];
}
const tab = (name: string) => async (user: User) => user.click(await screen.findByRole('radio', { name }));
const addVia = (item: string) => async (user: User) => {
  await user.click(await screen.findByRole('button', { name: L.add }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
};
const search = async (user: User, text: string): Promise<void> => {
  await addVia(tNutrition('addSearch'))(user);
  const box = await screen.findByRole('searchbox', { name: tNutrition('searchLabel') });
  const { fireEvent } = await import('@testing-library/react');
  fireEvent.change(box, { target: { value: text } });
};
const row = (title: string) => async (user: User) => openPath(user, screen, [`› ${title}`]);

const STATES = {
  empty: {},
  past: { act: async (user) => user.click(await screen.findByRole('button', { name: tNutrition('previousDay') })) },
  noTargetEntries: { seed: async () => void (await seeds.quick(TODAY, '08:00', 600)) },
  full: {
    seed: async () => {
      await seeds.target(true);
      const id = await seeds.food();
      await seeds.foodEntry(TODAY, '08:00', id);
      await seeds.quick(TODAY, '12:30', 500, 'Déjeuner', null);
    },
  },
  over: { seed: async () => { await seeds.target(); await seeds.quick(TODAY, '08:00', 3000); } },
  deduced: { seed: async () => { await seeds.quick(TODAY, '07:00', 500); await seeds.quick(TODAY, '12:00', 700); await seeds.quick(TODAY, '19:00', 800); } },
  declComplete: { seed: async () => { await seeds.quick(TODAY, '08:00', 500); await seeds.declare('complete'); } },
  declIncomplete: { seed: async () => { await seeds.quick(TODAY, '08:00', 500); await seeds.declare('incomplete'); } },
  declEmpty: { seed: async () => seeds.declare('complete') },
  routeSearch: { route: { tab: 'nutrition', screen: 'journal', search: true } as Route },
  routeMeals: { route: { tab: 'nutrition', screen: 'journal', meals: true } as Route },
  routeSupplements: { route: { tab: 'nutrition', screen: 'supplements' } as Route, seed: async () => void (await seeds.supplement()) },
  delete: { seed: async () => void (await seeds.foodEntry(TODAY, '08:00')), act: async (user) => user.click(await screen.findByRole('button', { name: tNutrition('deleteEntry', { name: 'Skyr maison' }) })) },
  editFood: { seed: async () => void (await seeds.foodEntry(TODAY, '08:00')), act: async (user) => user.click(await screen.findByRole('button', { name: tNutrition('editEntry', { name: 'Skyr maison' }) })) },
  editQuick: { seed: async () => void (await seeds.quick(TODAY, '08:00', 500, 'Déjeuner')), act: async (user) => user.click(await screen.findByRole('button', { name: tNutrition('editEntry', { name: 'Déjeuner' }) })) },
  addMenu: { act: async (user) => user.click(await screen.findByRole('button', { name: L.add })) },
  quickForm: { act: addVia(tNutrition('addQuick')) },
  meals: { seed: async () => { await seeds.quick(d(-1), '12:00', 600, 'Riz poulet'); }, act: addVia(tNutrition('quickMealsOpen')) },
  mealsPreview: {
    seed: async () => { await seeds.quick(d(-1), '12:00', 600, 'Riz poulet'); },
    act: async (user) => {
      await addVia(tNutrition('quickMealsOpen'))(user);
      await user.click((await screen.findAllByRole('button', { name: /Reprendre/ }))[0] as HTMLElement);
    },
  },
  searchOpen: { act: async (user) => search(user, '') },
  searchHistory: { seed: seeds.foodHistory, act: addVia(tNutrition('addSearch')) },
  searchResults: { seed: async () => void (await seeds.food()), act: async (user) => search(user, 'skyr') },
  searchNone: { act: async (user) => search(user, 'zzzzqq') },
  searchCiqual: { act: async (user) => search(user, 'banane') },
  quantity: {
    seed: async () => void (await seeds.food()),
    act: async (user) => {
      await search(user, 'skyr');
      await user.click(await screen.findByRole('button', { name: /Skyr maison/ }));
    },
  },
  plate: {
    seed: async () => void (await seeds.food()),
    act: async (user) => {
      await search(user, 'skyr');
      await user.click(await screen.findByRole('button', { name: /Skyr maison/ }));
      await user.click(await screen.findByRole('button', { name: tNutrition('plateAdd') }));
    },
  },
  customFood: { act: async (user) => { await search(user, 'zzzzqq'); await user.click(await screen.findByRole('button', { name: tNutrition('createFood') })); } },
  recipesInAdd: { seed: async () => { await seeds.recipe(); }, act: addVia(L.recipes) },
  recipeQuantity: {
    seed: async () => { await seeds.recipe(); },
    act: async (user) => {
      await addVia(L.recipes)(user);
      await user.click(await screen.findByRole('button', { name: /Bol de riz/ }));
    },
  },
  bilanEmpty: { act: tab(L.bilan) },
  bilanFull: { seed: seeds.history, act: tab(L.bilan) },
  bilanLearning: { seed: async () => { await (await db.data.repos.bodyWeights()).saveManual({ date: d(-3), kg: 104, timezone: 'Europe/Paris' }, TODAY); }, act: tab(L.bilan) },
  bilanOutlier: { seed: async () => { await seeds.history(); await (await db.data.repos.bodyWeights()).saveManual({ date: d(-1), kg: 96, timezone: 'Europe/Paris' }, TODAY); }, act: tab(L.bilan) },
  bilanFormula: {
    seed: async () => {
      await (await db.data.repos.bodyWeights()).saveManual({ date: d(-1), kg: 80, timezone: 'Europe/Paris' }, TODAY);
      await (await db.data.repos.profile()).save({ sex: 'male', birthYear: 1990, heightCm: 180, goal: 'maintain' } as never, 2026);
      await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'collaborative', goal: { kind: 'maintain' }, checkInWeekday: 1 });
    },
    act: tab(L.bilan),
  },
  bilanManual: { seed: async () => { await seeds.history(); await saveNutritionPrefs(db.data, { activity: 'moderate', style: 'manual', goal: { kind: 'maintain' }, checkInWeekday: 1 }); }, act: tab(L.bilan) },
  planTargetForm: { seed: seeds.history, act: async (user) => { await tab(L.plan)(user); await user.click(await screen.findByRole('button', { name: tNutrition('editTarget') })); } },
  bilanFirst: { seed: async () => { await (await db.data.repos.bodyWeights()).saveManual({ date: TODAY, kg: 104, timezone: 'Europe/Paris' }, TODAY); }, act: tab(L.bilan) },
  planEmpty: { act: tab(L.plan) },
  planFull: { seed: seeds.history, act: tab(L.plan) },
  planRecipes: { seed: async () => { await seeds.recipe(); }, act: async (user) => { await tab(L.plan)(user); await row(tNutrition('sectionRecipes'))(user); } },
  planRecipeEditor: {
    act: async (user) => {
      await tab(L.plan)(user);
      await row(tNutrition('sectionRecipes'))(user);
      await user.click(await screen.findByRole('button', { name: /Nouvelle recette/ }));
    },
  },
  planSupplements: { seed: async () => void (await seeds.supplement()), act: async (user) => { await tab(L.plan)(user); await row(tNutrition('sectionSupplements'))(user); } },
  planSupplementForm: {
    act: async (user) => {
      await tab(L.plan)(user);
      await row(tNutrition('sectionSupplements'))(user);
      await user.click(await screen.findByRole('button', { name: tSupplements('add') }));
    },
  },
} satisfies Record<string, State>;
type StateId = keyof typeof STATES;

// --- Règles : id de l'inventaire -> état, chemin, texte attendu. ---
interface Plan {
  readonly s?: StateId;
  readonly path?: readonly string[];
  readonly has?: readonly (RegExp | string)[];
  /** Motifs reliés en « ET » : chacun doit être à l'écran (une sonde par clé, jamais le titre seul). */
  readonly all?: readonly (RegExp | string)[];
  readonly layouts?: readonly Layout[];
  readonly check?: () => boolean;
  /** Vérifié par un test existant (états d'échec, clavier PC, scanner) : le fichier est nommé. */
  readonly own?: string;
}
const info = (subject: string): string => `ⓘ ${subject}`;
const rowPath = (title: string): string => `› ${title}`;
const DECL = info(tNutrition('dayDeclLabel'));
const TARGET_INFO = info(tNutrition('currentTarget'));
const OWN_NS = 'NutritionScreen.test.tsx';
const RULES: readonly (readonly [RegExp, Plan])[] = [
  [/^checkin.(proposition.initiale|pourquoi.bornes)$/, { own: 'NutritionScreen.test.tsx, CheckInErgo03.test.tsx (première proposition, bornes appliquées)' }],
  [/^supplements.formulaire.retirer-heure$/, { own: 'supplements/SupplementsView.test.tsx (plusieurs heures)' }],
  [/^journal.correction.heure$/, { s: 'editFood' }],
  [/^journal.correction.titre$/, { s: 'editFood' }],
  [/^dashboard\.tendance\.poids-apprentissage$/, { s: 'bilanLearning', all: [/104[^0-9]*kg · dernière pesée le/] }],
  [/^dashboard\.tendance\.apprentissage$/, { s: 'bilanLearning', all: [/Tendance en apprentissage · \d+ pesées? sur 14 nécessaires/] }],
  [/^supplements\.(prises-jour\.aucune|liste\.en-pause|constance\.serie)$/, { own: 'supplements/SupplementsView.test.tsx, SupplementsTodayCard.test.tsx' }],
  [/^checkin\.suspendu\.semaines$/, { own: 'NutritionScreen.test.tsx (suspendu), checkIn/CheckInErgo02.test.tsx' }],
  [/^dashboard\.depense\.pesee-requise$/, { own: 'dashboard/DashboardView.weighIn.test.tsx' }],
  [/^supplements\.liste\.vide-aide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionSupplements')), info(tSupplements('cardTitle'))] }],
  [/^supplements\.liste\.vide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionSupplements'))] }],
  [/^recipes\.liste\.vide-aide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionRecipes')), info(tNutrition('sectionRecipes'))] }],
  [/^recipes\.liste\.vide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionRecipes'))] }],
  [/^recipes\.quantite\.mode$/, { s: 'recipeQuantity' }],
  [/^recipes\.liste\.ajouter$/, { s: 'recipeQuantity', has: [/Ajouter au journal/] }],
  [/^journal\.resultats\.recettes$/, { s: 'recipesInAdd' }],
  [/^journal\.apercu\.ligne-grammes$/, { own: 'quickAdd/QuickMeals.test.tsx' }],
  [/^journal\.apercu\.titre$/, { s: 'mealsPreview' }],
  [/^journal\.repas-rapides\.(recents-vide|recent-resume)$/, { own: 'quickAdd/QuickMeals.test.tsx' }],
  [/^strategy\.historique\.(nature|version)$/, { own: 'strategy/Strategy0292.test.tsx (historique d’une décision du moteur)' }],
  [/^strategy\.style\.aide-style$/, { s: 'planFull', path: [info(tNutrition('styleTitle'))], has: [...keyRegexes('fr.nutrition#styleCollaborativeHint')] }],
  [/^checkin\.(heros\.rythme-manquant|decision\.precedente)$/, { own: 'CheckInErgo03.test.tsx, checkIn/weekSummary.test.ts (semaine sans tendance, décision déjà prise)' }],
  [/^dashboard\.depense\.confiance$/, { s: 'bilanFull', all: [/Confiance : (aucune|faible|moyenne|élevée)/] }],
  [/^dashboard\.balance\.couverture$/, { s: 'bilanFull', all: [/\d+ jours? complets?/, /\d+ pesées?/] }],
  [/^dashboard\.aujourdhui\.vide$/, { s: 'empty' }],
  [/^journal\.entrees\.corriger$/, { s: 'full' }],
  [/^(journal\.ajout-rapide\.heure|journal\.quantite\.heure|recipes\.quantite\.heure)$/, { s: 'quickForm' }],
  // Coque, onglets, états
  [/^shell\.entete\.titre$/, { s: 'empty' }],
  [/^shell\.onglets\.(barre|journal)$/, { s: 'empty' }],
  [/^shell\.onglets\.(dashboard|strategy)$/, { s: 'empty', has: [L.bilan, L.plan] }],
  [/^shell\.onglets\.checkin$/, { s: 'bilanFull' }],
  [/^shell\.onglets\.(recipes)$/, { s: 'planFull' }],
  [/^shell\.onglets\.(supplements)$/, { s: 'planFull' }],
  [/^shell\.etats\./, { own: 'useNutritionStale.test.tsx, NutritionStates.test.tsx' }],
  [/^shell\.navigation\.route-recherche$/, { s: 'routeSearch', check: () => screen.queryByRole('searchbox') !== null }],
  [/^shell\.navigation\.route-repas$/, { s: 'routeMeals', check: () => screen.queryByText(tNutrition('quickMealsOpen')) !== null }],
  [/^shell\.navigation\.palette$/, { own: 'src/features/palette (commandes inchangées, routes vers Journal, Bilan et Plan)' }],
  [/^shell\.navigation\.notification-complements$/, { s: 'routeSupplements', has: [tNutrition('sectionSupplements'), 'Créatine'] }],
  [/^shell\.mise-en-page\.iphone-marge-basse$/, { s: 'empty', layouts: ['mobile'], check: () => document.querySelector('.ct-nutrition-shell[data-layout="mobile"]') !== null }],
  [/^shell\.mise-en-page\.pc-largeur$/, { s: 'empty', layouts: ['pc'], check: () => document.querySelector('.ct-nutrition-shell[data-layout="pc"]') !== null }],
  [/^shell\.provenance\.badge$/, { s: 'full' }],
  // Journal : navigation et restes du jour
  [/^journal\.navjour\.aujourdhui$/, { s: 'past' }],
  [/^journal\.navjour\./, { s: 'empty', has: [/Jour précédent|Jour suivant|lundi/] }],
  [/^journal\.cible\.sans-cible-aide$/, { s: 'empty', path: [TARGET_INFO] }],
  [/^journal\.cible\.(bloc|sans-cible|definir-cible)$/, { s: 'empty' }],
  [/^journal\.cible\.kcal-saisies$/, { s: 'noTargetEntries' }],
  [/^journal\.cible\.kcal-depassees$/, { s: 'over' }],
  [/^journal\.cible\.type-jour$/, { s: 'full' }],
  [/^journal\.cible\./, { s: 'full' }],
  [/^journal\.jour\.chargement$/, { own: OWN_NS }],
  // Journal : couverture et déclaration (un ⓘ sur le choix Non déclarée / Complète / Incomplète)
  [/^journal\.couverture\.vide$/, { s: 'empty' }],
  [/^journal\.couverture\.vide-aide$/, { s: 'empty', path: [DECL] }],
  [/^journal\.couverture\.declaree-sans-entree$/, { s: 'declEmpty', path: [DECL] }],
  [/^journal\.couverture\.complete-declaree$/, { s: 'declComplete' }],
  [/^journal\.couverture\.complete-declaree-detail$/, { s: 'declComplete', path: [DECL] }],
  [/^journal\.couverture\.incomplete-declaree$/, { s: 'declIncomplete' }],
  [/^journal\.couverture\.incomplete-declaree-detail$/, { s: 'declIncomplete', path: [DECL] }],
  [/^journal\.couverture\.complete-deduite$/, { s: 'deduced' }],
  [/^journal\.couverture\.complete-deduite-detail$/, { s: 'deduced', path: [DECL] }],
  [/^journal\.couverture\.partielle$/, { s: 'full' }],
  [/^journal\.couverture\.partielle-detail$/, { s: 'full', path: [DECL] }],
  [/^journal\.couverture\.valeurs-inconnues$/, { s: 'full', path: [TARGET_INFO] }],
  [/^journal\.declaration\.aide$/, { s: 'empty', path: [DECL] }],
  [/^journal\.declaration\.erreur$/, { own: 'journal/DayCompleteness.test.tsx' }],
  [/^journal\.declaration\./, { s: 'full' }],
  [/^journal\.erreurs\./, { own: 'journal/Saisie.test.tsx, ErgoNutrition.test.tsx' }],
  // Journal : « + Ajouter »
  [/^journal\.ajout\./, { s: 'addMenu' }],
  [/^journal\.repas\.chargement-repas-rapides$/, { own: 'quickAdd/QuickMeals.test.tsx' }],
  // Journal : entrées
  [/^journal\.entrees\.(menu-contextuel|double-clic)$/, { own: 'journal/ContextMenu.test.tsx', layouts: ['pc'] }],
  [/^journal\.entrees\./, { s: 'full' }],
  [/^journal\.suppression\./, { s: 'delete' }],
  [/^journal\.correction\.(echap|erreurs)$/, { own: 'journal/Saisie.test.tsx' }],
  [/^journal\.correction\.(nom|kcal|proteines|glucides|lipides|aide-rapide)$/, { s: 'editQuick', path: [info(tNutrition('editTitle'))] }],
  [/^journal\.correction\.aide-aliment$/, { s: 'editFood', path: [info(tNutrition('editTitle'))] }],
  [/^journal\.correction\./, { s: 'editFood' }],
  // Journal : Ajout rapide
  [/^journal\.ajout-rapide\.(echap|erreurs)$/, { own: 'journal/Saisie.test.tsx' }],
  [/^journal\.ajout-rapide\.intro$/, { s: 'quickForm', path: [info(tNutrition('quickTitle'))] }],
  [/^journal\.ajout-rapide\./, { s: 'quickForm' }],
  // Journal : Repas rapides
  [/^journal\.repas-rapides\.(echec|reessayer|fermer-echec|chargement|rien-hier-repas|rien-hier-jour|deja-copie|favoris-titre|favoris-vide|favori-nom|favori-resume|favori-rejouer)$/, { own: 'quickAdd/QuickMeals.test.tsx' }],
  [/^journal\.repas-rapides\./, { s: 'meals' }],
  [/^journal\.apercu\.aide$/, { s: 'mealsPreview', path: [info(tNutrition('quickMealsOpen'))] }],
  [/^journal\.apercu\.(ignores|invalide|echec-ecriture|ligne-estimation|ligne-fixe|favori-enregistre|favori-erreur)$/, { own: 'quickAdd/QuickMeals.test.tsx' }],
  [/^journal\.apercu\./, { s: 'mealsPreview' }],
  // Journal : recherche
  [/^journal\.recherche\.(fleches|echap)$/, { own: OWN_NS, layouts: ['pc'] }],
  [/^journal\.recherche\.aide-clavier$/, { s: 'searchOpen', layouts: ['pc'], path: [info(tNutrition('searchLabel'))] }],
  [/^journal\.recherche\.avis$/, { own: 'search/Search0292.test.tsx' }],
  [/^journal\.recherche\.filtre-recettes$/, { s: 'searchOpen' }],
  [/^journal\.recherche\./, { s: 'searchOpen' }],
  [/^journal\.code-barres\.aide$/, { s: 'searchOpen', path: [info(tNutrition('barcodeLabel'))] }],
  [/^journal\.code-barres\.(chercher|en-cours|message|creer-fiche|scanner)$/, { own: 'search/OffSearch.test.tsx, scan/scanBarcode.test.ts' }],
  [/^journal\.code-barres\./, { s: 'searchOpen' }],
  [/^journal\.scan\./, { own: 'scan/scanBarcode.test.ts (iPhone seulement, faux scanner)', layouts: ['mobile'] }],
  [/^journal\.favoris\./, { own: 'search/Favorites.test.tsx' }],
  [/^journal\.recettes-filtre\./, { s: 'recipesInAdd', has: ['Bol de riz'] }],
  [/^journal\.habituels\.aide$/, { s: 'searchHistory', path: [info(tNutrition('goTosTitle'))] }],
  [/^journal\.habituels\.erreur$/, { own: 'search/Search0292.test.tsx' }],
  [/^journal\.habituels\./, { s: 'searchHistory' }],
  [/^journal\.recents\.(erreur)$/, { own: 'search/Search0292.test.tsx' }],
  [/^journal\.recents\.vide$/, { s: 'searchOpen' }],
  [/^journal\.recents\./, { s: 'searchHistory' }],
  [/^journal\.resultats\.(erreur|reessayer|ciqual-indisponible|off-perime|recettes-erreur|attribution-off|en-ligne-busy)$/, { own: 'search/OffSearch.test.tsx, search/Search0292.test.tsx' }],
  [/^journal\.resultats\.(recettes|recette-nom|recette-badge|recette-kcal|recette-portions)$/, { s: 'recipesInAdd' }],
  [/^journal\.resultats\.aucun-aide$/, { s: 'searchNone', path: [info(tNutrition('noResult'))] }],
  [/^journal\.resultats\.(aucun|creer-fiche|en-ligne)$/, { s: 'searchNone' }],
  [/^journal\.resultats\.en-ligne-aide$/, { s: 'searchNone', path: [info(tNutrition('searchOnline'))] }],
  [/^journal\.resultats\.attribution-ciqual$/, { s: 'searchCiqual' }],
  [/^journal\.resultats\./, { s: 'searchResults' }],
  [/^journal\.en-ligne\./, { own: 'search/OffSearch.test.tsx' }],
  // Journal : quantité, assiette, fiche perso
  [/^journal\.quantite\.(favori-erreur|attribution-off|off-manquants|off-kj|off-perime|portions-erreur|heure-invalide|quantite-invalide|echec|echap)$/, { own: 'search/OffSearch.test.tsx, search/Favorites.test.tsx' }],
  [/^journal\.quantite\.aide$/, { s: 'quantity', path: [info(tNutrition('quantityLabel'))] }],
  [/^journal\.quantite\./, { s: 'quantity' }],
  [/^journal\.assiette\.(recette-enregistree|recette-invalide|recette-erreur|grammes-invalides|echec)$/, { own: 'search/Plate.test.tsx' }],
  [/^journal\.assiette\./, { s: 'plate' }],
  [/^journal\.fiche-perso\.(code-barres|erreurs|echap)$/, { own: 'search/CustomFood.test.tsx' }],
  [/^journal\.fiche-perso\.intro$/, { s: 'customFood', path: [info(tNutrition('customTitle'))] }],
  [/^journal\.fiche-perso\./, { s: 'customFood' }],
  // Bilan
  [/^dashboard\.aujourdhui\.(titre|kcal-restantes|vide)$/, { s: 'full' }],
  [/^dashboard\.aujourdhui\.sans-cible$/, { s: 'bilanEmpty' }],
  [/^dashboard\.balance\.(titre|couverture)$/, { s: 'bilanFull' }],
  [/^dashboard\.balance\.vide$/, { s: 'bilanEmpty' }],
  [/^dashboard\.balance\.(valeur|vs-cible|graphique|graphique-texte)$/, { s: 'bilanFull' }],
  [/^dashboard\.balance\.(legende|exclus)$/, { s: 'bilanFull', path: [info(tNutrition('balanceTitle'))] }],
  [/^dashboard\.balance\.(estimes|estimes-aucun)$/, { s: 'bilanFull', path: [info(tNutrition('balanceTitle'))], has: [/estimés?|Aucun jour/, /tirets|Barre/] }],
  [/^dashboard\.tendance\.titre$/, { s: 'bilanFull' }],
  [/^dashboard\.tendance\.(vide)$/, { s: 'bilanEmpty' }],
  [/^dashboard\.tendance\.(poids-apprentissage|apprentissage)$/, { s: 'bilanLearning' }],
  [/^dashboard\.tendance\.(poids-tendance|pente|derniere-pesee|ajouter-pesee)$/, { s: 'bilanFull' }],
  [/^dashboard\.tendance\.courbe$/, { s: 'bilanFull', path: [rowPath(tNutrition('trendChartLabel'))] }],
  [/^dashboard\.tendance\.(hors-cadre)$/, { own: 'dashboard/Fix0320b.test.tsx' }],
  [/^dashboard\.tendance\.poids-estime$/, { s: 'bilanFull', path: [info(tNutrition('trendTitle'))], all: [/Aujourd’hui sans pesée : poids estimé à [\d,.]+ kg/] }],
  [/^dashboard\.tendance\.aberrante$/, { s: 'bilanOutlier', path: [info(tNutrition('trendTitle'))], all: [tNutrition('trendOutlier')] }],
  [/^dashboard\.depense\.(titre|valeur|confiance)$/, { s: 'bilanFull' }],
  [/^dashboard\.depense\.inconnue$/, { s: 'bilanEmpty' }],
  [/^dashboard\.depense\.pesee-requise$/, { s: 'bilanLearning', has: [/Pèse-toi/, /Aucune pesée depuis/] }],
  [/^dashboard\.depense\.base$/, { s: 'bilanFormula', path: [info(tNutrition('tdeeTitle'))], all: [tNutrition('tdeeBasisFormula')] }],
  [/^dashboard\.depense\.termes$/, { s: 'bilanFull', path: [info(tNutrition('tdeeTitle'))], all: [/Apports [\d\s]+ kcal \/ j sur \d+ jours complets, variation de poids/] }],
  [/^dashboard\.depense\.formule$/, { s: 'bilanFull', path: [info(tNutrition('tdeeTitle'))], all: [/Formule : [\d\s]+ kcal \/ j/] }],
  [/^dashboard\.depense\.pas-raison$/, { s: 'bilanFull', path: [info(tNutrition('tdeeTitle'))], all: [tNutrition('stepsAdjNoSteps')] }],
  [/^dashboard\.depense\.(pas-ligne|pas-plafond|pas-source)$/, { own: 'dashboard/DashboardView tests (pas importés : état propre aux pas)' }],
  [/^dashboard\.couverture\.titre$/, { s: 'bilanEmpty', all: [tNutrition('coverageTitle') + ' :'] }],
  // « etat » couvre les deux états : insuffisante ici (bandeau), suffisante dans la règle suivante et dans les deux tests de sonde.
  [/^dashboard\.couverture\.etat$/, { s: 'bilanEmpty', all: [tNutrition('coverageInsufficient')] }],
  [/^dashboard\.couverture\.suffisante$/, { s: 'bilanFull', check: () => screen.queryByText(tNutrition('coverageSufficient')) !== null && screen.queryByRole('status', { name: L.whyBanner }) === null }],
  [/^dashboard\.couverture\.(prochain-checkin|ouvrir-checkin)$/, { s: 'bilanFull' }],
  [/^dashboard\.mise-en-page\.pc-grille$/, { s: 'bilanFull', layouts: ['pc'], check: () => document.querySelector('.ct-nutrition__dashboard') !== null }],
  // Plan : style, jour, objectif, cible
  [/^strategy\.erreur\.ecriture$/, { own: 'Strategy0292.test.tsx' }],
  [/^strategy\.style\.titre$/, { s: 'planFull' }],
  [/^strategy\.style\.(ligne|choix)$/, { s: 'planFull', path: [`${tNutrition('styleTitle')} : ${tNutrition('styleCollaborative')}`].map((x) => `› ${x}`) }],
  [/^strategy\.style\.(aide-style|aide)$/, { s: 'planFull', path: [info(tNutrition('styleTitle'))] }],
  [/^strategy\.jour\.(ligne|choix)$/, { s: 'planFull' }],
  [/^strategy\.jour\.aide$/, { s: 'planFull', path: [info(tNutrition('weekdayLabel'))] }],
  [/^strategy\.objectif\.titre$/, { s: 'planFull' }],
  [/^strategy\.objectif\.aide$/, { s: 'planFull', path: [info(tNutrition('goalTitle'))] }],
  [/^strategy\.objectif\.(profil|modifier-profil|activite-ligne|activite-choix)$/, { s: 'planFull' }],
  [/^strategy\.objectif\.activite-aide$/, { s: 'planFull', path: [info(tNutrition('activityTitle'))] }],
  [/^strategy\.objectif\.(profil-incomplete|profil-incomplet|profil-ouvrir)$/, { s: 'planEmpty', all: [L.toFill, tNutrition('profileOpen')] }],
  [/^strategy\.objectif\.rythme-invalide$/, { own: 'Strategy0299.test.tsx' }],
  [/^strategy\.objectif\.rythme-(ligne|champ)$/, { own: 'Strategy0299.test.tsx (objectif perte ou prise)' }],
  [/^strategy\.cible\.(titre|kcal|macros|depuis|modifier)$/, { s: 'planFull' }],
  [/^strategy\.cible\.(aucune)$/, { s: 'planEmpty' }],
  [/^strategy\.cible\.(a-venir|enregistree)$/, { own: 'Strategy0292.test.tsx, StrategyErgo03.test.tsx' }],
  [/^strategy\.formulaire-cible\.(message|plancher)$/, { own: 'Plancher.test.tsx' }],
  [/^strategy\.formulaire-cible\.aide$/, { s: 'planTargetForm', path: [info(tNutrition('editTarget'))] }],
  [/^strategy\.formulaire-cible\./, { s: 'planTargetForm' }],
  [/^strategy\.repos\.(sans-cible)$/, { s: 'planEmpty', path: [rowPath(tNutrition('groupRest'))] }],
  [/^strategy\.repos\.(au-dessus|plancher|refus|enregistree|confirmation-requise|erreur|partiel|ecart|kcal|apercu)$/, { own: 'strategy/RestTargetForm.test.tsx, NutritionScreen.test.tsx (PROG-01)' }],
  [/^strategy\.repos\./, { s: 'planFull', path: [rowPath(tNutrition('groupRest'))] }],
  [/^strategy\.historique\.vide$/, { s: 'planEmpty', path: [rowPath(tNutrition('groupHistory'))] }],
  [/^strategy\.historique\./, { s: 'planFull', path: [rowPath(tNutrition('groupHistory'))] }],
  // Check-in (dans Bilan)
  [/^checkin\.premier\.(titre|date|jusqua-present)$/, { s: 'bilanFirst' }],
  [/^checkin\.premier\.(lead|besoin)$/, { s: 'bilanFirst', path: [info(tNutrition('sectionCheckIn'))] }],
  [/^checkin\.entete\./, { s: 'bilanFull' }],
  [/^checkin\.manuel\.(texte|ouvrir-strategie)$/, { s: 'bilanManual' }],
  [/^checkin\.manuel\.aide$/, { s: 'bilanManual', path: [info(tNutrition('sectionCheckIn'))] }],
  [/^checkin\.suspendu\.titre$/, { s: 'bilanLearning', all: [tNutrition('checkInSuspended')] }],
  [/^checkin\.suspendu\.lead$/, { s: 'bilanLearning', all: [tNutrition('checkInLead')] }],
  [/^checkin\.suspendu\.aucune-cible$/, { s: 'bilanLearning', all: [tNutrition('checkInNoTarget')] }],
  [/^checkin\.suspendu\.raison-(couverture|poids|rythme)$/, { own: 'dashboard/whyCauses.test.ts (texte de chaque raison du check-in, fusionné dans la cause équivalente)' }],
  [/^checkin\.suspendu\.raison-depense$/, { s: 'bilanLearning', all: [tNutrition('reasonNoTdee')] }],
  [/^checkin\.suspendu\.semaines$/, { s: 'bilanLearning', path: [rowPath(tNutrition('checkInDetails' as never))] }],
  [/^checkin\.suspendu\.reprise$/, { s: 'bilanLearning', path: [info(L.whyBanner)] }],
  [/^checkin\.alerte\./, { own: 'CheckInErgo03.test.tsx (alerte plancher)' }],
  [/^checkin\.stats\./, { s: 'bilanFull', path: [rowPath(tNutrition('checkInDetails' as never))] }],
  [/^checkin\.(heros|decision\.(precedente|accepter|personnaliser|refuser|garder))/, { s: 'bilanFull' }],
  [/^checkin\.proposition\.(titre|tableau)$/, { s: 'bilanFull' }],
  [/^checkin\.proposition\.(borne|initiale|note-actuel)$/, { s: 'bilanFull', path: [info(tNutrition('proposalTitle'))] }],
  [/^checkin\.pourquoi\./, { s: 'bilanFull', path: [info(tNutrition('why'))] }],
  [/^checkin\.pied\.texte$/, { s: 'bilanFull', path: [info(tNutrition('sectionCheckIn'))] }],
  [/^checkin\.(decision\.(faite|relancer|message|plancher)|personnaliser\.)/, { own: 'CheckInAccept0307.test.tsx, NutritionScreen.test.tsx (Accepter, Personnaliser, Refuser, Relancer)' }],
  // Recettes (Plan › Mes recettes)
  [/^recipes\.liste\.(ajoutee|erreur|chargement|echec|reessayer)$/, { own: 'recipes/Recipes.test.tsx' }],
  [/^recipes\.liste\.vide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionRecipes'))] }],
  [/^recipes\.liste\.vide-aide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionRecipes')), info(tNutrition('sectionRecipes'))] }],
  [/^recipes\.liste\.ajouter$/, { s: 'recipesInAdd' }],
  [/^recipes\.liste\.nouvelle$/, { s: 'planRecipes' }],
  [/^recipes\.liste\./, { s: 'planRecipes' }],
  [/^recipes\.suppression\./, { own: 'recipes/Recipes.test.tsx (suppression avec confirmation)' }],
  [/^recipes\.editeur\.(poids-cuit-aide)$/, { s: 'planRecipeEditor', path: [info(tRecipes('cookedLabel'))] }],
  [/^recipes\.editeur\.(totaux-note)$/, { s: 'planRecipeEditor', path: [info(tRecipes('totalsTitle'))] }],
  [/^recipes\.editeur\.(problemes|echec|ingredient-nom|ingredient-grammes|ingredient-retirer)$/, { own: 'recipes/Recipes.test.tsx' }],
  [/^recipes\.editeur\./, { s: 'planRecipeEditor' }],
  [/^recipes\.ingredient\./, { own: 'recipes/Recipes.test.tsx (sélecteur d’ingrédient)' }],
  [/^recipes\.quantite\.(echap|invalide|echec|note)$/, { own: 'recipes/Recipes.test.tsx' }],
  [/^recipes\.quantite\./, { s: 'recipeQuantity' }],
  // Compléments (Plan › Gérer les compléments)
  [/^supplements\.etat\./, { own: 'supplements/SupplementsView.test.tsx' }],
  [/^supplements\.formulaire\.(erreur)$/, { own: 'supplements/SupplementsView.test.tsx' }],
  [/^supplements\.(formulaire)\./, { s: 'planSupplementForm' }],
  [/^supplements\.liste\.vide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionSupplements'))] }],
  [/^supplements\.liste\.vide-aide$/, { s: 'planEmpty', path: [rowPath(tNutrition('sectionSupplements')), info(tSupplements('cardTitle'))] }],
  [/^supplements\.constance\.legende$/, { s: 'planSupplements', path: [info(tSupplements('statsTitle'))] }],
  [/^supplements\.(rappels)\.(erreur|permission|planification-echec|interrupteur|aide)$/, { own: 'supplements/SupplementsReminders0292.test.tsx (iPhone seulement)' }],
  [/^supplements\.suppression\./, { own: 'supplements/SupplementsView.test.tsx' }],
  [/^supplements\./, { s: 'planSupplements' }],
];

function planOf(id: string): Plan | null {
  const short = id.replace(/^nutrition\./, '');
  for (const [re, plan] of RULES) if (re.test(short)) return plan;
  return null;
}

// --- Montage ---
function viewport(layout: Layout): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
function mount(layout: Layout, route: Route = { tab: 'nutrition' }, os: 'ios' | 'other' = layout === 'mobile' ? 'ios' : 'other') {
  useNavigationStore.getState().navigate(route);
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os } });
  return render(
    <AppContainerProvider container={container}>
      <NutritionScreen />
    </AppContainerProvider>,
  );
}
/** Ferme l'explication ⓘ ouverte (bulle PC ou feuille iPhone) pour passer à la suivante. */
async function closeTip(user: User): Promise<void> {
  const open = Array.from(document.querySelectorAll<HTMLElement>('[role="note"], [role="dialog"]')).filter((n) => within(n).queryByRole('button', { name: 'Fermer' }) !== null).at(-1);
  if (open !== undefined) await user.click(within(open).getByRole('button', { name: 'Fermer' }));
}

beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  cleanup();
  await db.close();
});

const ELEMENTS = inventory.elements.map((e) => ({ e, plan: planOf(e.id) }));
const layoutsOf = (e: InventoryElement, plan: Plan): Layout[] =>
  (['mobile', 'pc'] as const).filter((l) => (plan.layouts ?? ['mobile', 'pc']).includes(l) && (e.plateforme === 'les-deux' || (e.plateforme === 'iphone') === (l === 'mobile')));

describe('NUTRI-0322 : rien ne disparaît (inventaire de Nutrition, 6 onglets devenus 3)', () => {
  it('chaque élément de l’inventaire a une règle', () => {
    expect(ELEMENTS.filter((x) => x.plan === null).map((x) => x.e.id)).toEqual([]);
  });

  it('les onglets sont Journal, Bilan et Plan, sans défilement caché, et tiennent dans 440 px', async () => {
    viewport('mobile');
    const { container } = mount('mobile');
    const group = await screen.findByRole('radiogroup', { name: tNutrition('sectionsLabel') });
    const labels = within(group).getAllByRole('radio').map((r) => r.textContent ?? '');
    expect(labels).toEqual(['Journal', L.bilan, L.plan]);
    expect(group.getAttribute('data-scroll')).toBeNull();
    expect(estimateTabsWidth(labels)).toBeLessThanOrEqual(440);
    expect(container.querySelector('[data-scroll]')).toBeNull();
  });

  it('un seul bouton « + Ajouter » ouvre Rechercher, Ajout rapide, Repas rapides et Recettes ; plus de bouton d’ajout isolé', async () => {
    viewport('mobile');
    mount('mobile');
    const user = createUser();
    await user.click(await screen.findByRole('button', { name: L.add }));
    const items = (await screen.findAllByRole('menuitem')).map((n) => n.textContent);
    expect(items).toEqual([tNutrition('addSearch'), tNutrition('addQuick'), tNutrition('quickMealsOpen'), L.recipes]);
    expect(screen.queryByRole('button', { name: tNutrition('addSearch') })).toBeNull();
  });

  it('« À renseigner » est en couleur (token), jamais en dur', async () => {
    viewport('mobile');
    mount('mobile');
    const user = createUser();
    await tab(L.plan)(user);
    const marks = await screen.findAllByText(L.toFill);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark.className).toMatch(/ct-nutrition__to-fill/);
    const css = readFileSync(resolve(__dirname, 'NutritionScreen.css'), 'utf8');
    expect(css).toMatch(/\.ct-nutrition__to-fill\s*\{[^}]*color:\s*var\(--/);
  });

  it('le bandeau du Bilan dit pourquoi rien ne se calcule, avec un lien vers l’écran qui règle le problème', async () => {
    viewport('mobile');
    mount('mobile');
    const user = createUser();
    await tab(L.bilan)(user);
    const banner = await screen.findByRole('status', { name: L.whyBanner });
    expect(within(banner).getByText(tNutrition('tdeeNone'))).toBeInTheDocument();
    await user.click(within(banner).getByRole('button', { name: tNutrition('goalProfileOpen') }));
    expect(useNavigationStore.getState().route).toMatchObject({ tab: 'more' });
  });

  it('« ✓ Couverture suffisante » : présente quand rien ne manque, absente quand le bandeau s’affiche (sonde réelle)', async () => {
    viewport('mobile');
    // Bandeau affiché (rien n'est renseigné) : la ligne discrète est absente.
    mount('mobile');
    const user = createUser();
    await tab(L.bilan)(user);
    await screen.findByRole('status', { name: L.whyBanner });
    expect(screen.queryByText(tNutrition('coverageSufficient'))).toBeNull();
  });

  it('« ✓ Couverture suffisante » est présente, sans bandeau, quand tout est couvert', async () => {
    viewport('mobile');
    await seeds.history();
    mount('mobile');
    const user = createUser();
    await tab(L.bilan)(user);
    const line = await screen.findByText(tNutrition('coverageSufficient'));
    expect(line.className).toMatch(/ct-nutrition__coverage-ok/);
    expect(screen.queryByRole('status', { name: L.whyBanner })).toBeNull();
    const css = readFileSync(resolve(__dirname, 'NutritionScreen.css'), 'utf8');
    expect(css).toMatch(/\.ct-nutrition__coverage-ok\s*\{[^}]*color:\s*var\(--/);
  });

  it('F : la consigne « import Santé » suit la PLATEFORME, pas la mise en page : un PC en fenêtre étroite ne montre pas cette consigne', async () => {
    viewport('mobile'); // mise en page étroite
    await (await db.data.repos.bodyWeights()).saveManual({ date: d(-25), kg: 104, timezone: 'Europe/Paris' }, TODAY);
    mount('mobile', { tab: 'nutrition' }, 'other'); // plateforme PC
    const user = createUser();
    await tab(L.bilan)(user);
    const banner = await screen.findByRole('status', { name: L.whyBanner });
    expect(within(banner).getByText(/Aucune pesée depuis le/)).toBeInTheDocument();
    expect(banner.textContent).not.toMatch(/import Santé/);
  });

  it('F : sur iPhone, la consigne « import Santé » reste', async () => {
    viewport('mobile');
    await (await db.data.repos.bodyWeights()).saveManual({ date: d(-25), kg: 104, timezone: 'Europe/Paris' }, TODAY);
    mount('mobile');
    const user = createUser();
    await tab(L.bilan)(user);
    const banner = await screen.findByRole('status', { name: L.whyBanner });
    expect(banner.textContent).toMatch(/import Santé/);
  });

  it('C-088 : un jour de repos, le Journal affiche « 300 kcal restantes » (cible de repos 2 200 − 1 900), pas 500', async () => {
    viewport('mobile');
    await seeds.target(true); // entraînement 2 400, repos 2 200 (jours 1, 2, 4, 5, 6)
    await seeds.quick(d(-5), '12:00', 1900); // mercredi 4 novembre : repos
    mount('mobile');
    const user = createUser();
    for (let i = 0; i < 5; i += 1) await user.click(await screen.findByRole('button', { name: tNutrition('previousDay') }));
    const unit = await screen.findByText(tNutrition('remainingKcalUnit'));
    const hero = unit.closest('p') as HTMLElement;
    expect(hero.textContent).toMatch(/300/);
    expect(hero.textContent).not.toMatch(/500/);
  });

  const groups = new Map<string, { layout: Layout; state: StateId; items: typeof ELEMENTS }>();
  for (const item of ELEMENTS) {
    const { e, plan } = item;
    if (plan === null || plan.own !== undefined || plan.s === undefined) continue;
    for (const layout of layoutsOf(e, plan)) {
      const key = `${plan.s}/${layout}`;
      const group = groups.get(key) ?? { layout, state: plan.s, items: [] };
      group.items.push(item);
      groups.set(key, group);
    }
  }
  it.each([...groups.entries()])('état %s : tous ses éléments sont atteignables', async (_name, group) => {
    const state: State = STATES[group.state];
    viewport(group.layout);
    await state.seed?.();
    mount(group.layout, state.route);
    const user = createUser();
    await screen.findByRole('radiogroup', { name: tNutrition('sectionsLabel') });
    await state.act?.(user);
    const missing: string[] = [];
    for (const { e, plan } of group.items) {
      const p = plan as Plan;
      try {
        if ((p.path ?? []).length > 0) await openPath(user, screen, p.path as string[]);
      } catch {
        missing.push(`${e.id} (chemin ${(p.path ?? []).join(' ')})`);
        continue;
      }
      const patterns: (RegExp | string)[] = p.has !== undefined ? [...p.has] : p.all !== undefined ? [] : keysOf(e).flatMap(keyRegexes);
      const ok = p.check !== undefined ? await waitFor(() => { if (!p.check?.()) throw new Error('sonde'); }, { timeout: 3000 }).then(() => true, () => false) : patterns.length === 0 ? true : await seen(patterns);
      const allOk = p.all === undefined ? true : (await Promise.all(p.all.map((x) => seen([x])))).every(Boolean);
      if (!ok || !allOk) missing.push(`${e.id} (${patterns.map(String).join(' | ').slice(0, 90)})`);
      if ((p.path ?? []).some((s) => s.startsWith('ⓘ'))) await closeTip(user);
    }
    expect(missing).toEqual([]);
  }, 60_000);
});
