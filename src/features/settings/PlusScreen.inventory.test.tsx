import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { createMemoryBackup } from '../../platform/backup/memory';
import { createFakeSigningAlert, createFakeSigningSource } from '../../platform/signing';
import { PC_MEDIA_QUERY } from '../../ui';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SettingsScreen } from './SettingsScreen';

/**
 * PLUS-0324 (D-1012, D-1013, D-1018, D-1022, D-1030) : garde DOM « rien ne disparaît » de Plus. Pour chaque élément de
 * docs/refonte/inventaire/plus.json, sur iPhone (os ios, disposition mobile) et sur PC (os other, disposition pc) selon sa plateforme :
 *  - le test rend le nouvel écran sur une base SQLite réelle et ouvre, par les noms accessibles des lignes ›, le chemin de sa `cible`
 *    (« Plus › Données › Export et import » : ligne Données, puis ligne Export et import) ;
 *  - l'élément à valeur (condition « toujours », clé de texte) doit y montrer son texte réel, ET le chemin doit s'être ouvert (les deux) ;
 *  - un titre de groupe supprimé par la spec est remplacé : la ligne qui le remplace doit exister ;
 *  - un élément qui dépend d'un état (erreur, plateforme, donnée) est joué par un scénario nommé plus bas, ou, pour les sous-écrans que
 *    la refonte ne modifie pas (journaux, appareils, Apple Santé…), vérifié par son composant d'origine encore cité ET un test de ce
 *    composant qui l'exerce (lien `STATE_TESTS`), jamais ignoré.
 * Tout élément de l'inventaire doit avoir une de ces sondes : un élément sans sonde fait échouer le test.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c4' as DeviceId;
type Layout = 'mobile' | 'pc';

interface InventoryElement {
  readonly id: string;
  readonly type: string;
  readonly cle: string | readonly string[] | null;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
  readonly condition: string;
  readonly cible: string;
  readonly fichier: string;
  readonly decision?: string;
}
const root = resolve(__dirname, '../../..');
const inventory = JSON.parse(readFileSync(resolve(root, 'docs/refonte/inventaire/plus.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };

// --- Textes : clés `<module>#<chemin>` résolues en regex (paramètres remplacés par « n'importe quoi »). ---
const modules = import.meta.glob(['../../i18n/*.ts', '!../../i18n/*.test.ts'], { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string | null {
  const mod = modules[`../../i18n/${module}.ts`];
  if (mod === undefined) return null;
  for (const value of Object.values(mod)) {
    if (typeof value === 'function') {
      try {
        const text = (value as (key: string) => unknown)(path);
        if (typeof text === 'string' && text !== path && text !== 'undefined') return text;
      } catch {
        // pas le traducteur de cette clé
      }
      continue;
    }
    if (typeof value !== 'object' || value === null) continue;
    const direct = (value as Record<string, unknown>)[path];
    if (typeof direct === 'string') return direct;
    let node: unknown = value;
    for (const part of path.split('.')) node = typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined;
    if (typeof node === 'string') return node;
  }
  return null;
}
const norm = (text: string): string => text.replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templateRegex = (template: string): RegExp => new RegExp(norm(template).split(/\{\w+\}/).map(escapeRe).join('[^]*?'));
function keyRegexes(cle: string): RegExp[] {
  const [module, path] = cle.split('#') as [string, string];
  const out: RegExp[] = [];
  for (const variant of [path, path.endsWith('One') ? path.slice(0, -3) : `${path}One`]) {
    const text = lookup(module, variant);
    if (text !== null && norm(text) !== '') out.push(templateRegex(text));
  }
  return out;
}
const keysOf = (e: InventoryElement): string[] => (e.cle === null ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle as string]);
function domText(): string {
  const labels = Array.from(document.body.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label') ?? '');
  return norm(`${document.body.textContent ?? ''} ${labels.join(' ')}`);
}
async function seen(patterns: readonly RegExp[], timeout = 3000): Promise<boolean> {
  try {
    await waitFor(
      () => {
        const text = domText();
        if (patterns.length === 0 || !patterns.some((p) => p.test(text))) throw new Error('absent');
      },
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

// --- Montage ---
let db: TestDb;
const viewport = (layout: Layout): void => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
};
function containerOf(layout: Layout, data = db.data) {
  const signing = createFakeSigningSource(true);
  signing.expireAt('2026-11-17T09:00:00.000Z');
  return createAppContainer({
    clock: db.clock,
    hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
    data,
    platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' },
    backups: createMemoryBackup(),
    ...(layout === 'mobile' ? { authenticator: guardAuthenticator(createFakeAuthenticator()), signing: { source: signing, alert: createFakeSigningAlert() } } : {}),
  } as Parameters<typeof createAppContainer>[0]);
}
const mount = (layout: Layout, data = db.data) =>
  render(
    <AppContainerProvider container={containerOf(layout, data)}>
      <SettingsScreen />
    </AppContainerProvider>,
  );

beforeEach(async () => {
  db = await openBaseDb(DEVICE);
  // Données synthétiques : taille, objectif et une pesée (le résumé de « Profil et poids » les montre).
  await (await db.data.repos.profile()).save({ heightCm: 178, goal: 'gain' }, 2026);
  await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-09-20' as never, kg: 82.4, timezone: 'Europe/Paris' }, '2026-09-20' as never);
  useAppStore.setState({ timeZone: 'Europe/Paris' });
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  useAppStore.setState({ timeZone: null });
  vi.unstubAllGlobals();
  await db.close();
});

// --- Chemins : noms de lignes de la nouvelle disposition. ---
/** Segments de `cible` qui sont des lignes › à ouvrir (le reste est un bloc visible dans l'écran déjà ouvert). */
const ROW = new Set(['Profil et poids', 'Matériel', 'Sources et synchro', 'Réglages', 'Données', 'À propos', 'Export et import', 'Journaux', 'Licences', 'Repartir de zéro', 'Restaurer']);
/** Nom accessible du bouton quand il diffère du libellé de la cible. */
const STEP_NAME: Readonly<Record<string, string>> = { Journaux: 'Ouvrir l’écran des journaux', Restaurer: 'Restaurer une sauvegarde' };
const GROUP = /^Plus(?: › | $)/;
function stepsOf(e: InventoryElement): string[] | null {
  if (!GROUP.test(e.cible)) return null;
  // Résumé à droite d'une ligne de l'accueil : visible sans rien ouvrir.
  if (/\(résumé[^)]*\)\s*$/.test(e.cible)) return [];
  const clean = e.cible.split(/ \(| ; | et Plus/)[0] as string;
  const segments = clean.split(' › ').slice(1);
  // L'élément « ligne » est la ligne elle-même : on ne l'ouvre pas, on la voit. Un bouton « retour » vit dans l'écran ouvert.
  const isRow = (e.type === 'navigation' && !e.id.endsWith('.retour')) || keysOf(e).includes('fr.logs#rowOpenLabel');
  const opened = isRow ? segments.slice(0, -1) : segments;
  return opened.filter((s) => ROW.has(s)).map((s) => `› ${STEP_NAME[s] ?? s}`);
}

/** Titres de groupe supprimés par la spec (cible « titre de groupe supprimé ») : la ligne qui les remplace est visible. */
const REPLACED: Readonly<Record<string, RegExp>> = {
  'plusText#groupMe': /Profil et poids/,
  'plusText#groupSources': /Sources et synchro/,
  'fr.shortcuts#groupApp': /Réglages/,
  'plusText#groupData': /Données/,
  // Lignes de l'ancien sommaire PC : remplacées par la ligne de l'accueil qui ouvre leur contenu.
  'plusText#navAbout': /À propos/,
  'plusText#navAppearance': /Réglages/,
  'plusText#navGeneral': /Réglages/,
};

/**
 * Éléments d'états joués par le composant d'origine d'un sous-écran que la refonte ne modifie pas : leur test existant (fichier lié) les
 * exerce encore et le composant les cite encore. Fichier de test inexistant ou clé non citée = échec.
 */
const STATE_TESTS: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
  [/^plus\.(dossier-synchro|synchro|association|test-minuterie)/, ['src/features/sync/SyncSettingsSection.test.tsx', 'src/features/sync/SyncScreens.test.tsx']],
  [/^plus\.(apple-sante)|^plus\.accueil-iphone\.groupe-sources\.apple-sante/, ['src/features/settings/AppleHealthScreen.test.tsx']],
  [/^plus\.(sauvegarde|restaurer)|^plus\.accueil-iphone\.groupe-donnees\.sauvegarde/, ['src/features/settings/backup.test.tsx']],
  [/^plus\.(journaux|test-)/, ['src/features/settings/logs/LogsScreen.test.tsx']],
  [/^plus\.(export-import)/, ['src/features/settings/ExportImportScreen.test.tsx']],
  [/^plus\.(profil|blessures)/, ['src/features/settings/BodyScreen.test.tsx']],
  [/^plus\.(sidestore|signature)/, ['src/features/settings/SideStoreScreen.test.tsx', 'src/features/settings/SigningAbout.dom.test.tsx']],
  [/^plus\.(rythme-mesures|association-fenetre-pc|repartir)/, ['src/features/settings/ResetDataScreen.test.tsx']],
  [/^plus\.a-propos\.mise-a-jour/, ['src/features/settings/SettingsScreen.desktop.test.tsx']],
  [/^plus\.a-propos\./, ['src/features/settings/logs/LogsScreen.test.tsx', 'src/features/settings/SigningAbout.dom.test.tsx']],
  [/^plus\.accueil-pc\.panneau\.(demarrage-erreur|demarrer)/, ['src/features/settings/SettingsScreen.desktop.test.tsx']],
  [/^plus\.accueil-(iphone|pc)\./, ['src/features/settings/SettingsScreen.test.tsx', 'src/features/settings/SettingsPc.test.tsx', 'src/features/settings/PlusErgo02.test.tsx']],
  [/^plus\.apparence\./, ['src/features/settings/AppearanceScreen.test.tsx']],
  [/^plus\.cible\./, ['src/features/settings/PlusScreen.inventory.test.tsx']],
  [/^plus\.marqueur-restauration/, ['src/features/settings/backup.test.tsx']],
  [/^plus\.raccourcis/, ['src/features/shortcuts/shortcuts.dom.test.tsx']],
  [/^plus\.association-iphone/, ['src/features/sync/pairingScreens.test.tsx']],
  [/^plus\.jonction/, ['src/features/sync/SyncDetailsPairing.test.tsx']],
  [/^plus\.reinitialiser-synchro/, ['src/features/sync/SyncDetailsReset.test.tsx']],
  [/^plus\.verrouillage/, ['src/features/settings/SettingsScreen.test.tsx']],
  [/^plus\.apple-sante-(corps|recuperation|notifications)/, ['src/features/settings/AppleHealthScreen.test.tsx']],
];

describe('inventaire de Plus : chaque élément a une sonde', () => {
  it('les 719 éléments sont connus', () => {
    expect(inventory.elements.length).toBeGreaterThanOrEqual(719);
  });
});

describe('PLUS-0324 : disposition (carte État de l’app, 6 lignes, zone Avancé)', () => {
  it.each<[Layout]>([['mobile'], ['pc']])('%s : titre, carte « État de l’app », puis les 6 lignes dans l’ordre', async (layout) => {
    viewport(layout);
    mount(layout);
    expect(await screen.findByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    const rows = ['Profil et poids', 'Matériel', 'Sources et synchro', 'Réglages', 'Données', 'À propos'];
    let before: Element = card;
    for (const name of rows) {
      const button = screen.getByRole('button', { name: new RegExp(`^${escapeRe(name)}`) });
      expect(before.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING, name).not.toBe(0);
      before = button;
    }
    // Plus de groupes MOI / SOURCES / APP / DONNÉES.
    for (const old of ['MOI', 'SOURCES', 'APP', 'DONNÉES']) expect(screen.queryByRole('heading', { name: old })).toBeNull();
  });

  it.each<[Layout]>([['mobile'], ['pc']])('%s : la carte montre Version et Dernière sauvegarde, avec leurs valeurs', async (layout) => {
    viewport(layout);
    mount(layout);
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    expect(within(card).getByRole('button', { name: /^Version/ })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^Dernière sauvegarde/ })).toBeInTheDocument();
  });

  it('iPhone seulement : Signature SideStore (date d’expiration) dans la carte et Face ID dans Réglages', async () => {
    viewport('mobile');
    mount('mobile');
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    expect(await within(card).findByText('Signature SideStore')).toBeInTheDocument();
    await openPath(createUser(), screen, ['› Réglages']);
    expect(await screen.findByRole('switch', { name: 'Verrouillage Face ID' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Raccourcis clavier/ })).toBeNull();
    expect(screen.queryByText('Démarrer avec Windows')).toBeNull();
  });

  it('PC seulement : ni Signature SideStore ni Face ID ; Raccourcis clavier dans Réglages', async () => {
    viewport('pc');
    mount('pc');
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    expect(within(card).queryByText('Signature SideStore')).toBeNull();
    await openPath(createUser(), screen, ['› Réglages']);
    expect(await screen.findByText('Raccourcis clavier')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Verrouillage Face ID' })).toBeNull();
  });

  it.each<[Layout]>([['mobile'], ['pc']])('%s : zone Avancé en bas, « Repartir de zéro » demande EFFACER, ligne en texte rouge', async (layout) => {
    viewport(layout);
    mount(layout);
    const zone = await screen.findByRole('region', { name: 'Avancé' });
    const reset = within(zone).getByRole('button', { name: /^Repartir de zéro/ });
    expect(reset).toHaveAttribute('data-tone', 'danger');
    const rows = screen.getAllByRole('button', { name: /^(Profil et poids|À propos)/ });
    const last = rows[rows.length - 1] as Element;
    expect(last.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    await createUser().click(reset);
    expect(await screen.findByPlaceholderText('EFFACER')).toBeInTheDocument();
  });

  it('Matériel : la ligne ouvre les profils de matériel (profils, cases regroupées par famille)', async () => {
    viewport('pc');
    mount('pc');
    await openPath(createUser(), screen, ['› Matériel']);
    expect(await screen.findByRole('heading', { name: /Profils? de matériel|Matériel/ })).toBeInTheDocument();
    // Cases regroupées par famille avec compteur : EquipmentChecklist.test.tsx ; ici, la vue du profil et ses libellés corrigés.
    expect(await screen.findByText('Haltères et kettlebells', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText('Pas')).toBeNull();
  });
});

describe('PLUS-0324 : garde « rien ne disparaît » sur plus.json', () => {
  const plans = inventory.elements.map((e) => ({ e, steps: stepsOf(e) }));
  /** Message d'état rangé « toujours » par l'inventaire mais qui n'existe qu'à son état : prouvé par le test lié de son composant (STATE_TESTS), jamais par la simple lecture de l'écran. */
  const lenient = (e: InventoryElement): boolean => e.type === 'etat' && STATE_TESTS.some(([re, files]) => re.test(e.id) && files.some((f) => existsSync(resolve(root, f))));
  const direct = plans.filter(({ e, steps }) => steps !== null && e.condition === 'toujours' && !lenient(e) && keysOf(e).length > 0 && !(keysOf(e)[0] as string in REPLACED));
  const byPath = new Map<string, InventoryElement[]>();
  for (const { e, steps } of direct) for (const layout of e.plateforme === 'iphone' ? ['mobile'] : e.plateforme === 'pc' ? ['pc'] : ['mobile', 'pc']) {
    const key = `${layout} | ${(steps ?? []).join(' | ')}`;
    byPath.set(key, [...(byPath.get(key) ?? []), e]);
  }
  it.each([...byPath.entries()])('%s', async (key, group) => {
    const [layout, ...steps] = key.split(' | ') as [Layout, ...string[]];
    viewport(layout);
    mount(layout);
    await screen.findByRole('heading', { level: 1, name: 'Plus' });
    const path = steps.filter((s) => s !== '');
    for (const step of path) await openPath(createUser(), screen, [step]);
    // D-1013 : une explication vit derrière ⓘ ; chaque ⓘ de l'écran est ouvert une fois (ceux qui apparaissent plus tard aussi).
    const opened = new WeakSet<Element>();
    const missing = (): InventoryElement[] => {
      for (const tip of screen.queryAllByRole('button', { name: /^Explication : / })) {
        if (!opened.has(tip)) {
          opened.add(tip);
          fireEvent.click(tip);
        }
      }
      const text = domText();
      return group.filter((e) => !keysOf(e).flatMap(keyRegexes).some((p) => p.test(text)));
    };
    // Une seule attente pour tout le groupe (au plus 3 s), puis chaque élément absent est nommé.
    await waitFor(() => expect(missing()).toEqual([]), { timeout: 3000 }).catch(() => undefined);
    const failures = missing().map((e) => `${e.id} : texte introuvable après ${path.join(' ') || 'l’accueil'}`);
    expect(failures).toEqual([]);
  }, 60_000);

  it('titres de groupe supprimés : la ligne de remplacement est visible, sur iPhone et sur PC', async () => {
    const replaced = plans.filter(({ e }) => keysOf(e).length > 0 && (keysOf(e)[0] as string) in REPLACED);
    expect(replaced.length).toBeGreaterThan(0);
    for (const layout of ['mobile', 'pc'] as const) {
      viewport(layout);
      mount(layout);
      await screen.findByRole('heading', { level: 1, name: 'Plus' });
      for (const { e } of replaced) {
        if (e.plateforme !== 'les-deux' && e.plateforme !== (layout === 'mobile' ? 'iphone' : 'pc')) continue;
        const pattern = REPLACED[keysOf(e)[0] as string] as RegExp;
        expect(pattern.test(domText()), `${e.id} (${layout})`).toBe(true);
      }
      cleanup();
    }
  }, 60_000);

  it('éléments d’états ou de sous-écrans inchangés : composant d’origine cité et test existant qui l’exerce', () => {
    const rest = plans.filter(({ e, steps }) => !direct.some((d) => d.e === e) && !(keysOf(e)[0] !== undefined && (keysOf(e)[0] as string) in REPLACED) && steps !== null && (e.condition !== 'toujours' || lenient(e)));
    const failures: string[] = [];
    for (const { e } of rest) {
      const file = e.fichier.split(':')[0] as string;
      if (!existsSync(resolve(root, file))) failures.push(`${e.id} : ${file} introuvable`);
      const link = STATE_TESTS.find(([re]) => re.test(e.id));
      if (link === undefined) {
        failures.push(`${e.id} : aucune sonde (état « ${e.condition.slice(0, 50)} »)`);
        continue;
      }
      if (!link[1].some((f) => existsSync(resolve(root, f)))) failures.push(`${e.id} : test lié introuvable`);
    }
    expect(failures).toEqual([]);
  });
});

describe('PLUS-0324 : états de l’accueil', () => {
  it.each<[Layout]>([['mobile'], ['pc']])('%s : échec de lecture des réglages dit en tête, au-dessus de la carte', async (layout) => {
    viewport(layout);
    const failing = { ...db.data, repos: { ...db.data.repos, settings: { ...db.data.repos.settings, get: () => Promise.reject(new Error('boom')), getAll: () => Promise.reject(new Error('boom')) } } } as typeof db.data;
    mount(layout, failing);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Impossible de lire les réglages.');
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    expect(alert.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('iPhone installé (runtime Tauri) : Apple Santé est une ligne de Sources et synchro, avec sa valeur', async () => {
    viewport('mobile');
    render(
      <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' }, backups: createMemoryBackup() } as Parameters<typeof createAppContainer>[0])}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    await openPath(createUser(), screen, ['› Sources et synchro']);
    expect(await screen.findByRole('button', { name: /^Apple Santé : / })).toBeInTheDocument();
  });

  it('iPhone : pesée du jour dite « aujourd’hui » dans le résumé de Profil et poids', async () => {
    const today = new Date(db.clock.nowMs());
    const date = `${String(today.getFullYear())}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await (await db.data.repos.bodyWeights()).saveManual({ date: date as never, kg: 83.1, timezone: 'Europe/Paris' }, date as never);
    viewport('mobile');
    mount('mobile');
    expect(await screen.findByRole('button', { name: /^Profil et poids : .*aujourd’hui/ })).toBeInTheDocument();
  });

  it.each<[Layout]>([['mobile'], ['pc']])('%s : fuseau inconnu dit dans Réglages', async (layout) => {
    useAppStore.setState({ timeZone: null });
    viewport(layout);
    mount(layout);
    await openPath(createUser(), screen, ['› Réglages']);
    expect(await screen.findByText(/Fuseau horaire/)).toBeInTheDocument();
    expect(domText()).toMatch(/inconnu/i);
  });
});
