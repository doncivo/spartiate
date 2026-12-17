// UI-0320 (D-1012, BL-190) : garde statique « rien ne disparaît » de la refonte du lot 0.32. Chaque écran refondu a son inventaire
// (docs/refonte/inventaire/<écran>.json) ; chaque élément a une cible dans le nouvel écran ; chaque clé de texte inventoriée existe
// encore dans un catalogue et reste citée par le code hors tests. Retirer une ligne d'inventaire demande une D- qui la nomme
// (champ `retire_par`). Le test DOM de chaque écran refondu (<écran>.inventory.test.tsx) vérifie ensuite la présence à l'écran.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { type CatalogIndex, indexCode, isCited, isCodeFile, loadCatalogs, parseKey, wrappersOf } from './lib/inventoryKeys';

const root = resolve(__dirname, '..', '..');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
const read = (f: string): string => readFileSync(resolve(root, f), 'utf8');

const SCREENS = ['aujourdhui', 'progres', 'nutrition', 'entrainement', 'plus'] as const;
/** Nombre de lignes de chaque inventaire au 07/12 (UI-0320) : jamais abaissé ; nutrition 537 au 08/12 (NUTRI-0322 : « Couverture suffisante » rétablie, un élément ajouté) ; plus 723 au 15/12 (CSV-0340 : export CSV des séances, quatre éléments ajoutés) ; aujourdhui 210 et progres 366 au 15/12 (CARTE-0340 : carte du corps et Équilibre des mouvements, cinq éléments ajoutés). */
const FLOORS: Readonly<Record<(typeof SCREENS)[number], number>> = { aujourdhui: 210, progres: 366, nutrition: 537, entrainement: 543, plus: 723 };
const TYPES = new Set(['onglet', 'ecran', 'bloc', 'titre', 'donnee', 'action', 'etat', 'explication', 'navigation', 'reglage']);
const PLATFORMS = new Set(['les-deux', 'iphone', 'pc']);

interface Element {
  readonly id: string;
  readonly bloc: string;
  readonly type: string;
  readonly description: string;
  readonly cle: string | readonly string[] | null;
  readonly cle_dynamique?: boolean;
  readonly condition: string;
  readonly plateforme: string;
  readonly fichier: string;
  readonly cible: string;
  readonly a_trancher?: boolean;
  readonly decision?: string;
  readonly retire_par?: string;
}
interface Inventory {
  readonly ecran: string;
  readonly sources: readonly string[];
  readonly elements: readonly Element[];
}

const inventoryPath = (screen: string): string => `docs/refonte/inventaire/${screen}.json`;
const load = (screen: string): Inventory => JSON.parse(read(inventoryPath(screen))) as Inventory;

/** Code hors tests où une clé doit rester citée (catalogues exclus), et modules de textes où elle doit exister. */
/** Relevé fait une fois (littéraux, imports, accès de propriété) : la recherche par clé reste rapide. */
const CODE = indexCode(new Map(tracked.filter(isCodeFile).map((f) => [f, read(f)] as const)));
const I18N = tracked.filter((f) => /^src\/i18n\/[^/]+\.ts$/.test(f) && !/\.test\.ts$/.test(f));
/** Une clé est `<module>#<chemin>` ou une liste de telles clés (élément à plusieurs états). */
const keysOf = (e: Element): string[] => (e.cle === null || e.cle === undefined ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle]);
const wrapperCache = new Map<string, string[]>();
const wrappers = (module: string): string[] => {
  let w = wrapperCache.get(module);
  if (!w) wrapperCache.set(module, (w = wrappersOf(root, I18N, module)));
  return w;
};
let catalogs: CatalogIndex = new Map();
beforeAll(async () => {
  catalogs = await loadCatalogs(root, I18N);
}, 120_000);

describe('inventaires de la refonte (D-1012)', () => {
  it.each(SCREENS)('%s : inventaire présent, bien formé, sans doublon', (screen) => {
    expect(tracked).toContain(inventoryPath(screen));
    const inv = load(screen);
    expect(inv.ecran).toBe(screen);
    // Plancher : une ligne ne se retire jamais du fichier ; un retrait se marque par `retire_par` (D-), la ligne reste.
    expect(inv.elements.length).toBeGreaterThanOrEqual(FLOORS[screen]);
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const e of inv.elements) {
      if (seen.has(e.id)) problems.push(`${e.id} : id en double`);
      seen.add(e.id);
      if (!e.id.startsWith(`${screen}.`)) problems.push(`${e.id} : id hors de l'écran`);
      if (!TYPES.has(e.type)) problems.push(`${e.id} : type inconnu ${e.type}`);
      if (!PLATFORMS.has(e.plateforme)) problems.push(`${e.id} : plateforme inconnue ${e.plateforme}`);
      if (!e.description?.trim()) problems.push(`${e.id} : description vide`);
      if (!e.cible?.trim() && !e.retire_par) problems.push(`${e.id} : aucune cible`);
      if (e.a_trancher && !/^D-\d+$/.test(e.decision ?? '')) problems.push(`${e.id} : à trancher sans décision`);
      if (e.retire_par && !/^D-\d+$/.test(e.retire_par)) problems.push(`${e.id} : retrait sans D-`);
      if (!/^[^:]+:[1-9]\d*$/.test(e.fichier)) problems.push(`${e.id} : renvoi hors forme fichier:ligne ${e.fichier}`);
      const file = e.fichier.split(':')[0] ?? '';
      if (!tracked.includes(file)) problems.push(`${e.id} : fichier introuvable ${file}`);
      else if (Number(e.fichier.split(':')[1]) > read(file).split('\n').length) problems.push(`${e.id} : ligne au-delà de la fin de ${file}`);
    }
    expect(problems).toEqual([]);
  });

  it.each(SCREENS)('%s : chaque clé de texte existe et reste citée par le code (rien ne disparaît)', (screen) => {
    const missing: string[] = [];
    for (const e of load(screen).elements) {
      if (e.retire_par) continue;
      for (const cle of keysOf(e)) {
        const key = parseKey(cle);
        if (!key) missing.push(`${e.id} : clé hors forme <module>#<chemin> ${cle}`);
        else if (!catalogs.get(key.module)?.has(key.path)) missing.push(`${e.id} : clé absente de son module ${cle}`);
        else if (!e.cle_dynamique && !isCited(key, CODE, wrappers)) missing.push(`${e.id} : clé plus citée par le code qui importe son module ${cle}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('chaque retrait cite une D- existante', () => {
    const decisions = read('docs/decisions.md');
    const orphans = SCREENS.flatMap((s) => load(s).elements.filter((e) => e.retire_par && !decisions.includes(`| ${e.retire_par} |`)).map((e) => e.id));
    expect(orphans).toEqual([]);
  });
});
