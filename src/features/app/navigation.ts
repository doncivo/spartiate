import { create } from 'zustand';
import type { PlainMessageKey } from '../../i18n';
import type { ShortcutId } from './shortcuts';

/**
 * Coquille et navigation (PRD § 18.2), ADR 0004.
 *
 * Pas de routeur d'URL (fenêtre unique Tauri, pas de lien profond) : un store Zustand en mémoire décrit la section, l'écran interne
 * et les surcouches. Cinq sections fixes (SPA-001b) ; la présentation dépend de `useLayout()` (rupture 1 024 px ; PC Windows toujours en disposition PC, D-459).
 */
export const TAB_IDS = ['today', 'training', 'nutrition', 'progress', 'more'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface TabDefinition {
  readonly id: TabId;
  readonly labelKey: PlainMessageKey;
  readonly shortcut: ShortcutId;
}

/** Les cinq sections, dans l'ordre d'affichage (non réordonnables, non masquables). */
export const TABS: readonly TabDefinition[] = [
  { id: 'today', labelKey: 'nav.tabs.today', shortcut: 'app.tab.today' },
  { id: 'training', labelKey: 'nav.tabs.training', shortcut: 'app.tab.training' },
  { id: 'nutrition', labelKey: 'nav.tabs.nutrition', shortcut: 'app.tab.nutrition' },
  { id: 'progress', labelKey: 'nav.tabs.progress', shortcut: 'app.tab.progress' },
  { id: 'more', labelKey: 'nav.tabs.more', shortcut: 'app.tab.more' },
];

/** I1-01 : sections de l'Entraînement ; absent = Routines. I1-02 : `session` = séance active (ou ses options de départ). */
export type TrainingScreenId = 'routines' | 'library' | 'equipment' | 'history' | 'cycle' | 'cardio' | 'session';

/** I4-03 : sections de Nutrition ; absent = Journal. I6-05 : `supplements` = Compléments. */
export type NutritionScreenId = 'journal' | 'dashboard' | 'strategy' | 'checkin' | 'recipes' | 'supplements';

/**
 * PROG-0322 (lot 0.32, D-1042) : 4 onglets de Progrès, dans l'ordre d'Ali (Séances, Force, Corps, Récup) ; Bilan devient le bloc « Cette semaine »
 * de Séances, Activité un bloc de Récup. Sous-onglets de Corps inchangés (Mesures, Santé, VISBODY, Photos). D-719 : retenus en mémoire
 * seulement (jamais dans `settings`) ; Q-61 (D-1042) : un redémarrage ou un nouvel appui rouvre Séances.
 */
export const PROGRESS_TAB_IDS = ['sessions', 'strength', 'body', 'recovery'] as const;
export type ProgressTabId = (typeof PROGRESS_TAB_IDS)[number];
export const BODY_TAB_IDS = ['measures', 'health', 'visbody', 'photos'] as const;
export type BodyTabId = (typeof BODY_TAB_IDS)[number];

export interface ProgressView {
  readonly tab: ProgressTabId;
  readonly body: BodyTabId;
}

export const DEFAULT_PROGRESS_VIEW: ProgressView = { tab: 'sessions', body: 'measures' };

/** Écrans internes de chaque section. Ajouter un écran = ajouter un membre ici. */
export type Route =
  | { readonly tab: 'today' }
  | { readonly tab: 'training'; readonly screen?: TrainingScreenId }
  | { readonly tab: 'nutrition'; readonly screen?: NutritionScreenId; /** ERGO-01b P2 : Journal ouvert recherche active (« Ajouter un repas »). */ readonly search?: boolean; /** REPAS-029a : Journal ouvert sur les repas rapides. */ readonly meals?: boolean; /** TODAY-0321 : Journal ouvert sur l'Ajout rapide (menu « + Repas » d'Aujourd'hui). */ readonly quick?: boolean }
  | { readonly tab: 'progress' }
  | { readonly tab: 'more'; readonly screen: 'home' | 'general' | 'desktop' | 'about' | 'equipment' | 'sources' | 'settings' | 'data' | 'appearance' | 'body' | 'health' | 'exportimport' | 'reset' | 'sync' | 'logs' | 'licenses' | 'sidestore' };

export const DEFAULT_ROUTES: { readonly [K in TabId]: Extract<Route, { tab: K }> } = {
  today: { tab: 'today' },
  training: { tab: 'training' },
  nutrition: { tab: 'nutrition' },
  progress: { tab: 'progress' },
  more: { tab: 'more', screen: 'home' },
};

/** Élément affiché dans la fiche détail (A-08) : aucun type avant I1. */
export type DetailTarget = never;

/** Surcouches modales, empilées. */
export type Overlay = { readonly kind: 'shortcutsHelp' } | { readonly kind: 'onboarding' } | { readonly kind: 'commandPalette' };

export interface NavigationState {
  readonly route: Route;
  /** Dernière route visitée par section : revenir sur une section restaure son écran. */
  readonly lastRoutes: { readonly [K in TabId]: Extract<Route, { tab: K }> };
  readonly detail: DetailTarget | null;
  readonly overlays: readonly Overlay[];
  /** PROG-0301a : onglet et sous-onglet de Progrès, retenus tant que l'app est ouverte (hors de `route` : la palette et `navigate` les gardent). */
  readonly progressView: ProgressView;
  /**
   * Ctrl+1…5, barre du bas, barre latérale : va sur la section, à son dernier écran ; ferme la fiche détail. PROG-0301a (D-701, D-719) : un nouvel
   * appui sur Progrès déjà affiché ramène à Récup, et Corps à Mesures.
   */
  goToTab(tab: TabId): void;
  setProgressView(view: Partial<ProgressView>): void;
  /** `confirmed` : départ déjà accepté par `confirmLeave` (écran qui écrit avant de naviguer), jamais redemandé. */
  navigate(route: Route, confirmed?: boolean): void;
  closeDetail(): void;
  openOverlay(overlay: Overlay): void;
  closeOverlay(): void;
  /** Échap : ferme la surcouche du dessus, sinon la fiche détail ; false si rien à fermer. */
  escape(): boolean;
}

type NavigationData = Pick<NavigationState, 'route' | 'lastRoutes' | 'detail' | 'overlays' | 'progressView'>;

export const INITIAL_NAVIGATION: NavigationData = {
  route: DEFAULT_ROUTES.today,
  lastRoutes: DEFAULT_ROUTES,
  detail: null,
  overlays: [],
  progressView: DEFAULT_PROGRESS_VIEW,
};

/**
 * AUDIT-0.34 (UI-6) : garde posée par un écran qui porte un travail non enregistré (`LeaveGuard`, à la demande) : elle reçoit la navigation demandée
 * et ne la lance qu'après l'accord d'Ali. Plusieurs travaux sur un même écran (routine et matériel) : chacun est demandé. Renvoie le retrait.
 */
type LeaveGuardFn = (leave: () => void) => void;
let leaveGuards: readonly LeaveGuardFn[] = [];
export function setLeaveGuard(guard: LeaveGuardFn): () => void {
  leaveGuards = [...leaveGuards, guard];
  return () => {
    leaveGuards = leaveGuards.filter((g) => g !== guard);
  };
}
/** Demande avant de quitter l'écran, s'il porte un travail en cours. Une action qui écrit puis navigue passe par là AVANT d'écrire. */
export const confirmLeave = (leave: () => void): void => leaveGuards.reduce<() => void>((next, guard) => () => guard(next), leave)();
/** `stays` : l'écran en cours reste affiché, rien à demander. */
const guarded = (stays: boolean, leave: () => void): void => (stays ? leave() : confirmLeave(leave));
/** Écrans qui s'affichent dans le même onglet (TrainingScreen `tabOf`, NutritionScreen `current`) : en changer ne démonte rien. */
const SHOWN: Readonly<Record<string, string>> = { cycle: 'routines', equipment: 'routines', checkin: 'dashboard', recipes: 'strategy', supplements: 'strategy' };
const shownOf = (route: Route): string => {
  const screen = ('screen' in route ? route.screen : undefined) ?? (route.tab === 'training' ? 'routines' : route.tab === 'nutrition' ? 'journal' : '');
  return `${route.tab}/${SHOWN[screen] ?? screen}`;
};

/** État d'interface pur, sans dépendance : store de module (réinitialiser avec INITIAL_NAVIGATION en test). */
export const useNavigationStore = create<NavigationState>()((set, get) => ({
  ...INITIAL_NAVIGATION,
  goToTab: (tab) =>
    guarded(tab !== 'progress' && tab === get().route.tab, () =>
      set((s) => ({ route: s.lastRoutes[tab], detail: null, ...(tab === 'progress' && s.route.tab === 'progress' ? { progressView: DEFAULT_PROGRESS_VIEW } : {}) })),
    ),
  setProgressView: (view) => {
    const now = get().progressView;
    const next = { ...now, ...view };
    guarded(get().route.tab !== 'progress' || (next.tab === now.tab && next.body === now.body), () => set((s) => ({ progressView: { ...s.progressView, ...view } })));
  },
  navigate: (route, confirmed = false) =>
    guarded(confirmed || shownOf(route) === shownOf(get().route), () =>
      set((s) => ({ route, lastRoutes: { ...s.lastRoutes, [route.tab]: route }, detail: route.tab === s.route.tab ? s.detail : null })),
    ),
  closeDetail: () => set({ detail: null }),
  openOverlay: (overlay) => set((s) => ({ overlays: [...s.overlays, overlay] })),
  closeOverlay: () => set((s) => ({ overlays: s.overlays.slice(0, -1) })),
  escape: () => {
    const { overlays, detail } = get();
    if (overlays.length > 0) {
      set({ overlays: overlays.slice(0, -1) });
      return true;
    }
    if (detail) {
      set({ detail: null });
      return true;
    }
    return false;
  },
}));
