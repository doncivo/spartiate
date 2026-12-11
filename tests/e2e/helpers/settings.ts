import { expect, type Locator, type Page } from '@playwright/test';

type TestInfo = { readonly project: { readonly name: string } };
const isPhone = (testInfo: TestInfo): boolean => testInfo.project.name === 'iphone';

/**
 * UI-REFONTE-09 : sur PC, les sections de Réglages portent des titres en minuscules (sommaire et colonne, PC-Reglages.html) ; l'iPhone garde
 * les capitales de Reglages.html. Même clé, deux libellés.
 */
const SECTIONS = {
  general: ['GÉNÉRAL', 'Général'],
  tasks: ['TÂCHES', 'Tâches'],
  reminders: ['RAPPELS', 'Rappels'],
  spaces: ['ESPACES ET CALENDRIERS', 'Espaces et agendas'],
  sync: ['SYNCHRONISATION', 'Synchronisation'],
  data: ['DONNÉES', 'DONNÉES'],
  keyboard: ['CLAVIER', 'Clavier'],
  about: ['À PROPOS', 'À propos et diagnostic'],
} as const;

export type SettingsSectionKey = keyof typeof SECTIONS;

/** Titre de section tel qu'il s'affiche sur l'appareil du test. */
export const settingsSectionTitle = (testInfo: TestInfo, key: SettingsSectionKey): string => SECTIONS[key][isPhone(testInfo) ? 0 : 1];

/**
 * Repère d'une section de Plus. PLUS-0324 : plus de groupes MOI / SOURCES / APP / DONNÉES ; six lignes (Profil et poids, Matériel, Sources et
 * synchro, Réglages, Données, À propos). « À propos » : sa ligne (iPhone et PC) ; « data » : la ligne Données, ou son titre une fois ouverte.
 */
export const settingsSectionHeading = (page: Page, testInfo: TestInfo, key: SettingsSectionKey): Locator =>
  key === 'about'
    ? page.getByRole('button', { name: /^À propos/ })
    : key === 'data'
      ? page.getByRole('button', { name: /^Données/ }).or(page.getByRole('heading', { level: 1, name: 'Données' })).first()
      : page.getByRole('heading', { level: 2, name: settingsSectionTitle(testInfo, key), exact: true });

/** Chemins (lignes à ouvrir, dans l'ordre) des écrans que les specs désignaient par leur ancien nom de ligne. */
const PLUS_PATHS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Sauvegarde', ['Données']], // la sauvegarde est la ligne « Sauvegarde automatique » de l'écran Données (pas un bouton)
  ['Export et import', ['Données', 'Export et import']],
  ['À propos', ['À propos']],
  ['Appareils et synchro', ['Sources et synchro', 'Appareils et synchro']],
  ['Journaux', ['À propos', 'Ouvrir l’écran des journaux']],
];

/**
 * PLUS-0324 : ouvre un écran de Plus par son ancien nom de ligne, en suivant le nouveau chemin (Données › Sauvegarde, À propos, Sources et
 * synchro › Appareils et synchro…). iPhone : chaque ligne est une route ; PC : chaque ligne s'ouvre dans le panneau de droite. Échoue,
 * avec un message qui nomme la ligne, quand une ligne du chemin manque.
 */
export async function openPlusEntry(page: Page, name: RegExp | string): Promise<void> {
  const wanted = typeof name === 'string' ? name : name.source;
  const plain = typeof name === 'string' ? name : name.source.slice(name.source.startsWith('^') ? 1 : 0);
  const path = PLUS_PATHS.find(([label]) => wanted.includes(label))?.[1] ?? [plain];
  for (const label of path) {
    const entry = page.getByRole('button', { name: new RegExp(`^${label}`) });
    if ((await entry.count()) === 0) throw new Error(`openPlusEntry : la ligne « ${label} » du chemin « ${path.join(' › ')} » est absente de Plus (recherché : ${String(name)}).`);
    await entry.first().click();
  }
}

/** Ligne qui ouvre les réglages d'apparence (PLUS-0324) : « Réglages : Sombre · Lundi · 24 h » (iPhone et PC). */
export const appearanceRow = (page: Page, _testInfo: TestInfo): Locator =>
  page.getByRole('button', { name: /^Réglages : / });

/** Ligne « Onglets » de Réglages : « Onglets : 5 visibles » sur iPhone, « Onglets visibles : 5 sur 5 » sur PC (UI-REFONTE-09, Réglages non compté). */
export const tabsRow = (page: Page, testInfo: TestInfo, visible?: number): Locator =>
  page.getByRole('button', {
    name: visible === undefined ? (isPhone(testInfo) ? /^Onglets : / : /^Onglets visibles : /) : isPhone(testInfo) ? `Onglets : ${visible} visibles` : `Onglets visibles : ${visible} sur 5`,
  });

/** Résumé d'apparence de Réglages après un choix : lignes « Début de semaine » et « Format de l’heure » (iPhone et PC). */
export async function expectAppearanceSummary(page: Page, _testInfo: TestInfo, weekday: string, format: string): Promise<void> {
  const capitalized = weekday.charAt(0).toLocaleUpperCase('fr-FR') + weekday.slice(1);
  await expect(page.getByRole('button', { name: `Début de semaine : ${capitalized}` })).toBeVisible();
  await expect(page.getByRole('button', { name: `Format de l’heure : ${format}` })).toBeVisible();
}

/** Fuseau horaire de Réglages : « Europe/Paris (automatique) » sur iPhone ; sur PC la valeur seule, « Suit celui de Windows » sous l'étiquette. */
export async function expectTimeZone(page: Page, testInfo: TestInfo, zone: string): Promise<void> {
  if (isPhone(testInfo)) {
    await expect(page.getByText(`${zone} (automatique)`)).toBeVisible();
    return;
  }
  await expect(page.getByText(zone, { exact: true })).toBeVisible();
  await expect(page.getByText('Suit celui de Windows')).toBeVisible();
}
