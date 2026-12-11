import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { createMemoryBackup } from '../../platform/backup/memory';
import { systemNotificationClock } from '../../platform/notifications';
import { createFakeSigningAlert, createFakeSigningSource } from '../../platform/signing';
import { PC_MEDIA_QUERY } from '../../ui';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { runSigningStep } from '../signing/signingNotice';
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
 *  - un élément qui dépend d'un état, de la plateforme ou d'un sous-écran inchangé n'est PAS prouvé ici : sa preuve est le mutant (méthode 7,
 *    docs/refonte/inventaire/plus-mutants.tsv, rejeu `node scripts/plus-mutants/replay.mjs`) ; la garde ci-dessous ne lit aucun texte de test.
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
  readonly retire_par?: string;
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
const norm = (text: string): string => text.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/\s+/g, ' ').trim();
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

// --- Montage ---
let db: TestDb;
const viewport = (layout: Layout): void => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
};
function containerOf(layout: Layout, data = db.data, expireAt = new Date(systemNotificationClock.nowMs() + 6 * 86_400_000).toISOString()) {
  const signing = createFakeSigningSource(true);
  signing.expireAt(expireAt);
  return createAppContainer({
    clock: db.clock,
    hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
    data,
    platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' },
    backups: createMemoryBackup(),
    ...(layout === 'mobile' ? { authenticator: guardAuthenticator(createFakeAuthenticator()), signing: { source: signing, alert: createFakeSigningAlert() } } : {}),
  } as Parameters<typeof createAppContainer>[0]);
}
const mount = (layout: Layout, data = db.data, expireAt?: string) =>
  render(
    <AppContainerProvider container={containerOf(layout, data, expireAt)}>
      <SettingsScreen />
    </AppContainerProvider>,
  );

// Écrans de Plus chargés à la demande : premier import ici, hors de la mesure des attentes (à froid ils dépassent l'attente par défaut).
/** iPhone avec la date de signature lue (un passage de la synchro de signature, comme au lancement). */
async function mountSigned(expireAt?: string): Promise<void> {
  const container = containerOf('mobile', db.data, expireAt);
  await runSigningStep(container, { trigger: 'open', permission: 'granted', nowMs: systemNotificationClock.nowMs(), zone: 'Europe/Paris' });
  render(
    <AppContainerProvider container={container}>
      <SettingsScreen />
    </AppContainerProvider>,
  );
}

beforeAll(async () => {
  await Promise.all([
    import('./PlusSections'),
    import('./BodyScreen'),
    import('./AppearanceScreen'),
    import('./AppleHealthScreen'),
    import('./ExportImportScreen'),
    import('./logs/LogsScreen'),
    import('./LicensesScreen'),
    import('./ResetDataScreen'),
    import('./SideStoreScreen'),
    import('./PlusEquipment'),
    import('../sync/SyncDetailsScreen'),
    import('../training/content').then((m) => m.loadTrainingContent()),
  ]);
}, 60_000);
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
const ROW = new Set(['Profil et poids', 'Matériel', 'Sources et synchro', 'Réglages', 'Données', 'À propos', 'Export et import', 'Journaux', 'Licences', 'Repartir de zéro', 'Restaurer', 'Outils de test']);
/** Nom accessible du bouton quand il diffère du libellé de la cible. */
const STEP_NAME: Readonly<Record<string, string>> = { Journaux: 'Ouvrir l’écran des journaux', Restaurer: 'Restaurer une sauvegarde' };
const GROUP = /^Plus(?: › | \(| ;|$)/;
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

/** Titres de groupe et lignes retirés par la spec (`retire_par`) : la ligne qui les remplace doit être visible dans l'accueil. */
const REPLACED: Readonly<Record<string, RegExp>> = {
  'plusText#groupMe': /Profil et poids/,
  'plusText#groupSources': /Sources et synchro/,
  'fr.shortcuts#groupApp': /Réglages/,
  'plusText#groupData': /Données/,
  // Lignes de l'ancien sommaire PC : remplacées par la ligne de l'accueil qui ouvre leur contenu.
  'plusText#navProfile': /Profil et poids/,
  'plusText#navAbout': /À propos/,
  'plusText#navAppearance': /Réglages/,
  'plusText#navGeneral': /Réglages/,
  'plusText#navExport': /Données/,
  'plusText#navBackup': /Données/,
  // Lignes d'iPhone devenues réglages de Réglages (leur résumé reste à droite de la ligne Réglages).
  'settingsRefonteText#theme': /Réglages/,
  'settingsRefonteText#timeFormat': /Réglages/,
};

/** Table des mutants (méthode 7) : « id, fichier muté, de, vers, tests rouges, résultat, fichiers de test » ; « de » et « vers » sont en JSON. */
interface MutantRow {
  readonly id: string;
  readonly file: string;
  readonly from: string;
  readonly result: string;
  readonly tests: readonly string[];
}
function readMutantTable(): MutantRow[] {
  const lines = readFileSync(resolve(root, 'docs/refonte/inventaire/plus-mutants.tsv'), 'utf8').split('\n').filter((l) => l !== '').slice(1);
  return lines.map((line) => {
    const [id = '', file = '', from = '""', , , result = '', tests = ''] = line.split('\t');
    return { id, file, from: JSON.parse(from) as string, result, tests: tests === '' ? [] : tests.split(',') };
  });
}

describe('PLUS-0324 : le mutant est le seul juge (garde de la table plus-mutants.tsv, sans lire aucun texte de test)', () => {
  const rows = readMutantTable();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const dropped = inventory.elements as readonly (InventoryElement & { readonly ecarte?: string })[];

  it('chaque id de plus.json a une ligne, une seule, et son résultat est ROUGE (ou ÉCARTÉ avec un motif écrit dans l’inventaire)', () => {
    expect(rows.length, 'une ligne par id').toBe(new Set(rows.map((r) => r.id)).size);
    const problems: string[] = [];
    for (const e of dropped) {
      const row = byId.get(e.id);
      if (row === undefined) problems.push(`${e.id} : aucune ligne dans plus-mutants.tsv`);
      else if (e.ecarte !== undefined && e.ecarte.trim() !== '') {
        if (row.result !== 'ÉCARTÉ') problems.push(`${e.id} : écarté dans l’inventaire, mais « ${row.result} » dans la table`);
      } else if (row.result !== 'ROUGE') problems.push(`${e.id} : résultat « ${row.result} » (ROUGE exigé)`);
      else if (row.tests.length === 0) problems.push(`${e.id} : ROUGE sans fichier de test joué`);
    }
    for (const r of rows) if (!dropped.some((e) => e.id === r.id)) problems.push(`${r.id} : ligne de la table sans élément dans plus.json`);
    expect(problems).toEqual([]);
  });

  it('chaque chaîne « de » existe toujours dans son fichier (sinon la table est périmée) et chaque fichier de test joué existe', () => {
    const cache = new Map<string, string | null>();
    const read = (file: string): string | null => {
      if (!cache.has(file)) cache.set(file, existsSync(resolve(root, file)) ? readFileSync(resolve(root, file), 'utf8') : null);
      return cache.get(file) ?? null;
    };
    const problems: string[] = [];
    for (const r of rows) {
      if (r.result === 'ÉCARTÉ') continue;
      const source = read(r.file);
      if (source === null) problems.push(`${r.id} : fichier ${r.file} introuvable`);
      else if (r.from === '' || !source.includes(r.from)) problems.push(`${r.id} : la chaîne « ${r.from} » n’existe plus dans ${r.file} (table périmée)`);
      for (const t of r.tests) if (read(t) === null) problems.push(`${r.id} : test joué ${t} introuvable`);
    }
    expect(problems).toEqual([]);
  });
});

describe('inventaire de Plus : chaque élément a une sonde', () => {
  it('les 719 éléments sont connus', () => {
    expect(inventory.elements.length).toBeGreaterThanOrEqual(719);
  });
  it('chaque élément retiré par une décision (`retire_par`) a sa ligne de remplacement dans REPLACED', () => {
    const missing = inventory.elements.filter((e) => e.retire_par !== undefined && !keysOf(e).some((k) => k in REPLACED)).map((e) => e.id);
    expect(missing).toEqual([]);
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
    await mountSigned();
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    expect(await within(card).findByText('Signature SideStore')).toBeInTheDocument();
    // La date d'expiration elle-même (valeur de la ligne), pas seulement son titre.
    expect(await within(card).findByText(/^Expire le .+ à \d{2}:\d{2} · /)).toBeInTheDocument();
    await openPath(createUser(), screen, ['› Réglages']);
    expect(await screen.findByRole('switch', { name: 'Verrouillage Face ID' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Raccourcis clavier/ })).toBeNull();
    expect(screen.queryByText('Démarrer avec Windows')).toBeNull();
  });

  it('iPhone : à moins de 24 h de l’expiration, la carte propose la procédure SideStore, qui ouvre l’écran « Actualiser avec SideStore »', async () => {
    viewport('mobile');
    await mountSigned(new Date(systemNotificationClock.nowMs() + 12 * 3_600_000).toISOString());
    const card = await screen.findByRole('region', { name: 'État de l’app' });
    await createUser().click(await within(card).findByRole('button', { name: 'Voir la procédure SideStore' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Actualiser avec SideStore' })).toBeInTheDocument();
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
    // Le style : jsdom ne charge pas les feuilles de style, la règle par jeton est donc lue dans la feuille de Plus.
    expect(readFileSync(resolve(__dirname, 'SettingsScreen.css'), 'utf8')).toMatch(/\.ct-settings__rowButton\[data-tone='danger'\][^{]*\{[^}]*color: var\(--ct-color-danger\)/);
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
    // Libellés corrigés et cases regroupées : valeur réelle des lignes (kg), compteur « n sur m » par famille.
    expect(screen.getByText('Kettlebells', { selector: 'dt' }).nextElementSibling?.textContent).toMatch(/\d.* kg/);
  });
});

describe('PLUS-0324 : garde « rien ne disparaît » sur plus.json', () => {
  const isReplaced = (e: InventoryElement): boolean => keysOf(e).length > 0 && (keysOf(e)[0] as string) in REPLACED;
  const plans = inventory.elements.map((e) => ({ e, steps: stepsOf(e) }));
  /** Visible quel que soit l'état, dans un chemin de Plus : sonde DOM (texte réel, ou sonde écrite pour un élément sans clé). */
  const direct = plans.filter(({ e, steps }) => steps !== null && e.condition === 'toujours' && !isReplaced(e));
  const byPath = new Map<string, InventoryElement[]>();
  for (const { e, steps } of direct) for (const layout of e.plateforme === 'iphone' ? ['mobile'] : e.plateforme === 'pc' ? ['pc'] : ['mobile', 'pc']) {
    const key = `${layout} | ${(steps ?? []).join(' | ')}`;
    byPath.set(key, [...(byPath.get(key) ?? []), e]);
  }

  /** Sondes des éléments sans clé de texte (écran, bloc, état d'accueil) : jouées dans l'écran déjà ouvert à leur chemin. */
  const KEYLESS: Readonly<Record<string, (layout: Layout) => Promise<void> | void>> = {
    'plus.accueil-iphone.ecran.ecran': () => void expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument(),
    'plus.accueil-pc.liste.ecran': () => void expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument(),
    'plus.accueil-pc.liste.clavier-fleches': () => {
      const rows = screen.getAllByRole('button', { name: /^(Profil et poids|Matériel|Sources et synchro|Réglages|Données|À propos)/ });
      (rows[0] as HTMLElement).focus();
      fireEvent.keyDown(rows[0] as HTMLElement, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(rows[1]);
    },
    'plus.accueil-pc.liste.ligne-selectionnee': async () => {
      await createUser().click(screen.getByRole('button', { name: /^Profil et poids/ }));
      expect(screen.getByRole('button', { name: /^Profil et poids/ })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('button', { name: /^Matériel/ })).not.toHaveAttribute('aria-current', 'true');
    },
    'plus.accueil-pc.panneau.panneau-synchro-dossier': () => expect(document.querySelector('[data-panel]')).not.toBeNull(),
    'plus.accueil-pc.panneau.panneau': async () => {
      await createUser().click(screen.getByRole('button', { name: /^Réglages/ }));
      expect(document.querySelector('[data-panel]')).not.toBeNull();
    },
  };
  const PANEL = /^plus\.accueil-pc\.panneau\.panneau-/;
  /** Dernier segment nommé de la cible (sans parenthèse) : le texte que l'écran ouvert doit montrer. */
  const lastSegment = (e: InventoryElement): string => (((e.cible.split(/ \(| ; /)[0] as string).split(' › ').pop() as string).trim());
  async function playKeyless(e: InventoryElement, layout: Layout): Promise<string | null> {
    try {
      const probe = KEYLESS[e.id];
      if (probe !== undefined) await probe(layout);
      else if (PANEL.test(e.id)) {
        expect(document.querySelector('[data-panel]'), 'panneau de droite').not.toBeNull();
        expect(domText().toLowerCase()).toContain(lastSegment(e).toLowerCase());
      } else {
        expect(screen.queryAllByRole('heading').length, 'un titre dans l’écran ouvert').toBeGreaterThan(0);
        expect(domText().toLowerCase()).toContain(lastSegment(e).toLowerCase());
      }
      return null;
    } catch (error) {
      return error instanceof Error ? error.message.split('\n')[0] ?? 'échec' : 'échec';
    }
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
    const keyed = group.filter((e) => keysOf(e).length > 0);
    const missing = (): InventoryElement[] => {
      for (const tip of screen.queryAllByRole('button', { name: /^Explication : / })) {
        if (!opened.has(tip)) {
          opened.add(tip);
          fireEvent.click(tip);
        }
      }
      const text = domText();
      return keyed.filter((e) => !keysOf(e).flatMap(keyRegexes).some((p) => p.test(text)));
    };
    // Une seule attente pour tout le groupe (au plus 3 s), puis chaque élément absent est nommé.
    await waitFor(() => expect(missing()).toEqual([]), { timeout: 3000 }).catch(() => undefined);
    const failures = missing().map((e) => `${e.id} : texte introuvable après ${path.join(' ') || 'l’accueil'}`);
    for (const e of group.filter((x) => keysOf(x).length === 0)) {
      const why = await playKeyless(e, layout);
      if (why !== null) failures.push(`${e.id} : sonde en échec après ${path.join(' ') || 'l’accueil'} : ${why}`);
    }
    expect(failures).toEqual([]);
  }, 60_000);

  it('titres de groupe supprimés : la ligne de remplacement est visible, sur iPhone et sur PC', async () => {
    const replaced = plans.filter(({ e }) => isReplaced(e));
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

describe('PLUS-0324 : états construits de l’accueil (valeur vide, profil de matériel actif)', () => {
  const emptyProfile = (): typeof db.data => {
    const repos = {
      ...db.data.repos,
      profile: () => Promise.resolve({ get: () => Promise.resolve(null) }),
      bodyWeights: () => Promise.resolve({ listRecent: () => Promise.resolve([]) }),
    };
    return { ...db.data, repos } as unknown as typeof db.data;
  };
  it('PC : sans taille, pesée ni objectif, la ligne Profil et poids dit « — non renseigné »', async () => {
    viewport('pc');
    mount('pc', emptyProfile());
    expect(await screen.findByRole('button', { name: 'Profil et poids : — non renseigné' })).toBeInTheDocument();
  });
  it('iPhone : sans taille, pesée ni objectif, la ligne Profil et poids dit « Taille, poids et objectif »', async () => {
    viewport('mobile');
    mount('mobile', emptyProfile());
    expect(await screen.findByRole('button', { name: 'Profil et poids : Taille, poids et objectif' })).toBeInTheDocument();
  });
  it.each<[Layout]>([['mobile'], ['pc']])('%s : la ligne Matériel montre le profil actif, « Aucun profil » sans profil actif', async (layout) => {
    viewport(layout);
    mount(layout);
    const row = await screen.findByRole('button', { name: /^Matériel : / });
    expect(row).toBeInTheDocument();
    const none = { ...db.data, repos: { ...db.data.repos, equipmentProfiles: () => Promise.resolve({ getActive: () => Promise.resolve(null) }) } } as unknown as typeof db.data;
    cleanup();
    mount(layout, none);
    expect(await screen.findByRole('button', { name: 'Matériel : Aucun profil' })).toBeInTheDocument();
  });
});

describe('PLUS-0324 : conditions « toujours » de main requalifiées en état (B2)', () => {
  const ficheRaw = readFileSync(resolve(root, 'docs/PLUS-0324.md'), 'utf8');
  const section = ficheRaw.split(/^## Requalifications « toujours » → état/m)[1] ?? '';
  const lines = section.split('\n').filter((line) => line.startsWith('- `'));
  const globs = lines.flatMap((line) => Array.from(line.split(' : ')[0]?.matchAll(/`([^`]+)`/g) ?? [], (m) => m[1] as string));
  const matches = (glob: string, id: string): boolean => (glob.endsWith('*') ? id.startsWith(glob.slice(0, -1)) : id === glob);
  const current = new Map(inventory.elements.map((e) => [e.id, e]));
  /**
   * Éléments « toujours » sur main : liste enregistrée dans le dépôt (docs/refonte/inventaire/plus.toujours-main.json, générée par
   * scripts/release/plus-toujours-main.mjs depuis `git show origin/main:…`), lue partout, CI et clone superficiel compris. Jamais sautée.
   */
  function mainAlways(): string[] {
    const saved = JSON.parse(readFileSync(resolve(root, 'docs/refonte/inventaire/plus.toujours-main.json'), 'utf8')) as { ids: string[] };
    return saved.ids;
  }
  it('la fiche liste chaque groupe avec une raison, et chaque joker désigne au moins un élément qui n’est plus « toujours »', () => {
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect((line.split(' : ')[1] ?? '').trim().length, `raison manquante : ${line.slice(0, 60)}`).toBeGreaterThan(30);
    const requalified = inventory.elements.filter((e) => e.condition !== 'toujours').map((e) => e.id);
    for (const glob of globs) expect(requalified.some((id) => matches(glob, id)), `« ${glob} » ne désigne aucun élément requalifié`).toBe(true);
  });
  it('tout « toujours » de main devenu état est justifié dans la fiche (aucun ne s’échappe de la sonde DOM)', () => {
    const always = mainAlways();
    expect(always.length, 'liste de main enregistrée vide').toBeGreaterThan(0);
    const unjustified = always.filter((id) => {
      const now = current.get(id);
      return now !== undefined && now.condition !== 'toujours' && !globs.some((glob) => matches(glob, id));
    });
    expect(unjustified).toEqual([]);
    // Un élément de main absent de plus.json serait une disparition.
    expect(always.filter((id) => !current.has(id))).toEqual([]);
  });
});
