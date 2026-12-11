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

/**
 * Éléments qui n'existent qu'à un état (erreur, plateforme, donnée) ou qui vivent hors de Plus : preuve par un test existant. Le test lié doit
 * CITER l'élément (le texte du catalogue, ou la clé, ou l'extrait donné dans `EXPLICIT` pour un élément sans clé) dans une assertion
 * (`expect`, `getBy…`, `findBy…`, `queryBy…`, `toHave…`), à trois lignes près. Un élément cité par aucun des tests candidats fait échouer.
 * Candidats : les tests des dossiers du composant d'origine et ceux de `STATE_TESTS` (jamais la garde elle-même, sauf scénario construit ici).
 */
/** Racines des tests candidats, parcourues récursivement (logs, pairing-window, measurementRhythm, injuries…). */
const CANDIDATE_DIRS = ['src/features/settings', 'src/features/sync', 'src/features/signing', 'src/features/app', 'src/features/security', 'src/features/shortcuts', 'src/features/progress', 'src/features/bodyProgress', 'src/features/training', 'src/features/nutrition', 'src/features/updater'];
/**
 * Éléments sans clé de texte : la preuve est un test précis (`file`, titre commençant par `title`). Chaque extrait de `expects` (texte, rôle, nom)
 * doit figurer dans une assertion du corps de CE test ; une assertion retirée fait échouer la citation.
 */
interface ExplicitProof {
  readonly file: string;
  readonly title: string;
  readonly expects: readonly string[];
}
const P = 'src/features/settings/';
const S = 'src/features/sync/';
const SD = `${S}SyncDetailsScreen.plusProof.test.tsx`;
const SS = `${S}SyncSettingsSection.plusProof.test.tsx`;
const PW = `${S}pairing-window/PairingWindow.plusProof.test.tsx`;
const PH = `${P}PlusHome.plusProof.test.tsx`;
const EXPLICIT: Readonly<Record<string, ExplicitProof>> = {
  'plus.apple-sante.entete.ecran': { file: `${P}AppleHealthScreen.plusProof.test.tsx`, title: 'plus.apple-sante.entete.ecran', expects: ["findByRole('heading', { level: 1, name: 'Apple Santé' })", "getByRole('region', { name: 'Apple Santé' })"] },
  'plus.rythme-mesures.rythme.rythme': { file: `${P}MeasurementRhythmSettings.plusProof.test.tsx`, title: 'plus.rythme-mesures.rythme.rythme', expects: ["findByRole('radiogroup', { name: 'Rythme des mesures' })", "getByRole('radio', { name: 'Chaque semaine' })", "name: 'Toutes les 2 semaines'", "name: 'Toutes les 4 semaines'"] },
  'plus.test-minuterie.ligne.restant': { file: `${P}TimerTestRow.plusProof.test.tsx`, title: 'plus.test-minuterie.ligne.restant', expects: ["findByRole('timer')", 'toHaveTextContent(/^1:00$/)'] },
  'plus.dossier-synchro.ligne.echec-reintegration': { file: SS, title: 'plus.dossier-synchro.ligne.echec-reintegration', expects: ["findByTestId('sync-reintegration-failure')", '3 éléments reçus d’une version plus récente n’ont pas pu être intégrés'] },
  'plus.dossier-synchro.nouvelle-synchro.refus': { file: SS, title: 'plus.dossier-synchro.nouvelle-synchro.aide', expects: ["findByTestId('sync-start-notice')", 'Ce dossier contient déjà des données chiffrées'] },
  'plus.dossier-synchro.association.associer-iphone': { file: SS, title: 'plus.dossier-synchro.association.associer-iphone', expects: ["findByRole('button', { name: 'Associer cet iPhone au PC : scanner le code d’association' })"] },
  'plus.dossier-synchro.association.associer-echec': { file: SS, title: 'plus.dossier-synchro.association.associer-echec', expects: ["findByTestId('sync-pairing-notice')", 'Installation incomplète : mets l’app à jour'] },
  'plus.dossier-synchro.association.afficher-code': { file: SS, title: 'plus.dossier-synchro.association.afficher-code', expects: ["findByRole('button', { name: 'Associer l’iPhone : afficher le code d’association' })"] },
  'plus.dossier-synchro.association.progression': { file: SS, title: 'plus.dossier-synchro.association.progression', expects: ["findByTestId('sync-join-count')", 'Réception de tes données…', "getByRole('progressbar', { name: 'Réception des données de la synchronisation' })"] },
  'plus.synchro.entete.ecran': { file: SD, title: 'plus.synchro.entete.ecran', expects: ["getByRole('heading', { name: 'Appareils' })"] },
  'plus.synchro.etat.carte': { file: SD, title: 'plus.synchro.entete.ecran', expects: ["getByTestId('sync-status-text')", 'toHaveTextContent(/À jour/)'] },
  'plus.synchro.suppression-propre.bloc': { file: SD, title: 'plus.synchro.suppression-propre.bloc', expects: ["Des fichiers anciens de cet appareil n'ont pas pu être supprimés"] },
  'plus.synchro.appareils.appareil': { file: SD, title: 'plus.synchro.entete.ecran', expects: ['ct-sync__device[data-device-id]', "toHaveTextContent('Cet appareil')", "getByText('Actif')"] },
  'plus.synchro.avertissements.secours': { file: SD, title: 'plus.synchro.avertissements.secours', expects: ["getByRole('button', { name: 'Lancer une reprise complète' })"] },
  'plus.association-fenetre-pc.fenetre.fenetre': { file: PW, title: 'plus.association-fenetre-pc.fenetre.fenetre', expects: ["findByRole('img', { name: 'QR code d’association' })", "getByTestId('pairing-recovery-key')", "name: 'Imprimer la clé de secours'", "name: 'Annuler et fermer la fenêtre d’association'"] },
  'plus.association-fenetre-pc.fenetre.saisie-cle': { file: PW, title: 'plus.association-fenetre-pc.fenetre.saisie-cle', expects: ["findByLabelText('Clé de secours')", "name: 'Associer cet appareil' }", "getByRole('button', { name: 'Associer' })"] },
  'plus.accueil-iphone.groupe-app.face-id': { file: PH, title: 'plus.accueil-iphone.groupe-app.face-id', expects: ["findByRole('switch', { name: 'Verrouillage Face ID' })"] },
  'plus.accueil-iphone.groupe-app.signature-sidestore': { file: `${P}SigningAbout.plusProof.test.tsx`, title: 'plus.accueil-iphone.groupe-app.signature-sidestore', expects: ["findByText('Expire le mer. 14 oct. à 10:00 · dans 6 jours')", "getByRole('region', { name: 'État de l’app' })", "getByText('Signature SideStore')"] },
  'plus.accueil-iphone.groupe-donnees.sauvegarde': { file: PH, title: 'plus.accueil-iphone.groupe-donnees.sauvegarde', expects: ["findByText('Sauvegarde automatique')", "getByRole('button', { name: 'Restaurer une sauvegarde' })"] },
  'plus.accueil-iphone.groupe-sources.section-dossier': { file: PH, title: 'plus.accueil-iphone.groupe-sources.section-dossier', expects: ["findByRole('button', { name: 'Choisir le dossier de synchronisation' })"] },
  'plus.blessures.section.check-in-nutrition': { file: `${P}InjuriesSection.plusProof.test.tsx`, title: 'plus.blessures.section.check-in-nutrition', expects: ["findByRole('region', { name: 'Où en est ta gêne ?' }", "getByRole('button', { name: 'Guérie' })"] },
  'plus.sidestore.ecran.ecran': { file: `${P}SideStoreScreen.plusProof.test.tsx`, title: 'plus.sidestore.ecran.ecran', expects: ["findByRole('heading', { level: 1, name: 'Actualiser avec SideStore' })"] },
};
const ASSERT = /expect|getBy|findBy|queryBy|getAllBy|findAllBy|queryAllBy|toHave|toBe|toMatch|toContain|toEqual/;
/** Ligne de test sans l'échappement des regex (`s`, `.`), pour y retrouver le texte tel qu'il s'affiche. */
const plainTestLine = (line: string): string => norm(line.replace(/\\s[+*]?/g, ' ').replace(/\\(.)/g, '$1'));
const sources = new Map<string, string[]>();
function walkTests(abs: string, dir: string, into: Map<string, string[]>): void {
  for (const name of readdirSync(abs)) {
    const full = resolve(abs, name);
    if (statSync(full).isDirectory()) walkTests(full, `${dir}/${name}`, into);
    else if (/\.test\.tsx?$/.test(name) && name !== 'PlusScreen.inventory.test.tsx') into.set(`${dir}/${name}`, readFileSync(full, 'utf8').split('\n').map(plainTestLine));
  }
}
function testSources(): Map<string, string[]> {
  if (sources.size > 0) return sources;
  for (const dir of CANDIDATE_DIRS) if (existsSync(resolve(root, dir))) walkTests(resolve(root, dir), dir, sources);
  return sources;
}
/** Preuve d'un élément sans clé : le test nommé existe et ses assertions reprennent chaque extrait (texte, rôle, nom). Retourne le fichier ou `null`. */
function explicitProof(id: string): string | null {
  const proof = EXPLICIT[id];
  if (proof === undefined || !existsSync(resolve(root, proof.file))) return null;
  const raw = readFileSync(resolve(root, proof.file), 'utf8').split('\n');
  const start = raw.findIndex((l) => /^\s*it\(/.test(l) && l.includes(`'${proof.title}`));
  if (start < 0) return null;
  let end = raw.findIndex((l, i) => i > start && /^\s*(it|describe)\(/.test(l));
  if (end < 0) end = raw.length;
  const body = raw.slice(start, end).map(plainTestLine);
  for (const snippet of proof.expects) {
    const wanted = norm(snippet);
    if (!body.some((l, i) => i > 0 && l.includes(wanted) && ASSERT.test(body.slice(Math.max(1, i - 3), i + 4).join(' ')))) return null;
  }
  return proof.file;
}
/**
 * Garde stricte v2 (relecture du 10/12) : une citation n'est une preuve que si (1) la clé est appelée par le traducteur de SON module, (2) le texte
 * cité est le texte ENTIER du catalogue (jamais une sous-chaîne ni un morceau de texte à paramètres), (3) le test est celui du composant de l'élément.
 */
const toPath = (p: string): string => p.replace(/\\/g, '/');
const rawCache = new Map<string, string[]>();
function rawLines(file: string): string[] {
  let lines = rawCache.get(file);
  if (lines === undefined) {
    lines = existsSync(resolve(root, file)) ? readFileSync(resolve(root, file), 'utf8').split('\n') : [];
    rawCache.set(file, lines);
  }
  return lines;
}
const dirOf = (file: string): string => file.slice(0, file.lastIndexOf('/'));
const baseOf = (file: string): string => file.slice(file.lastIndexOf('/') + 1);

const i18nCache = new Map<string, string>();
function i18nSource(srcName: string): string {
  let source = i18nCache.get(srcName);
  if (source === undefined) {
    const srcPath = resolve(root, 'src/i18n', `${srcName}.ts`);
    source = existsSync(srcPath) ? readFileSync(srcPath, 'utf8') : '';
    i18nCache.set(srcName, source);
  }
  return source;
}
/** Module de catalogue dont un traducteur importé du test est le traducteur : par sa source (`src/i18n/<module>.ts`, l'index pour `fr`, ou le catalogue qu'elle importe). */
function translatorServes(srcName: string, fn: (...a: never[]) => unknown, module: string, path: string, text: string): boolean {
  const source = i18nSource(srcName);
  const declared = srcName === module || (module === 'fr' && srcName === 'index') || source.includes(`'./${module}'`);
  if (!declared) return false;
  try {
    const out = (fn as unknown as (k: string) => unknown)(path);
    // Un autre catalogue de même nom de clé rend un autre texte : refusé. Un paramètre manquant (exception, clé non résolue) ne tranche pas.
    if (typeof out === 'string' && out !== path && !out.includes('undefined') && norm(out) !== norm(text)) return false;
  } catch {
    // paramètres requis : la déclaration (import du catalogue) tranche
  }
  return true;
}
/** Traducteurs (nom local → fichiers de `src/i18n` et nom exporté) importés par un fichier de test. Un nom inconnu n'y figure pas : refusé. */
const translatorCache = new Map<string, Map<string, { src: string; fn: (...a: never[]) => unknown }>>();
function translatorsOf(file: string): Map<string, { src: string; fn: (...a: never[]) => unknown }> {
  const cached = translatorCache.get(file);
  if (cached !== undefined) return cached;
  const out = new Map<string, { src: string; fn: (...a: never[]) => unknown }>();
  const source = rawLines(file).join('\n');
  for (const m of source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    const spec = m[2] as string;
    if (!spec.startsWith('.')) continue;
    const target = toPath(resolve(root, dirOf(file), spec)).slice(toPath(root).length + 1);
    const match = /^src\/i18n(?:\/([\w.]+))?$/.exec(target);
    if (match === null) continue;
    const src = match[1] ?? 'index';
    const ns = modules[`../../i18n/${src}.ts`];
    if (ns === undefined) continue;
    for (const part of (m[1] as string).split(',')) {
      const bits = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
      const imported = bits[0] as string;
      const local = bits[1] ?? imported;
      const fn = ns[imported];
      if (imported !== '' && typeof fn === 'function') out.set(local, { src, fn: fn as (...a: never[]) => unknown });
    }
  }
  // Alias simples : `const tX = tBody;`
  for (const m of source.matchAll(/^\s*const\s+(\w+)\s*=\s*(\w+)\s*;?\s*$/gm)) {
    const target = out.get(m[2] as string);
    if (target !== undefined && !out.has(m[1] as string)) out.set(m[1] as string, target);
  }
  translatorCache.set(file, out);
  return out;
}

interface Citation {
  /** Variantes du texte du catalogue (module, clé, texte brut à paramètres). */
  readonly variants: readonly { readonly module: string; readonly path: string; readonly text: string; readonly re: RegExp }[];
}
const PARAM = '\\S+(?: \\S+)?';
function citeFragments(e: InventoryElement): Citation {
  const variants: { module: string; path: string; text: string; re: RegExp }[] = [];
  for (const key of keysOf(e)) {
    const [module, path] = key.split('#') as [string, string];
    for (const variant of [path, path.endsWith('One') ? path.slice(0, -3) : `${path}One`]) {
      const text = lookup(module, variant);
      if (text === null || norm(text) === '') continue;
      const re = new RegExp(`^${norm(text).split(/\{\w+\}/).map(escapeRe).join(PARAM)}$`);
      variants.push({ module, path: variant, text, re });
    }
  }
  return { variants };
}

/** Littéraux d'une ligne, avec le code qui les précède. `${…}` d'un gabarit devient un paramètre (\u0001). */
function literalsOf(raw: string): { before: string; value: string }[] {
  const out: { before: string; value: string }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const q = raw.charAt(i);
    if (q !== "'" && q !== '"' && q !== '`') continue;
    let value = '';
    let j = i + 1;
    for (; j < raw.length && raw.charAt(j) !== q; j++) value += raw.charAt(j) === '\\' ? raw.charAt(++j) : raw.charAt(j);
    if (j >= raw.length) break;
    out.push({ before: raw.slice(0, i), value: norm(q === '`' ? value.replace(/\$\{[^}]*\}/g, '\u0001') : value) });
    i = j;
  }
  return out;
}
/** Contextes où le littéral est le texte ENTIER attendu : requête de texte exacte, `name:`, `toHaveTextContent(`, égalité exacte. */
const FULL_TEXT_CONTEXT = /(?:(?:get|find|query)(?:All)?By(?:Text|LabelText|PlaceholderText|Title|AltText|DisplayValue)\(\s*|\bname:\s*|\btoHaveTextContent\(\s*|\.(?:toBe|toEqual|toStrictEqual)\(\s*)$/;
/** La ligne cite le texte entier de la variante, dans un contexte de texte entier. */
function quotesFullText(rawLine: string, re: RegExp): boolean {
  return literalsOf(rawLine).some(({ before, value }) => FULL_TEXT_CONTEXT.test(before) && re.test(value.split('\u0001').join('X')));
}
/** La ligne appelle la clé par un traducteur du module de la clé. */
function quotesKey(file: string, rawLine: string, v: { module: string; path: string; text: string }): boolean {
  const translators = translatorsOf(file);
  const call = new RegExp(`([\\w$]+)\\((?:[^()]*,\\s*)?['"\`]${escapeRe(v.path)}['"\`]`, 'g');
  for (const m of rawLine.matchAll(call)) {
    const tr = translators.get(m[1] as string);
    if (tr !== undefined && translatorServes(tr.src, tr.fn, v.module, v.path, v.text)) return true;
  }
  return false;
}
/** Ancienne règle (appel de n'importe quel traducteur, sous-chaîne), conservée pour NOMMER la cause d'un refus. */
function looseKind(file: string, e: InventoryElement): 'module' | 'texte partiel' | null {
  const lines = testSources().get(file) ?? [];
  let kind: 'module' | 'texte partiel' | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (!isPresenceAssertion(lines, i)) continue;
    for (const key of keysOf(e)) {
      const [module, path] = key.split('#') as [string, string];
      if (new RegExp(`\\w+\\((?:[^()]*,\\s*)?['"\`]${escapeRe(path)}['"\`]`).test(lines[i] as string)) kind = 'module';
      for (const variant of [path, path.endsWith('One') ? path.slice(0, -3) : `${path}One`]) {
        const text = lookup(module, variant);
        if (text === null) continue;
        const chunks = norm(text).split(/\{\w+\}/).map((c) => c.trim()).filter((c) => c.length > 0);
        if (chunks.length > 0 && chunks.every((c) => (lines[i] as string).includes(c)) && kind === null) kind = 'texte partiel';
      }
    }
  }
  return kind;
}

/** Ligne d'un appel `expect(` ou d'une requête `getBy…` / `findBy…` / `queryBy…` : ni commentaire, ni `it(`, ni `describe(`. */
const ASSERTION_LINE = /\bexpect\(|\b(?:get|find|query)(?:All)?By[A-Z]/;
const NOT_ASSERTION = /^\s*(?:\/\/|\/?\*|(?:it|describe|test)(?:\.\w+)*\()/;
/** Assertion d'absence : jamais une preuve de présence. */
const ABSENCE = /toBeNull|\.not\.|toBeFalsy|toHaveLength\(0\)|toBeUndefined|queryBy\w+\([^)]*\)[^]*null/;
function isPresenceAssertion(lines: readonly string[], i: number): boolean {
  const line = lines[i] as string;
  if (NOT_ASSERTION.test(line) || !ASSERTION_LINE.test(line)) return false;
  // La ligne suivante n'entre dans la lecture que si l'instruction se poursuit (pas de `;` ni `{` en fin de ligne) : une assertion voisine n'est pas la nôtre.
  const continued = /[;{]\s*$/.test(line) ? '' : ` ${lines[i + 1] ?? ''}`;
  return !ABSENCE.test(`${line}${continued}`);
}

/** Le fichier rend le composant (`Base`) : il l'importe et le monte. */
const renderCache = new Map<string, boolean>();
function rendersComponent(file: string, dir: string, base: string): boolean {
  const cacheKey = `${file}|${dir}|${base}`;
  const hit = renderCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const result = rendersComponentUncached(file, dir, base);
  renderCache.set(cacheKey, result);
  return result;
}
function rendersComponentUncached(file: string, dir: string, base: string): boolean {
  const source = rawLines(file).join('\n');
  const imports = new RegExp(`(?:from|import\\()\\s*'(?:\\.{1,2}/)[^']*\\b${escapeRe(base)}'`).test(source);
  return imports && new RegExp(`<${escapeRe(base)}[\\s/>]|createElement\\(\\s*${escapeRe(base)}\\b`).test(source) && dir !== '';
}
const titleCache = new Map<string, string>();
function namesId(file: string, id: string): boolean {
  let titles = titleCache.get(file);
  if (titles === undefined) {
    titles = rawLines(file).filter((l) => /^\s*(?:it|describe|test)(?:\.\w+)*(?:\.each\([^)]*\))?\(/.test(l)).join('\n');
    titleCache.set(file, titles);
  }
  return titles.includes(id);
}
/** Tests liés au composant de `fichier` : son test (même dossier, `Base.*.test.tsx`), un `*.plusProof` qui le rend, un fichier qui nomme l'id ET le rend, ou STATE_TESTS. */
const linkedCache = new Map<InventoryElement, string[]>();
function linkedTests(e: InventoryElement): string[] {
  const hit = linkedCache.get(e);
  if (hit !== undefined) return hit;
  const result = linkedTestsUncached(e);
  linkedCache.set(e, result);
  return result;
}
function linkedTestsUncached(e: InventoryElement): string[] {
  const path = e.fichier.split(':')[0] as string;
  const dir = dirOf(path);
  const base = baseOf(path).replace(/\.tsx?$/, '');
  const all = [...testSources().keys()];
  const own = all.filter((f) => dirOf(f) === dir && baseOf(f).startsWith(`${base}.`));
  const rendering = all.filter((f) => f.endsWith('.plusProof.test.tsx') && rendersComponent(f, dir, base));
  const named = all.filter((f) => namesId(f, e.id) && rendersComponent(f, dir, base));
  const state = STATE_TESTS.filter(([re]) => re.test(e.id)).flatMap(([, files]) => files);
  return [...new Set([...state, ...own, ...rendering, ...named])];
}
/** Premier test lié qui cite l'élément dans une assertion de présence, ou `null`. */
function citingTest(e: InventoryElement): string | null {
  if (e.cle === null) return explicitProof(e.id);
  const { variants } = citeFragments(e);
  if (variants.length === 0) return null;
  for (const file of linkedTests(e)) {
    const lines = testSources().get(file) ?? [];
    const raw = rawLines(file);
    for (let i = 0; i < lines.length; i++) {
      if (!isPresenceAssertion(lines, i)) continue;
      const rawLine = raw[i] ?? '';
      if (variants.some((v) => quotesFullText(rawLine, v.re) || quotesKey(file, rawLine, v))) return file;
    }
  }
  return null;
}
/** Cause d'un refus : `module` (traducteur d'un autre module), `texte partiel`, ou `lien` (cité seulement par le test d'un autre composant). */
function refusalCause(e: InventoryElement): 'module' | 'texte partiel' | 'lien' | 'aucune' {
  const linked = linkedTests(e);
  for (const file of linked) {
    const kind = looseKind(file, e);
    if (kind !== null) return kind;
  }
  for (const file of testSources().keys()) if (!linked.includes(file) && looseKind(file, e) !== null) return 'lien';
  return 'aucune';
}

const STATE_TESTS: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
  [/^plus\.(dossier-synchro|synchro|association|test-minuterie)/, ['src/features/sync/SyncSettingsSection.test.tsx', 'src/features/sync/SyncScreens.test.tsx']],
  [/^plus\.(apple-sante)|^plus\.accueil-iphone\.groupe-sources\.apple-sante/, ['src/features/settings/AppleHealthScreen.test.tsx']],
  [/^plus\.(sauvegarde|restaurer)|^plus\.accueil-iphone\.groupe-donnees\.sauvegarde/, ['src/features/settings/backup.test.tsx']],
  [/^plus\.(journaux|test-)/, ['src/features/settings/logs/LogsScreen.test.tsx']],
  [/^plus\.(export-import)/, ['src/features/settings/ExportImportScreen.test.tsx']],
  [/^plus\.(profil|blessures)/, ['src/features/settings/BodyScreen.test.tsx']],
  [/^plus\.(sidestore|signature)/, ['src/features/settings/SideStoreScreen.test.tsx', 'src/features/settings/SigningAbout.dom.test.tsx']],
  [/^plus\.(rythme-mesures|association-fenetre-pc|repartir)/, ['src/features/settings/ResetDataScreen.test.tsx']],
  [/^plus\.a-propos\./, ['src/features/settings/logs/LogsScreen.test.tsx', 'src/features/settings/SigningAbout.dom.test.tsx', 'src/features/settings/SettingsScreen.desktop.test.tsx']],
  [/^plus\.accueil-(iphone|pc)\./, ['src/features/settings/SettingsScreen.test.tsx', 'src/features/settings/SettingsPc.test.tsx', 'src/features/settings/PlusErgo02.test.tsx']],
  [/^plus\.apparence\./, ['src/features/settings/AppearanceScreen.test.tsx']],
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

  it('éléments d’états, de plateforme ou hors de Plus : un test existant les cite dans une assertion (aucun écart admis)', () => {
    const rest = plans.filter(({ e }) => !direct.some((d) => d.e === e) && !isReplaced(e));
    const failures: string[] = [];
    for (const { e } of rest) {
      const file = e.fichier.split(':')[0] as string;
      if (!existsSync(resolve(root, file))) failures.push(`${e.id} : composant d’origine ${file} introuvable`);
      if (citingTest(e) === null) failures.push(`${e.id} : aucun test LIÉ au composant ne le cite dans une assertion (texte entier, ou clé par le traducteur de son module, ou extrait EXPLICIT) : jamais admis ; cherché ${JSON.stringify(citeFragments(e).variants.map((v) => v.text))}`);
    }
    expect(failures).toEqual([]);
  });
  /** Rapport (PLUS_STRICT_REPORT=<fichier>) : un id refusé par ligne, « id<TAB>composant<TAB>clé<TAB>cause ». Sans la variable, ne fait rien. */
  it.runIf(process.env.PLUS_STRICT_REPORT !== undefined)('rapport des refus de la garde stricte', () => {
    const lines = plans
      .filter(({ e }) => !direct.some((d) => d.e === e) && !isReplaced(e) && existsSync(resolve(root, e.fichier.split(':')[0] as string)) && citingTest(e) === null)
      .map(({ e }) => [e.id, e.fichier.split(':')[0] as string, keysOf(e).join(','), refusalCause(e)].join(String.fromCharCode(9)));
    writeFileSync(process.env.PLUS_STRICT_REPORT as string, `${lines.join(String.fromCharCode(10))}${String.fromCharCode(10)}`);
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
