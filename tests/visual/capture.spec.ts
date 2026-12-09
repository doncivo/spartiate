import { test, type Browser, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { openToday } from '../e2e/helpers/today';

/**
 * Comparaison visuelle manuelle (npm run visual) : capture l'app et la maquette correspondante à la même taille. Aucune comparaison
 * au pixel : les paires sont écrites dans test-results/visual/ pour revue humaine.
 * SPA-001b : les scènes de l'ancien projet (tâches, semaine, routines, agendas, focus, recherche, scan) sont retirées avec leurs
 * fonctions ; les scènes des nouvelles sections arrivent avec SPA-009 (maquettes de docs/maquettes/).
 */
const OUT = resolve('test-results/visual');
const MOCKUPS = resolve('docs/maquettes');
const PHONE = { width: 440, height: 956 };
const PC = { width: 1440, height: 900 };
const PC_1280 = { width: 1280, height: 900 }; // FIX-0241 (D-268) : largeur utile fréquente sur Windows, sans maquette
const WEDNESDAY = new Date('2026-09-23T08:00:00Z'); // 10:00 à Paris

mkdirSync(OUT, { recursive: true });

/**
 * A-004 (SHELL-0295, D-640) : signal observable au lieu d'une pause fixe. Toutes les animations et transitions finies (les boucles
 * infinies, comme un indicateur de chargement, exceptées), puis deux images peintes : la mise en page de la dernière est prise.
 */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity));
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

async function captureMockup(browser: Browser, viewport: { width: number; height: number }, file: string, name: string, dark = false): Promise<void> {
  // Contexte non mobile : une page statique sans balise viewport serait sinon réduite à 980 px de large.
  const context = await browser.newContext({ viewport, locale: 'fr-FR', colorScheme: dark ? 'dark' : 'light' });
  const page = await context.newPage();
  await page.goto(pathToFileURL(resolve(MOCKUPS, file)).href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
  await settled(page);
  await page.screenshot({ path: resolve(OUT, `${name}-maquette.png`) });
  await context.close();
}

async function captureApp(page: Page, name: string, element?: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  const path = resolve(OUT, `${name}-app.png`);
  if (element) await page.locator(element).screenshot({ path });
  else await page.screenshot({ path });
}

interface Screen {
  readonly name: string;
  readonly mockup?: string;
  readonly viewport: { width: number; height: number };
  readonly date: Date;
  readonly dark?: boolean;
  readonly element?: string;
  /** C-193 : crochets de développement posés avant l'ouverture de l'app (faux de signature, par exemple). */
  readonly init?: (page: Page) => Promise<void>;
  readonly prepare?: (page: Page, testInfo: { project: { name: string } }) => Promise<void>;
}

/** Va sur une section par la navigation (barre basse sur iPhone, barre latérale sur PC). */
const goTab = (name: string) => async (page: Page): Promise<void> => {
  await page.getByRole('navigation').getByRole('button', { name }).click();
};
/** PROG-0301a (BL-177) : ouvre un onglet de Progrès et, pour Corps, un sous-onglet. */
const goProgressTab = (tab: string, body?: string) => async (page: Page): Promise<void> => {
  await goTab('Progrès')(page);
  await page.getByRole('tablist', { name: 'Progrès' }).getByRole('tab', { name: tab }).click();
  if (body) await page.getByRole('tablist', { name: 'Corps' }).getByRole('tab', { name: body }).click();
};
/** Applique réellement le thème clair par Plus › Apparence (le thème vient du réglage de l'app, pas du système), puis revient à Aujourd'hui. */
const goLight = async (page: Page): Promise<void> => {
  await goTab('Plus')(page);
  // ERGO-02 : sur PC, Plus est une liste et un panneau ; « Apparence » ouvre les réglages du thème à droite. iPhone : ligne « Thème : … ».
  const pcEntry = page.getByRole('group', { name: 'Réglages' }).getByRole('button', { name: /^Apparence/ });
  if ((await pcEntry.count()) > 0) await pcEntry.first().click();
  else await page.getByRole('button', { name: /Thème/ }).first().click();
  await page.getByRole('radio', { name: 'Clair' }).click();
  await page.waitForFunction(() => document.documentElement.dataset['theme'] === 'light');
  await goTab('Aujourd’hui')(page);
};
/** Plus › Profil et poids. */
const goBody = async (page: Page): Promise<void> => {
  await goTab('Plus')(page);
  await page.getByRole('button', { name: /Profil et poids/ }).click();
  await page.getByRole('heading', { name: 'Profil et poids' }).waitFor();
};

// SPA-009 critère 7 : paires app / maquette aux mêmes dimensions (440 × 956 et 1 440 × 900), relues par un humain. Sans maquette (états I0
// qui n'en ont pas), seule la capture de l'app est écrite : le choix est consigné dans la fiche du ticket (motifs Plus / Réglages).
/** 0.7.1 : dimanche 8 novembre 2026 (le cas d'Ali : 3 pesées, check-in le lundi), pesées posées dans la base en mémoire du navigateur de test. */
const SUNDAY = new Date('2026-11-08T11:00:00Z');
const seedWeights = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    const stamp = '2026-11-08T10:00:00.000Z';
    for (const [date, kg] of [['2026-11-03', 105.0], ['2026-11-05', 104.5], ['2026-11-06', 104.0]] as const) {
      await window.__ctTest?.execute(
        "INSERT INTO body_weight (id, date, kg, source, timezone, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, 'manual', 'Europe/Paris', ?, ?, '0f8fad5b-d9cb-469f-a165-70867728950e', ?)",
        [`weight|${date}|manual`, date, kg, stamp, stamp, '001794218400000-0000-0f8fad5b-d9cb-469f-a165-70867728950e'],
      );
    }
  });
};
const goNutrition = (section?: string) => async (page: Page): Promise<void> => {
  await seedWeights(page);
  await goTab('Nutrition')(page);
  if (section) await page.getByRole('radio', { name: section, exact: true }).click();
};
/** ERGO-03 : cible en vigueur (depuis le lundi 2/11) et cible à venir (lundi 9/11), cycle de 4 semaines en décharge le dimanche 8/11. Synthétique. */
const seedErgo03 = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    const stamp = '2026-11-08T10:00:00.000Z';
    const device = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const target = "INSERT INTO nutrition_target (id, week_start, kcal, protein_g, fat_g, carb_g, source, accepted, engine_version, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, 'manual', 1, NULL, ?, ?, ?, ?)";
    await window.__ctTest?.execute(target, ['e3000000-0000-4000-8000-000000000001', '2026-11-02', 2600, 150, 80, 320, stamp, stamp, device, `001794218400000-0000-${device}`]);
    await window.__ctTest?.execute(target, ['e3000000-0000-4000-8000-000000000002', '2026-11-09', 2350, 180, 72, 240, stamp, stamp, device, `001794218400001-0000-${device}`]);
    await window.__ctTest?.execute(
      "INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc) VALUES (?, ?, '2026-10-12', 4, 0, NULL, 1, 0, 0, '[]', 'active', NULL, NULL, ?, ?, ?, ?)",
      ['e3000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000004', stamp, stamp, device, `001794218400002-0000-${device}`],
    );
  });
};
const goStrategy = async (page: Page): Promise<void> => {
  await seedErgo03(page);
  await goNutrition('Plan')(page);
};
/** Aujourd'hui relu après l'ajout du cycle : on passe par un autre onglet et on revient. */
const goTodayCycle = async (page: Page): Promise<void> => {
  await seedErgo03(page);
  await goTab('Plus')(page);
  await goTab('Aujourd’hui')(page);
};
const goTraining = (section?: string) => async (page: Page): Promise<void> => {
  await goTab('Entraînement')(page);
  if (section === 'Matériel') {
    // TRAIN-0323 : Matériel est une ligne « › » au bas de Programme (jusqu'à PLUS-0324), plus un onglet.
    await page.getByRole('button', { name: /^Matériel/ }).click();
    return;
  }
  if (section) await page.getByRole('radio', { name: section, exact: true }).click();
};
const openAddSheet = async (page: Page): Promise<void> => {
  await goNutrition()(page);
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await page.getByRole('menuitem', { name: 'Rechercher un aliment' }).click();
  await page.getByLabel('Nom de l’aliment').fill('banane');
  await page.locator('[data-hit]').first().click();
  await page.getByLabel('Quantité (g)', { exact: true }).waitFor();
};

/**
 * BL-163 (relecture des paires visuelles, run 45379435573) : l'onglet Entraînement se charge à la demande ; la capture attend que plus aucun
 * « Chargement… » ne soit affiché (état visé : Entraînement indisponible), jamais un délai fixe.
 */
const goTrainingReady = async (page: Page): Promise<void> => {
  await goTab('Entraînement')(page);
  await page.waitForFunction(() => !/(^|\n)\s*Chargement/.test(document.querySelector('main')?.innerText ?? document.body.innerText));
  // CI-0305 (BL-163, run 46150641006) : à 440 px, l'écran chargé, le panneau Routines charge à son tour : l'absence de « Chargement » seule laissait
  // passer l'intervalle entre les deux. L'état visé (liste vide des routines) est attendu.
  await page.getByText('Aucune routine pour l’instant').waitFor();
};
const SCREENS: Screen[] = [
  { name: 'Aujourdhui', mockup: 'iPhone-Aujourdhui.html', viewport: PHONE, date: WEDNESDAY, dark: true },
  { name: 'PC-Aujourdhui', mockup: 'propositions/esthetique-2026-11-12/PC-Aujourdhui-apres.dc.html', viewport: PC, date: WEDNESDAY, dark: true },
  { name: 'Entrainement-indisponible', viewport: PHONE, date: WEDNESDAY, dark: true, prepare: goTrainingReady },
  { name: 'PC-Entrainement-indisponible', viewport: PC, date: WEDNESDAY, dark: true, prepare: goTrainingReady },
  { name: 'Plus', mockup: 'propositions/esthetique-2026-11-13/Plus-apres.dc.html', viewport: PHONE, date: WEDNESDAY, dark: true, prepare: goTab('Plus') },
  { name: 'PC-Plus', mockup: 'propositions/esthetique-2026-11-13/PC-Plus-apres.dc.html', viewport: PC, date: WEDNESDAY, dark: true, prepare: goTab('Plus') },
  { name: 'Profil-poids', viewport: PHONE, date: WEDNESDAY, dark: true, prepare: goBody },
  { name: 'PC-Profil-poids', viewport: PC, date: WEDNESDAY, dark: true, prepare: goBody },
  { name: 'Aujourdhui-0-7-1', viewport: PHONE, date: SUNDAY, dark: true, prepare: seedWeights },
  { name: 'Entrainement-routines', viewport: PHONE, date: SUNDAY, dark: true, prepare: goTraining() },
  { name: 'Entrainement-bibliotheque', viewport: PHONE, date: SUNDAY, dark: true, prepare: goTraining('Bibliothèque') },
  { name: 'Nutrition-journal-fiche', viewport: PHONE, date: SUNDAY, dark: true, prepare: openAddSheet },
  { name: 'Nutrition-dashboard', viewport: PHONE, date: SUNDAY, dark: true, prepare: goNutrition('Bilan') },
  // ERGO-03 : Stratégie (cible à venir, lignes de réglage) et repère du cycle d'Aujourd'hui, iPhone et PC ; « avant » : run du commit rouge.
  { name: 'Nutrition-strategie', viewport: PHONE, date: SUNDAY, dark: true, prepare: goStrategy },
  { name: 'PC-Nutrition-strategie', viewport: PC, date: SUNDAY, dark: true, prepare: goStrategy },
  { name: 'Aujourdhui-cycle', viewport: PHONE, date: SUNDAY, dark: true, prepare: goTodayCycle },
  { name: 'PC-Aujourdhui-cycle', viewport: PC, date: SUNDAY, dark: true, prepare: goTodayCycle },
  { name: 'Nutrition-checkin', mockup: 'propositions/esthetique-2026-11-13/CheckIn-apres.dc.html', viewport: PHONE, date: SUNDAY, dark: true, prepare: goNutrition('Bilan') },
  { name: 'PC-Entrainement-bibliotheque', viewport: PC, date: SUNDAY, dark: true, prepare: goTraining('Bibliothèque') },
  { name: 'PC-Entrainement-bibliotheque-clair', viewport: PC, date: SUNDAY, dark: false, prepare: async (page) => { await goLight(page); await goTraining('Bibliothèque')(page); } },
  { name: 'PC-Nutrition-journal-clair', viewport: PC, date: SUNDAY, dark: false, prepare: async (page) => { await goLight(page); await goNutrition()(page); } },
  { name: 'Aujourdhui-clair', viewport: PHONE, date: WEDNESDAY, dark: false, prepare: goLight },
  { name: 'PC-Aujourdhui-clair', viewport: PC, date: WEDNESDAY, dark: false, prepare: goLight },
];

// FIX-0241 critère 4 : captures à 1 280 × 900 (app seule, sans maquette).
SCREENS.push(
  { name: 'PC-Aujourdhui-1280', viewport: PC_1280, date: WEDNESDAY, dark: true },
  { name: 'PC-Plus-1280', viewport: PC_1280, date: WEDNESDAY, dark: true, prepare: goTab('Plus') },
  { name: 'PC-Corps-1280', viewport: PC_1280, date: SUNDAY, dark: true, prepare: async (page) => { await goTab('Progrès')(page); await page.getByRole('tablist', { name: 'Progrès' }).getByRole('tab', { name: 'Corps' }).click(); await page.locator('.ct-bodyprogress').scrollIntoViewIfNeeded(); } },
  { name: 'PC-Nutrition-journal-1280', viewport: PC_1280, date: SUNDAY, dark: true, prepare: goNutrition() },
  { name: 'PC-Progres-1280', viewport: PC_1280, date: SUNDAY, dark: true, prepare: goTab('Progrès') },
);

/**
 * C-193 (PRD § 18.5 et § 23.1, une paire par onglet à chaque largeur) : Progrès, séance active, résumé de séance, fiche d'exercice, matériel,
 * journal et dashboard nutrition sur PC, routines sur PC. Les planches sont celles de docs/maquettes/ ; les paires sont relues par un humain.
 */
const startSession = async (page: Page): Promise<void> => {
  await goTab('Entraînement')(page);
  await page.getByRole('button', { name: 'Commencer une séance' }).click();
  await page.getByRole('button', { name: 'Séance vide' }).click();
  await page.getByRole('heading', { level: 2, name: 'Séance libre' }).waitFor();
  await page.getByRole('button', { name: 'Ajouter un exercice' }).click();
  const picker = page.getByRole('region', { name: 'Ajouter un exercice à la séance' });
  await picker.getByLabel('Rechercher un exercice').fill('marteau');
  await picker.getByRole('button', { name: /^Curl marteau$/ }).click();
  await page.getByRole('region', { name: 'Curl marteau' }).waitFor();
};
const validateFirstSet = async (page: Page): Promise<void> => {
  const set = page.getByRole('region', { name: 'Curl marteau' }).getByRole('group', { name: /^Série/ }).filter({ has: page.getByRole('button', { name: 'Valider la série' }) }).first();
  await set.getByLabel(/^Charge( par haltère)? \(kg\)$/).fill('17,5');
  await set.getByLabel('Répétitions', { exact: true }).fill('10');
  await set.getByLabel('Répétitions', { exact: true }).press('Enter');
  await page.getByText('1 / 3 séries validées').waitFor();
};
const goActiveSession = async (page: Page): Promise<void> => {
  await startSession(page);
  await validateFirstSet(page);
};
const goSummary = async (page: Page): Promise<void> => {
  await goActiveSession(page);
  await page.getByRole('button', { name: 'Terminer la séance' }).click();
  await page.getByRole('alertdialog', { name: 'Terminer la séance ?' }).getByRole('button', { name: 'Terminer', exact: true }).click();
  await page.getByRole('region', { name: 'Résumé de la séance' }).waitFor();
};
const goFirstExercise = async (page: Page): Promise<void> => {
  await goTraining('Bibliothèque')(page);
  await page.locator('.ct-training__row').first().click();
  await page.locator('.ct-sheet__title').waitFor();
};
SCREENS.push(
  { name: 'Progres', mockup: 'iPhone-Progres.html', viewport: PHONE, date: SUNDAY, dark: true, prepare: async (page) => { await seedWeights(page); await goTab('Progrès')(page); } },
  { name: 'PC-Progres', mockup: 'PC-Progres.html', viewport: PC, date: SUNDAY, dark: true, prepare: async (page) => { await seedWeights(page); await goTab('Progrès')(page); } },
  { name: 'Seance-active', mockup: 'iPhone-Seance.html', viewport: PHONE, date: SUNDAY, dark: true, prepare: goActiveSession },
  { name: 'PC-Seance-active', mockup: 'PC-Seance.html', viewport: PC, date: SUNDAY, dark: true, prepare: goActiveSession },
  { name: 'Seance-resume', mockup: 'iPhone-Resume.html', viewport: PHONE, date: SUNDAY, dark: true, prepare: goSummary },
  { name: 'Entrainement-fiche', mockup: 'iPhone-Fiche.html', viewport: PHONE, date: SUNDAY, dark: true, prepare: goFirstExercise },
  { name: 'PC-Entrainement-fiche', mockup: 'PC-Fiche.html', viewport: PC, date: SUNDAY, dark: true, prepare: goFirstExercise },
  { name: 'PC-Entrainement-routines', mockup: 'PC-Routine.html', viewport: PC, date: SUNDAY, dark: true, prepare: goTraining() },
  { name: 'PC-Entrainement-materiel', mockup: 'PC-Materiel.html', viewport: PC, date: SUNDAY, dark: true, prepare: goTraining('Matériel') },
  { name: 'PC-Nutrition-journal', mockup: 'PC-Journal.html', viewport: PC, date: SUNDAY, dark: true, prepare: goNutrition() },
  { name: 'PC-Nutrition-dashboard', mockup: 'PC-Dashboard.html', viewport: PC, date: SUNDAY, dark: true, prepare: goNutrition('Bilan') },
);

/**
 * C-193 (PRD § 18.3, états dégradés) : « en apprentissage » (base vide, aucune donnée de récupération), signature expirée dans moins de
 * 24 h et signature expirée (faux de signature de développement, comme tests/e2e/I-02.spec.ts). Les autres lignes de § 18.3 (iCloud absent,
 * conflit, IA, Live Activity, verrouillage, crash) n'ont pas de scène dans le navigateur de test : leurs tests sont listés dans docs/CI-0292.md.
 */
const SIGNATURE_DATE = new Date('2026-10-08T07:00:00Z'); // 09:00 à Paris
const withSigningFakes = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    (globalThis as { __ctNotificationsFake?: boolean }).__ctNotificationsFake = true;
    (globalThis as { __ctSigningFake?: boolean }).__ctSigningFake = true;
  });
};
const expireSignatureAt = (expiresAt: string) => async (page: Page): Promise<void> => {
  await page.evaluate((value) => {
    (window as unknown as { __ctSigning?: { source: { expireAt(at: string): void } } }).__ctSigning?.source.expireAt(value);
    document.dispatchEvent(new Event('visibilitychange'));
  }, expiresAt);
  await page.locator('.ct-status-banner').waitFor();
};
/**
 * BL-163 : « en apprentissage J+3 » de la maquette : un résumé SYNTHÉTIQUE du jour (3 nuits valides, base incomplète, aucun score) est posé dans la
 * base en mémoire du navigateur de test ; la carte (sous la ligne de flottaison à 956 px) est attendue avec son cadran (TODAY-0321 : `.ct-recovery__score`, plus `.ct-recovery__dials`) et « J+3/14 », puis amenée
 * dans le cadre. Valeurs inventées, aucune donnée réelle.
 */
const showLearning = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    const stamp = '2026-09-23T05:00:00.000Z';
    const device = '0f8fad5b-d9cb-469f-a165-70867728950e';
    await window.__ctTest?.execute(
      "INSERT INTO recovery_day (id, date, level, recovery, abstain_reason, quality, exertion, exertion_prev_day, sleep_minutes, sleep_need_minutes, sleep_score, bedtime_sigma_minutes, target_zone_from, target_zone_to, hrv_ms, resting_hr, learning_nights, contributors, explanation_keys, computed_at, engine_version, created_at, updated_at, deleted_at, device_id, hlc) VALUES ('recovery|2026-09-23', '2026-09-23', 'A', NULL, 'baseline_incomplete', 'good', 0, 0, 450, 480, NULL, NULL, NULL, NULL, 52, 55, 3, '[]', '[]', ?, 2, ?, ?, NULL, ?, ?)",
      [stamp, stamp, stamp, device, `001790139600000-0000-${device}`],
    );
  });
  // La base est en mémoire : pas de rechargement ; un aller-retour d’onglet remonte la carte, qui relit le résumé.
  await goTab("Plus")(page);
  await goTab("Aujourd’hui")(page);
  const learning = page.locator('section.ct-recovery').first();
  await learning.locator('.ct-recovery__score').getByText('J+3/14', { exact: true }).waitFor();
  await learning.scrollIntoViewIfNeeded();
};
SCREENS.push(
  { name: 'Degrade-apprentissage', mockup: 'iPhone-Degrade-Apprentissage.html', viewport: PHONE, date: WEDNESDAY, dark: true, prepare: showLearning },
  { name: 'Degrade-signature-24h', mockup: 'iPhone-Degrade-Signature.html', viewport: PHONE, date: SIGNATURE_DATE, dark: true, init: withSigningFakes, prepare: expireSignatureAt('2026-10-08T23:30:00Z') },
  { name: 'Degrade-signature-expiree', mockup: 'iPhone-Degrade-Signature.html', viewport: PHONE, date: SIGNATURE_DATE, dark: true, init: withSigningFakes, prepare: expireSignatureAt('2026-10-08T06:00:00Z') },
);

/**
 * I3-07 : les 8 écrans de l'onboarding (Plus › Profil et poids › Revoir mes réglages), à 440 × 956 et 1 440 × 900. Seule la planche
 * iPhone-Onboarding.html (écran 6, Priorités) existe : les autres écrans suivent son gabarit (consigné dans docs/I3-07.md et D-110).
 */
const ONBOARDING_STEPS = ['toi', 'objectif', 'experience', 'disponibilite', 'materiel', 'priorites', 'split', 'resultat'] as const;
const goOnboarding = (step: number) => async (page: Page): Promise<void> => {
  await goBody(page);
  await page.getByRole('button', { name: 'Revoir mes réglages' }).click();
  await page.getByRole('dialog', { name: 'Configuration de Spartiate' }).waitFor();
  for (let i = 1; i < step; i += 1) {
    await page.getByRole('button', { name: 'Continuer', exact: true }).click();
    await page.getByText(`Étape ${String(i + 1)} sur 8`, { exact: true }).waitFor();
  }
  if (step === 6) {
    await page.getByLabel('Pectoraux, normal').click();
    await page.getByLabel('Dos, normal').click();
    // Deux priorités atteintes : le troisième toucher range le muscle directement parmi ceux à éviter.
    await page.getByLabel('Mollets, normal').click();
    await page.getByLabel('Mollets, à éviter').waitFor();
  }
};
// ERGO-02 : chaque étape est comparée à son aperçu du 13/11 (étape 6 iPhone : Onboarding-apres ; étape 2 PC : PC-Onboarding-apres).
const ONB_PHONE = ['Onb-1-Toi', 'Onb-2-Objectif', 'Onb-3-Experience', 'Onb-4-Disponibilite', 'Onb-5-Materiel', 'Onboarding-apres', 'Onb-7-Split', 'Onb-8-Resultat'].map((f) => `propositions/esthetique-2026-11-13/${f}.dc.html`);
const ONB_PC = ['PC-Onb-1', 'PC-Onboarding-apres', 'PC-Onb-3', 'PC-Onb-4', 'PC-Onb-5', 'PC-Onb-6', 'PC-Onb-7', 'PC-Onb-8'].map((f) => `propositions/esthetique-2026-11-13/${f}.dc.html`);
ONBOARDING_STEPS.forEach((name, i) => {
  SCREENS.push(
    { name: `Onboarding-${String(i + 1)}-${name}`, viewport: PHONE, date: WEDNESDAY, dark: true, mockup: ONB_PHONE[i] ?? '', prepare: goOnboarding(i + 1) },
    { name: `PC-Onboarding-${String(i + 1)}-${name}`, viewport: PC, date: WEDNESDAY, dark: true, mockup: ONB_PC[i] ?? '', prepare: goOnboarding(i + 1) },
  );
});

for (const screen of SCREENS) {
  test(`capture ${screen.name}`, async ({ browser }) => {
    const phone = screen.viewport === PHONE;
    const context = await browser.newContext({
      viewport: screen.viewport,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      colorScheme: screen.dark ? 'dark' : 'light',
      ...(phone ? { deviceScaleFactor: 1, isMobile: true, hasTouch: true } : {}),
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(screen.date);
    await screen.init?.(page);
    await openToday(page);
    await screen.prepare?.(page, { project: { name: phone ? 'iphone' : 'pc' } });
    await captureApp(page, screen.name, screen.element);
    if (screen.mockup) await captureMockup(browser, screen.viewport, screen.mockup, screen.name, screen.dark);
    await context.close();
  });
}

// 0.1.3 (i) et (j), vus sur l'iPhone réel : à 440 × 956, rien ne dépasse la colonne (marge de 20 px à gauche et à droite) et la flèche de
// retour ne chevauche pas la barre d'état. Vérifié par la géométrie des éléments, en plus de la capture « Profil-poids ».
test('géométrie Profil et poids 440 × 956 : cartes dans la colonne, flèche sous la barre d’état', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'dark', deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.clock.setFixedTime(WEDNESDAY);
  await openToday(page);
  await goBody(page);
  await settled(page);
  const geometry = await page.evaluate(() => {
    const boxes = Array.from(document.querySelectorAll('.ct-body__card, .ct-body__card *')).map((el) => {
      const r = el.getBoundingClientRect();
      return { cls: el.className.toString().slice(0, 40), left: r.left, right: r.right, width: r.width };
    });
    const cards = Array.from(document.querySelectorAll('.ct-body__card')).map((el) => el.getBoundingClientRect());
    const back = document.querySelector('.ct-body__back')?.getBoundingClientRect();
    return { boxes, cards, backTop: back?.top ?? -1, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
  });
  const errors: string[] = [];
  if (geometry.cards.length === 0) errors.push('aucune carte');
  for (const card of geometry.cards) {
    if (card.left < 19.5) errors.push(`carte trop à gauche : ${card.left}`);
    if (card.right > PHONE.width - 19.5) errors.push(`carte déborde à droite : ${card.right}`);
  }
  for (const box of geometry.boxes) if (box.right > PHONE.width - 19.5 + 0.5) errors.push(`élément ${box.cls} dépasse : ${box.right}`);
  if (geometry.scrollWidth > geometry.clientWidth) errors.push(`défilement horizontal : ${geometry.scrollWidth} > ${geometry.clientWidth}`);
  if (geometry.backTop < 47) errors.push(`flèche dans la barre d'état : ${geometry.backTop}`);
  await captureApp(page, 'Profil-poids-geometrie');
  await context.close();
  if (errors.length > 0) throw new Error(errors.join(' ; '));
});

/**
 * FIX-0241 (D-268) : géométrie des écrans PC de 1 024 à 1 920 px. Pas de défilement horizontal, aucun texte écrasé en colonne
 * verticale (titre plus étroit que quatre caractères), aucun champ plus étroit que son contenu. Même page, fenêtre redimensionnée :
 * la disposition PC suit `useLayout()`. Non atteignables simplement dans le navigateur de test, donc non couverts ici : la séance en
 * cours et le Programme (il faut une routine et un cycle), Appareils et synchro (la ligne n'existe qu'avec une synchro configurée).
 */
const PC_WIDTHS = [1024, 1099, 1100, 1210, 1279, 1280, 1440, 1920] as const;
const openFirstExercise = async (page: Page): Promise<void> => {
  await goTraining('Bibliothèque')(page);
  await page.locator('.ct-training__row').first().click();
  await page.locator('.ct-sheet__title').waitFor();
  await settled(page);
};
const goPlusSync = async (page: Page): Promise<void> => {
  await goTab('Plus')(page);
  const sync = page.getByRole('button', { name: /^Appareils et synchro/ });
  if ((await sync.count()) > 0) await sync.first().click();
};
const GEOMETRY_SCREENS: ReadonlyArray<readonly [string, (page: Page) => Promise<void>]> = [
  ['Aujourd’hui', async () => undefined],
  ['Entraînement routines', goTraining()],
  ['Entraînement bibliothèque', goTraining('Bibliothèque')],
  ['Fiche d’exercice', openFirstExercise],
  ['Entraînement matériel', goTraining('Matériel')],
  ['Nutrition journal', goNutrition()],
  ['Nutrition dashboard', goNutrition('Bilan')],
  // PROG-0322 (D-1042) : Progrès en 4 onglets, Séances par défaut ; chaque onglet (et chaque sous-onglet de Corps) est contrôlé.
  ['Progrès Séances', goTab('Progrès')],
  ...(['Force', 'Récup'] as const).map((tab) => [`Progrès ${tab}`, goProgressTab(tab)] as const),
  ...(['Mesures', 'Santé', 'VISBODY', 'Photos'] as const).map((body) => [`Progrès Corps ${body}`, goProgressTab('Corps', body)] as const),
  ['Plus', goTab('Plus')],
  ['Plus › Appareils et synchro', goPlusSync],
  ['Profil et poids', goBody],
  ...ONBOARDING_STEPS.map((n, i) => [`Onboarding ${String(i + 1)} ${n}`, goOnboarding(i + 1)] as const),
];

interface GeometryProblem { readonly kind: string; readonly element: string; readonly detail: string }

async function geometryProblems(page: Page): Promise<GeometryProblem[]> {
  return page.evaluate(() => {
    const out: Array<{ kind: string; element: string; detail: string }> = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) out.push({ kind: 'défilement horizontal', element: 'document', detail: `${String(doc.scrollWidth)} > ${String(doc.clientWidth)}` });
    const name = (el: Element): string => `${el.tagName.toLowerCase()}${el.className.toString() ? `.${el.className.toString().trim().split(/\s+/).join('.')}` : ''}`;
    const visible = (el: Element): DOMRect | null => {
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return null; // masqué ou réservé aux lecteurs d'écran
      const style = getComputedStyle(el);
      return style.visibility === 'hidden' || style.display === 'none' ? null : r;
    };
    for (const el of Array.from(document.querySelectorAll('h1,h2,h3,h4,label,p,button,.ct-section-title'))) {
      const r = visible(el);
      if (r === null) continue;
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim();
      const text = el.matches('h1,h2,h3,h4,.ct-section-title') ? (el.textContent ?? '').trim() : own;
      const limit = el.matches('h1,h2,h3,h4,.ct-section-title') ? 48 : 40;
      if (text.length > 3 && r.width < limit) out.push({ kind: 'texte écrasé (colonne verticale)', element: name(el), detail: `« ${text.slice(0, 30)} » : ${String(Math.round(r.width))} px` });
    }
    for (const el of Array.from(document.querySelectorAll('input'))) {
      if (['checkbox', 'radio', 'hidden', 'range', 'file', 'button', 'submit'].includes(el.type)) continue;
      const r = visible(el);
      if (r === null) continue;
      if (r.width < 64) out.push({ kind: 'champ trop étroit', element: name(el), detail: `${String(Math.round(r.width))} px` });
      else if (el.scrollWidth > el.clientWidth + 1) out.push({ kind: 'champ plus étroit que son contenu', element: name(el), detail: `${String(el.scrollWidth)} > ${String(el.clientWidth)}` });
    }
    return out;
  });
}

for (const [screenName, prepare] of GEOMETRY_SCREENS) {
  test(`géométrie PC 1 024 à 1 920 px : ${screenName}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: PC_WIDTHS[0], height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'dark' });
    const page = await context.newPage();
    await page.clock.setFixedTime(SUNDAY);
    await openToday(page);
    await prepare(page);
    const errors: string[] = [];
    for (const width of PC_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForFunction((w) => window.innerWidth === w, width);
      await settled(page);
      for (const p of await geometryProblems(page)) errors.push(`[${screenName}] ${String(width)} px : ${p.kind} : ${p.element} (${p.detail})`);
    }
    await context.close();
    if (errors.length > 0) throw new Error(errors.join('\n'));
  });
}
