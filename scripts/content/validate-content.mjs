#!/usr/bin/env node
/* global process, console, URL */
// Validation du contenu embarqué de Spartiate (I1-01) : Node, aucune dépendance.
// Usage : node scripts/content/validate-content.mjs [dossier-content]   (défaut : content/)
// Sortie : lignes `::error::` et code 1 à la moindre erreur ; aucun avertissement toléré.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Minimum, pas un compte exact : le catalogue s'étend (CONTENT-02, D-83) ; les 150 exercices d'origine ne sont jamais retirés. */
export const EXPECTED_EXERCISES = 150;
/** 4 programmes de départ (schéma 1) et 6 programmes connus (schéma 2, PROG-0340, D-1049). */
export const EXPECTED_PROGRAMS = 10;

export const PATTERNS = ['push-horizontal', 'push-vertical', 'pull-horizontal', 'pull-vertical', 'hinge', 'squat', 'lunge', 'carry', 'core', 'isolation'];
export const KINDS = ['compound', 'isolation'];
export const METRICS = ['load-reps', 'bodyweight-reps', 'time', 'distance'];
export const GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs', 'forearms'];
export const PROFILE_KINDS = ['salle', 'maison', 'voyage'];
export const SPLITS = ['upper-lower', 'full-body', 'ppl'];
export const ROLES = ['primary', 'secondary'];
/** Périodisation commune de 5 semaines (PRD § 12.5, D-20). */
export const PERIODIZATION = [
  { week: 1, workingSets: 2, rirMin: 3, rirMax: 3, loadFactor: null },
  { week: 2, workingSets: 3, rirMin: 2, rirMax: 2, loadFactor: null },
  { week: 3, workingSets: 3, rirMin: 1, rirMax: 1, loadFactor: null },
  { week: 4, workingSets: 4, rirMin: 0, rirMax: 1, loadFactor: null },
  { week: 5, workingSets: 2, rirMin: 5, rirMax: null, loadFactor: 0.8 },
];

/** Médias d'exercice (I6-07, D-232, révisables par Ali) : plafond par fichier et budget du catalogue, en octets. */
export const MEDIA_MAX_BYTES = 153_600;
export const MEDIA_TOTAL_MAX_BYTES = 8_388_608;
/** Licences admises pour un média (D-233) : aucune licence NC ni ND, aucune licence floue. */
export const ALLOWED_MEDIA_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'PDM'];
/** Pictogrammes SVG des exercices sans photo (MEDIA-03, D-413) : plafond par fichier, en octets. */
export const PICTOGRAM_MAX_BYTES = 6_144;
export const MEDIA_EXTENSIONS = ['.png', '.jpg', '.webp'];
/** Sources vérifiées (D-231) : licence lue sur la page source, commit épinglé. Une nouvelle source entre ici, par une décision. */
export const MEDIA_SOURCES = {
  everkinetic: {
    title: 'Everkinetic',
    author: 'Everkinetic (Greg Priday et contributeurs)',
    repository: 'github.com/everkinetic/data',
    commit: '446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6',
    license: 'CC-BY-SA-4.0',
    licenseUri: 'creativecommons.org/licenses/by-sa/4.0',
    retrievedOn: '2026-11-13',
  },
  // MEDIA-02 (D-301, D-302) : même dépôt, même commit, même licence ; dessins de src/images-web, réduits (gris 8 bits, hauteur ≤ 640 px)
  // par scripts/content/png-reduce.mjs. Œuvre adaptée : reste sous CC BY-SA 4.0, la modification est signalée sous l'image.
  'everkinetic-web': {
    title: 'Everkinetic (images web, réduites)',
    author: 'Everkinetic (Greg Priday et contributeurs)',
    repository: 'github.com/everkinetic/data',
    commit: '446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6',
    license: 'CC-BY-SA-4.0',
    licenseUri: 'creativecommons.org/licenses/by-sa/4.0',
    retrievedOn: '2026-11-16',
    reduceMaxHeight: 640,
  },
};
// BL-010 (CONTENT-0293) : source à auteur par image, licence lue par image sur wger (API publique, CC BY-SA 4). Chaque image nomme son auteur
// (`media.author`, repris au registre) ; image adaptée (réduite, gris 8 bits), modification signalée sous l'image.
MEDIA_SOURCES.wger = {
  title: 'wger (images, réduites)',
  authorPerImage: true,
  repository: 'wger.de',
  license: 'CC-BY-SA-4.0',
  licenseUri: 'creativecommons.org/licenses/by-sa/4.0',
  retrievedOn: '2026-11-25',
  reduceMaxHeight: 640,
};
const NETWORK = /[a-z][a-z0-9+.-]*:\/\//i;

/** VIDEO-0340 (D-1130) : même règle que src/domain/training/videoLink.ts (https absolu, sans identifiant ni espace, ≤ 2 048 caractères). */
function isVideoUrl(v) {
  if (typeof v !== 'string' || v === '' || v !== v.trim() || v.length > 2048 || /\s/.test(v)) return false;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

/** Clé de comparaison des noms : sans accent ni casse, mots au singulier simple (CONTENT-0293, BL-128). */
const nameKey = (name) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .map((w) => (w.length > 3 && /[sx]$/.test(w) && !/(?:ss|us)$/.test(w) ? w.slice(0, -1) : w)).join(' ');
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isInt = (v) => Number.isInteger(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Un exercice est compatible si chaque groupe d'alternatives contient au moins un équipement disponible. */
export function isExerciseCompatible(exercise, available) {
  return exercise.equipmentGroups.every((group) => group.some((id) => available.has(id)));
}

// --- Schéma 2 des programmes (PROG-0340, ADR 0021, D-1120) ---------------------------------------------------------------------------
/** Méthodes de progression du schéma 2 ; même liste que `PROGRAM_METHODS` de src/domain/training/programMethods.ts. */
export const PROGRAM_METHODS = ['double-progression', 'wendler-531', 'linear', 'gzclp', 'nsuns'];
/** Prescriptions de ligne permises par méthode. */
export const METHOD_LINES = {
  'double-progression': ['double-progression'],
  'wendler-531': ['wendler-main', 'wendler-supplemental', 'double-progression'],
  linear: ['linear', 'double-progression'],
  gzclp: ['gzclp'],
  nsuns: ['percent-sets', 'double-progression'],
};
export const GZCLP_TIERS = ['T1', 'T2', 'T3'];
const isShare = (v) => isNum(v) && v > 0 && v <= 1;
const isPositive = (v) => isNum(v) && v > 0;
const isPercentSet = (s) => isObj(s) && isShare(s.percent) && isInt(s.reps) && s.reps >= 1 && typeof s.amrap === 'boolean';
const isStages = (v) => Array.isArray(v) && v.length > 0 && v.every((s) => isObj(s) && isInt(s.sets) && s.sets >= 1 && isInt(s.reps) && s.reps >= 1);

/** Bloc `progression` d'un programme au schéma 2 ; rend la méthode, ou null si elle est inconnue. */
function validateProgression(p, w, err) {
  if (!isObj(p)) { err(w, 'progression : objet attendu'); return null; }
  if (!PROGRAM_METHODS.includes(p.method)) { err(w, `méthode de progression inconnue : ${String(p.method)}`); return null; }
  if (p.method === 'wendler-531' || p.method === 'nsuns') {
    if (!isShare(p.trainingMaxShare)) err(w, 'progression.trainingMaxShare : nombre dans ]0, 1] attendu');
  }
  if (p.method === 'wendler-531') {
    if (!Array.isArray(p.weeks) || p.weeks.length !== 4 || !p.weeks.every((wk) => Array.isArray(wk) && wk.length === 3)) {
      err(w, 'progression.weeks : 4 semaines de 3 séries attendues');
    } else {
      p.weeks.forEach((wk, k) => {
        wk.forEach((s, j) => { if (!isPercentSet(s)) err(w, `progression.weeks semaine ${k + 1} série ${j + 1} : pourcentage dans ]0, 1] et reps entières ≥ 1 attendus`); });
        const amraps = wk.map((s) => isObj(s) && s.amrap === true);
        if (k === 3 && amraps.some(Boolean)) err(w, 'progression.weeks semaine 4 : aucune AMRAP attendue (décharge)');
        if (k < 3 && !(amraps[2] && !amraps[0] && !amraps[1])) err(w, `progression.weeks semaine ${k + 1} : AMRAP attendue sur la dernière série seulement`);
      });
    }
  }
  if (p.method === 'linear') {
    if (!(isInt(p.failuresBeforeDeload) && p.failuresBeforeDeload >= 1)) err(w, 'progression.failuresBeforeDeload : entier ≥ 1 attendu');
    if (!(isNum(p.deloadFactor) && p.deloadFactor > 0 && p.deloadFactor < 1)) err(w, 'progression.deloadFactor : nombre dans ]0, 1[ attendu');
  }
  if (p.method === 'gzclp') {
    const t = p.tiers;
    if (!isObj(t)) err(w, 'progression.tiers : objet { T1, T2, T3 } attendu');
    else {
      for (const tier of GZCLP_TIERS) {
        if (!isObj(t[tier]) || !isStages(t[tier].stages)) err(w, `progression.tiers.${tier}.stages : paliers { sets, reps } entiers attendus`);
        if (isObj(t[tier]) && typeof t[tier].amrapLastSet !== 'boolean') err(w, `progression.tiers.${tier}.amrapLastSet : booléen attendu`);
        // Reprise publiée après le dernier palier (Q-PROG-5 B, D-1227) : T1 et T2 seulement.
        const r = isObj(t[tier]) ? t[tier].onLastStageFailure : undefined;
        if (tier === 'T3') { if (r !== undefined) err(w, 'progression.tiers.T3.onLastStageFailure non attendu (T3 reste au même palier)'); continue; }
        const ok = isObj(r) && ((r.kind === 'retest-5rm' && isShare(r.restartShare)) || (r.kind === 'restart-heavier' && isNum(r.overLastFirstStageKg) && r.overLastFirstStageKg > 0));
        if (!ok) err(w, `progression.tiers.${tier}.onLastStageFailure : { kind: 'retest-5rm', restartShare } ou { kind: 'restart-heavier', overLastFirstStageKg } attendu`);
      }
      if (isObj(t.T3) && !(isInt(t.T3.increaseAtReps) && t.T3.increaseAtReps >= 1)) err(w, 'progression.tiers.T3.increaseAtReps : entier ≥ 1 attendu');
    }
  }
  return p.method;
}

/** Règles entre lignes d'un programme au schéma 2 (mouvements à TM, séries de progression, paliers). */
function validateMethodLines(method, p, lines, err) {
  if (method === 'wendler-531') {
    const mains = new Set(lines.filter((l) => l.pres.kind === 'wendler-main').map((l) => l.line.exerciseId));
    for (const { ew, line, pres } of lines) {
      if (pres.kind === 'wendler-main' && line.sets !== 3) err(ew, 'mouvement principal 5/3/1 : 3 séries attendues (semaines du cycle)');
      if (pres.kind === 'wendler-main' && !isPositive(pres.cycleIncrementKg)) err(ew, 'cycleIncrementKg : nombre > 0 attendu (hausse de la TM par cycle, Q-PROG-2)');
      if (pres.kind === 'wendler-supplemental') {
        if (!mains.has(pres.tmOf)) err(ew, `tmOf : ${String(pres.tmOf)} n’est pas un mouvement principal du programme`);
        if (!isShare(pres.percentOfTm)) err(ew, 'percentOfTm : nombre dans ]0, 1] attendu');
        if (line.repMin !== line.repMax) err(ew, 'série complémentaire : repMin = repMax attendu');
      }
    }
  }
  if (method === 'linear') {
    for (const { ew, line, pres } of lines) {
      if (pres.kind !== 'linear') continue;
      if (line.repMin !== line.repMax) err(ew, 'ligne linéaire : repMin = repMax attendu');
      if (typeof pres.amrapLastSet !== 'boolean') err(ew, 'amrapLastSet : booléen attendu');
      if (!isPositive(pres.incrementKg)) err(ew, 'incrementKg : nombre > 0 attendu (hausse par séance réussie, Q-PROG-2)');
    }
  }
  if (method === 'gzclp') {
    for (const { ew, line, pres } of lines) {
      if (!GZCLP_TIERS.includes(pres.tier)) { err(ew, `niveau GZCLP inconnu : ${String(pres.tier)}`); continue; }
      const first = isObj(p.tiers) && isObj(p.tiers[pres.tier]) && Array.isArray(p.tiers[pres.tier].stages) ? p.tiers[pres.tier].stages[0] : null;
      if (isObj(first) && !(line.sets === first.sets && line.repMin === first.reps && line.repMax === first.reps)) {
        err(ew, `ligne ${pres.tier} : palier 1 attendu (${first.sets} × ${first.reps})`);
      }
      // T1 et T2 : incrément publié par mouvement ; T3 : plus petit cran du matériel (null).
      if (pres.tier === 'T3' && pres.incrementKg !== null) err(ew, 'ligne T3 : incrementKg doit valoir null (plus petit cran du matériel)');
      if (pres.tier !== 'T3' && !isPositive(pres.incrementKg)) err(ew, `ligne ${pres.tier} : incrementKg : nombre > 0 attendu (Q-PROG-2)`);
    }
  }
  if (method === 'nsuns') {
    const percentLines = lines.filter((l) => l.pres.kind === 'percent-sets');
    const tmLifts = new Set(percentLines.filter((l) => l.pres.tmOf === l.line.exerciseId).map((l) => l.line.exerciseId));
    const progressionCount = new Map([...tmLifts].map((id) => [id, 0]));
    for (const { ew, line, pres } of percentLines) {
      const scheme = Array.isArray(pres.sets) ? pres.sets : [];
      if (scheme.length === 0) err(ew, 'prescription.sets : séries { percent, reps, amrap } attendues');
      scheme.forEach((s, j) => { if (!isPercentSet(s)) err(ew, `prescription série ${j + 1} : pourcentage dans ]0, 1] et reps entières ≥ 1 attendus`); });
      if (line.sets !== scheme.length) err(ew, `sets doit égaler le nombre de séries de la prescription (${scheme.length})`);
      const reps = scheme.filter(isPercentSet).map((s) => s.reps);
      if (reps.length > 0 && (line.repMin !== Math.min(...reps) || line.repMax !== Math.max(...reps))) {
        err(ew, `repMin / repMax doivent valoir le minimum et le maximum des reps de la prescription (${Math.min(...reps)}–${Math.max(...reps)})`);
      }
      if (!tmLifts.has(pres.tmOf)) err(ew, `tmOf : ${String(pres.tmOf)} n’a pas de TM dans le programme`);
      if (pres.progressionSet !== null && pres.progressionSet !== undefined) {
        if (pres.tmOf !== line.exerciseId) err(ew, 'progressionSet permis seulement sur le mouvement qui porte sa TM');
        else if (!(isInt(pres.progressionSet) && pres.progressionSet >= 1 && scheme[pres.progressionSet - 1]?.amrap === true)) err(ew, 'progressionSet : série AMRAP attendue (rang compté à partir de 1)');
        else progressionCount.set(line.exerciseId, (progressionCount.get(line.exerciseId) ?? 0) + 1);
        const table = pres.amrapTable;
        if (!(Array.isArray(table) && table.length > 0 && table.every((t) => isObj(t) && isInt(t.minReps) && t.minReps >= 0 && isNum(t.incrementKg) && t.incrementKg >= 0))) {
          err(ew, 'amrapTable : tranches { minReps, incrementKg } attendues sur la série de progression (Q-PROG-3)');
        }
      } else if (pres.amrapTable !== undefined) {
        err(ew, 'amrapTable permis seulement avec progressionSet');
      }
    }
    for (const [id, n] of progressionCount) if (n !== 1) err(lines[0]?.ew.replace(/ jour .*$/, '') ?? 'programs/', `${id} : une série de progression attendue, ${n} trouvée${n > 1 ? 's' : ''}`);
  }
}

/**
 * Valide un ensemble de contenu déjà chargé.
 * @param {{muscles:any, equipment:any, exercises:any, programs:Array<{file:string,data:any}>, profiles:any}} c
 * @param {{expectedExercises?:number|null, expectedPrograms?:number|null, mediaDir?:string|null}} [opts]
 * @returns {{errors:string[], stats:object}}
 */
export function validateContent(c, opts = {}) {
  const expectedExercises = opts.expectedExercises === undefined ? EXPECTED_EXERCISES : opts.expectedExercises;
  const expectedPrograms = opts.expectedPrograms === undefined ? EXPECTED_PROGRAMS : opts.expectedPrograms;
  const errors = [];
  const err = (where, msg) => errors.push(`${where} : ${msg}`);

  // --- muscles.json ---
  const muscleIds = new Set();
  if (!isObj(c.muscles) || c.muscles.schemaVersion !== 1 || !Array.isArray(c.muscles.muscles)) {
    err('muscles.json', 'forme attendue { schemaVersion: 1, muscles: [] }');
  } else {
    c.muscles.muscles.forEach((m, i) => {
      const w = `muscles.json[${i}]`;
      if (!isObj(m)) return err(w, 'objet attendu');
      if (!isStr(m.id) || !KEBAB.test(m.id)) err(w, 'champ manquant ou invalide : id');
      else if (muscleIds.has(m.id)) err(w, `identifiant dupliqué : ${m.id}`);
      else muscleIds.add(m.id);
      if (!isStr(m.nameFr)) err(w, 'champ manquant : nameFr');
      if (!isStr(m.group)) err(w, 'champ manquant : group');
    });
  }

  // --- equipment.json ---
  const equipmentIds = new Set();
  if (!isObj(c.equipment) || c.equipment.schemaVersion !== 1 || !Array.isArray(c.equipment.equipment)) {
    err('equipment.json', 'forme attendue { schemaVersion: 1, equipment: [] }');
  } else {
    c.equipment.equipment.forEach((e, i) => {
      const w = `equipment.json[${i}]`;
      if (!isObj(e)) return err(w, 'objet attendu');
      if (!isStr(e.id) || !KEBAB.test(e.id)) err(w, 'champ manquant ou invalide : id');
      else if (equipmentIds.has(e.id)) err(w, `identifiant dupliqué : ${e.id}`);
      else equipmentIds.add(e.id);
      if (!isStr(e.nameFr)) err(w, 'champ manquant : nameFr');
      if (!isStr(e.family)) err(w, 'champ manquant : family');
    });
  }

  // --- exercises.json ---
  const exercisesById = new Map();
  const mediaFiles = [];
  const list = isObj(c.exercises) && c.exercises.schemaVersion === 1 && Array.isArray(c.exercises.exercises) ? c.exercises.exercises : null;
  if (!list) {
    err('exercises.json', 'forme attendue { schemaVersion: 1, exercises: [] }');
  } else {
    if (expectedExercises !== null && list.length < expectedExercises) {
      err('exercises.json', `au moins ${expectedExercises} exercices attendus, ${list.length} trouvés`);
    }
    list.forEach((x, i) => {
      const w = `exercises.json[${i}]${isObj(x) && typeof x.id === 'string' ? ` (${x.id})` : ''}`;
      if (!isObj(x)) return err(w, 'objet attendu');
      if (!isStr(x.id) || !KEBAB.test(x.id)) err(w, 'champ manquant ou invalide : id (kebab-case)');
      else if (exercisesById.has(x.id)) err(w, `identifiant dupliqué : ${x.id}`);
      else exercisesById.set(x.id, x);
      if (!isStr(x.nameFr)) err(w, 'champ manquant : nameFr');
      if (!GROUPS.includes(x.group)) err(w, `group hors liste : ${String(x.group)}`);
      if (!Array.isArray(x.aliasesEn) || !x.aliasesEn.every(isStr)) err(w, 'aliasesEn : tableau de chaînes attendu');
      if (!PATTERNS.includes(x.pattern)) err(w, `pattern hors liste : ${String(x.pattern)}`);
      if (!KINDS.includes(x.kind)) err(w, `kind hors liste : ${String(x.kind)}`);
      if (!METRICS.includes(x.metric)) err(w, `metric hors liste : ${String(x.metric)}`);
      if (typeof x.unilateral !== 'boolean') err(w, 'unilateral : booléen attendu');
      if (!(x.bodyweightFraction === null || (isNum(x.bodyweightFraction) && x.bodyweightFraction > 0 && x.bodyweightFraction <= 1))) {
        err(w, 'bodyweightFraction : nombre dans ]0, 1] ou null');
      }
      if (x.schemaVersion !== 1) err(w, 'schemaVersion doit valoir 1');
      if (!(x.strengthStandardKey === null || isStr(x.strengthStandardKey))) err(w, 'strengthStandardKey : chaîne ou null');

      // muscles
      if (!Array.isArray(x.muscles) || x.muscles.length === 0) err(w, 'muscles : tableau non vide attendu');
      else {
        const seen = new Set();
        let primarySum = 0;
        for (const m of x.muscles) {
          if (!isObj(m) || !isStr(m.id)) { err(w, 'muscle mal formé'); continue; }
          if (!muscleIds.has(m.id)) err(w, `muscle inconnu : ${m.id}`);
          if (seen.has(m.id)) err(w, `muscle dupliqué : ${m.id}`);
          seen.add(m.id);
          if (!isNum(m.weight) || m.weight <= 0 || m.weight > 1) err(w, `poids de muscle hors ]0, 1] : ${m.id}`);
          if (!ROLES.includes(m.role)) err(w, `rôle de muscle hors liste : ${m.id}`);
          if (m.role === 'primary' && isNum(m.weight)) primarySum += m.weight;
        }
        if (primarySum < 1) err(w, `somme des poids des muscles principaux < 1 (${primarySum})`);
      }

      // matériel
      if (!Array.isArray(x.equipment) || x.equipment.length === 0) err(w, 'equipment : tableau non vide attendu');
      else for (const e of x.equipment) if (!equipmentIds.has(e)) err(w, `matériel inconnu : ${String(e)}`);
      if (!Array.isArray(x.equipmentGroups) || !x.equipmentGroups.every((g) => Array.isArray(g) && g.length > 0)) {
        err(w, 'equipmentGroups : tableau de groupes non vides attendu');
      } else if (Array.isArray(x.equipment)) {
        for (const g of x.equipmentGroups) for (const e of g) if (!x.equipment.includes(e)) err(w, `equipmentGroups : ${String(e)} absent de equipment`);
      }

      // volume par défaut selon la métrique
      const range = x.defaultRepRange;
      if (x.metric === 'load-reps' || x.metric === 'bodyweight-reps') {
        if (!(Array.isArray(range) && range.length === 2 && isInt(range[0]) && isInt(range[1]) && range[0] >= 1 && range[0] <= range[1])) {
          err(w, 'defaultRepRange : [min, max] entiers avec 1 <= min <= max attendu');
        }
        if (x.defaultDurationSec !== null || x.defaultDistanceM !== null) err(w, 'defaultDurationSec et defaultDistanceM doivent être null pour une métrique en répétitions');
      } else if (x.metric === 'time') {
        if (range !== null) err(w, 'defaultRepRange doit être null pour la métrique time');
        if (!(isInt(x.defaultDurationSec) && x.defaultDurationSec > 0)) err(w, 'defaultDurationSec : entier > 0 attendu pour la métrique time');
        if (x.defaultDistanceM !== null) err(w, 'defaultDistanceM doit être null pour la métrique time');
      } else if (x.metric === 'distance') {
        if (range !== null) err(w, 'defaultRepRange doit être null pour la métrique distance');
        if (!(isInt(x.defaultDistanceM) && x.defaultDistanceM > 0)) err(w, 'defaultDistanceM : entier > 0 attendu pour la métrique distance');
        if (x.defaultDurationSec !== null) err(w, 'defaultDurationSec doit être null pour la métrique distance');
      }
      if (!(isInt(x.defaultRestSec) && x.defaultRestSec >= 0 && x.defaultRestSec <= 600)) err(w, 'defaultRestSec : entier entre 0 et 600 attendu');

      // instructions
      const ins = x.instructions;
      if (!isObj(ins)) err(w, 'instructions : objet attendu');
      else {
        if (!isStr(ins.setup)) err(w, 'instructions.setup vide ou manquant');
        if (!isStr(ins.execution)) err(w, 'instructions.execution vide ou manquant');
        if (!Array.isArray(ins.mistakes) || ins.mistakes.length !== 3 || !ins.mistakes.every(isStr)) err(w, 'instructions.mistakes : exactement 3 textes non vides attendus');
      }

      // VIDEO-0340 (D-1130) : lien vidéo externe facultatif, ouvert dans le navigateur du système ; jamais un fichier du paquet (media.video).
      if (x.videoUrl !== undefined && x.videoUrl !== null && !isVideoUrl(x.videoUrl)) err(w, 'videoUrl : null ou adresse https attendue');

      // média : licence et source obligatoires pour tout média (H-9, D-71)
      const media = x.media;
      if (!isObj(media) || !Array.isArray(media.images) || !(media.video === null || isStr(media.video))) {
        err(w, 'media : { images: [], video: null|chaîne, license, source } attendu');
      } else {
        const hasMedia = media.images.length > 0 || media.video !== null;
        if (hasMedia && (!isStr(media.license) || !isStr(media.source))) err(w, 'média sans licence ou sans source (H-9)');
        if (!hasMedia && (media.license !== null || media.source !== null)) err(w, 'licence ou source renseignée sans média');
        const files = [...media.images, ...(media.video ? [media.video] : [])];
        if (hasMedia) {
          // I6-07 (D-231 à D-233) : un média, licence de la liste blanche, source vérifiée, aucune adresse réseau.
          if (files.length > 1) err(w, 'un seul média par exercice');
          if (isStr(media.license) && !ALLOWED_MEDIA_LICENSES.includes(media.license)) err(w, `licence de média non autorisée : ${media.license}`);
          if ([media.license, media.source, ...files].some((v) => typeof v === 'string' && NETWORK.test(v))) err(w, 'adresse réseau interdite dans le média');
          const sourceId = isStr(media.source) ? media.source.split(':')[0] : '';
          const source = Object.hasOwn(MEDIA_SOURCES, sourceId) ? MEDIA_SOURCES[sourceId] : null;
          if (!source) err(w, `source de média inconnue : ${String(media.source)}`);
          else if (media.license !== source.license) err(w, `licence différente de la source ${sourceId} : ${String(media.license)}`);
          if (source?.authorPerImage === true && !isStr(media.author)) err(w, `auteur de l’image obligatoire (source ${sourceId})`);
          if (source && source.authorPerImage !== true && media.author !== undefined && media.author !== null) err(w, `auteur de l’image non attendu (source ${sourceId} à auteur unique)`);
          for (const f of files) {
            if (!isStr(f) || !MEDIA_EXTENSIONS.some((ext) => f.endsWith(ext)) || f.includes('/') || f.includes('\\')) err(w, `format de média non admis : ${String(f)}`);
            else mediaFiles.push({ where: w, file: f, exerciseId: x.id, source: media.source, author: media.author ?? null });
          }
        }
        if (hasMedia && opts.mediaDir) {
          for (const f of files) {
            if (!existsSync(join(opts.mediaDir, f))) err(w, `fichier média introuvable : ${f}`);
          }
        }
      }
    });
    if (opts.mediaDir) validateMediaFiles(mediaFiles, c.mediaRegistry, opts, err);
    if (Array.isArray(c.pictograms)) validatePictograms(c.pictograms, list, err);

    // liens internes : alternatives
    for (const x of list) {
      if (!isObj(x) || !isStr(x.id)) continue;
      const w = `exercises.json (${x.id})`;
      if (!Array.isArray(x.alternatives) || x.alternatives.length !== 2 || !x.alternatives.every(isStr)) {
        err(w, 'alternatives : exactement 2 identifiants attendus');
        continue;
      }
      for (const a of x.alternatives) {
        if (a === x.id) err(w, 'alternative identique à l’exercice');
        else if (!exercisesById.has(a)) err(w, `alternative inconnue : ${a}`);
      }
    }
    const byName = new Map();
    for (const x of list) {
      if (!isObj(x) || !isStr(x.nameFr) || !isStr(x.id)) continue;
      const key = nameKey(x.nameFr);
      const first = byName.get(key);
      if (first === undefined) byName.set(key, x.id);
      else err(`exercises.json (${x.id})`, `nom proche de celui de ${first} : ${x.id} (« ${x.nameFr} »)`);
    }
  }

  // --- profils de matériel ---
  const profilesById = new Map();
  const p = c.profiles;
  if (!isObj(p) || p.schemaVersion !== 1 || !Array.isArray(p.profiles) || !isStr(p.defaultProfileId)) {
    err('equipment-profiles/profiles.json', 'forme attendue { schemaVersion: 1, defaultProfileId, profiles: [] }');
  } else {
    p.profiles.forEach((pr, i) => {
      const w = `profiles.json[${i}]${isObj(pr) && typeof pr.id === 'string' ? ` (${pr.id})` : ''}`;
      if (!isObj(pr)) return err(w, 'objet attendu');
      if (!isStr(pr.id) || !KEBAB.test(pr.id)) err(w, 'champ manquant ou invalide : id');
      else if (profilesById.has(pr.id)) err(w, `identifiant dupliqué : ${pr.id}`);
      else profilesById.set(pr.id, pr);
      if (!isStr(pr.name)) err(w, 'champ manquant : name');
      if (!PROFILE_KINDS.includes(pr.kind)) err(w, `kind hors liste : ${String(pr.kind)}`);
      if (typeof pr.isPreset !== 'boolean') err(w, 'isPreset : booléen attendu');
      if (pr.schemaVersion !== 1) err(w, 'schemaVersion doit valoir 1');
      if (!isObj(pr.inventory)) err(w, 'inventory : objet attendu');
      if (!isObj(pr.increments) || !Object.values(pr.increments).every((v) => v === null || isNum(v))) err(w, 'increments : objet de nombres ou null attendu');
      for (const field of ['equipment', 'forced', 'forbidden']) {
        if (!Array.isArray(pr[field])) err(w, `${field} : tableau attendu`);
        else for (const e of pr[field]) if (!equipmentIds.has(e)) err(w, `matériel inconnu dans ${field} : ${String(e)}`);
      }
    });
    if (!profilesById.has(p.defaultProfileId)) err('equipment-profiles/profiles.json', `profil par défaut inconnu : ${p.defaultProfileId}`);
  }

  // --- programmes ---
  const programIds = new Set();
  if (expectedPrograms !== null && c.programs.length !== expectedPrograms) {
    err('programs/', `${expectedPrograms} programmes attendus, ${c.programs.length} trouvés`);
  }
  for (const { file, data: g } of c.programs) {
    const w = `programs/${file}`;
    if (!isObj(g)) { err(w, 'objet attendu'); continue; }
    if (!isStr(g.id) || !KEBAB.test(g.id)) err(w, 'champ manquant ou invalide : id');
    else if (programIds.has(g.id)) err(w, `identifiant de programme dupliqué : ${g.id}`);
    else programIds.add(g.id);
    if (g.schemaVersion !== 1 && g.schemaVersion !== 2) { err(w, 'schemaVersion doit valoir 1 ou 2'); continue; }
    // Schéma 2 (PROG-0340, ADR 0021, D-1120) : additif ; méthode de progression et prescription par ligne.
    const v2 = g.schemaVersion === 2;
    const method = v2 ? validateProgression(g.progression, w, err) : 'double-progression';
    if (!isStr(g.name)) err(w, 'champ manquant : name');
    if (g.mode !== 'Programme') err(w, 'mode doit valoir "Programme"');
    if (!SPLITS.includes(g.split)) err(w, `split hors liste : ${String(g.split)}`);
    if (!isStr(g.audienceFr)) err(w, 'champ manquant : audienceFr');

    // Schéma 2 : la double progression peut aussi tourner en séries fixes, sans périodisation (PHUL publié, D-1292).
    const fixedSets = v2 && method === 'double-progression' && g.mesocycleWeeks === null && (g.periodization === null || g.periodization === undefined);
    if (method === 'double-progression' && !fixedSets) {
      if (g.mesocycleWeeks !== 5) err(w, 'mesocycleWeeks doit valoir 5');
      // périodisation commune (D-20)
      const per = g.periodization;
      if (!Array.isArray(per) || per.length !== PERIODIZATION.length) err(w, 'periodization : 5 semaines attendues');
      else {
        PERIODIZATION.forEach((ref, k) => {
          const got = per[k];
          const same = isObj(got) && ['week', 'workingSets', 'rirMin', 'rirMax', 'loadFactor'].every((f) => got[f] === ref[f]) && isStr(got.note);
          if (!same) err(w, `periodization semaine ${ref.week} non conforme à D-20`);
        });
      }
    } else if (method !== null) {
      const weeks = method === 'wendler-531' ? 4 : null;
      if (g.mesocycleWeeks !== weeks) err(w, `mesocycleWeeks doit valoir ${weeks} pour la méthode ${method}`);
      if (g.periodization !== null && g.periodization !== undefined) err(w, `periodization doit être null pour la méthode ${method}`);
    }

    // profils compatibles
    const compat = Array.isArray(g.compatibleProfileIds) && g.compatibleProfileIds.length > 0 ? g.compatibleProfileIds : null;
    if (!compat) err(w, 'compatibleProfileIds : tableau non vide attendu');
    const profiles = (compat ?? []).map((id) => {
      const pr = profilesById.get(id);
      if (!pr) err(w, `profil de matériel inconnu : ${id}`);
      return pr;
    }).filter(Boolean);

    // jours
    if (!Array.isArray(g.days) || g.days.length === 0) { err(w, 'days : tableau non vide attendu'); continue; }
    /** Lignes de schéma 2, relues après les jours (liens entre lignes : TM, série de progression). */
    const v2Lines = [];
    g.days.forEach((d, di) => {
      const dw = `${w} jour ${di + 1}`;
      if (!isObj(d)) return err(dw, 'objet attendu');
      if (d.dayOrder !== di + 1) err(dw, `dayOrder attendu ${di + 1}`);
      if (!isStr(d.name)) err(dw, 'champ manquant : name');
      if (!(isInt(d.weekday) && d.weekday >= 1 && d.weekday <= 7)) err(dw, 'weekday : entier 1 à 7 attendu');
      if (!Array.isArray(d.exercises) || d.exercises.length === 0) return err(dw, 'exercises : tableau non vide attendu');
      const seenInDay = new Set();
      d.exercises.forEach((e, ei) => {
        const ew = `${dw} exercice ${ei + 1}`;
        if (!isObj(e)) return err(ew, 'objet attendu');
        if (e.position !== ei + 1) err(ew, `position attendue ${ei + 1}`);
        const pres = v2 ? e.prescription : null;
        if (v2 && !isObj(pres)) err(ew, 'prescription manquante');
        else if (v2 && method !== null && !(METHOD_LINES[method] ?? []).includes(pres.kind)) err(ew, `prescription ${String(pres.kind)} non permise par la méthode ${method}`);
        const ex = exercisesById.get(e.exerciseId);
        if (!ex) err(ew, `exercice inconnu : ${String(e.exerciseId)}`);
        else {
          // Un mouvement principal du 5/3/1 suivi de sa série complémentaire (Boring But Big) : seul doublon permis dans un jour.
          const supplemental = isObj(pres) && pres.kind === 'wendler-supplemental' && pres.tmOf === e.exerciseId;
          if (seenInDay.has(e.exerciseId) && !supplemental) err(ew, `exercice répété dans le jour : ${e.exerciseId}`);
          seenInDay.add(e.exerciseId);
          for (const pr of profiles) {
            if (Array.isArray(ex.equipmentGroups) && Array.isArray(pr.equipment) && !isExerciseCompatible(ex, new Set(pr.equipment))) {
              err(ew, `${e.exerciseId} incompatible avec le profil ${pr.id}`);
            }
          }
        }
        const maxSets = isObj(pres) && pres.kind === 'percent-sets' ? 10 : 8;
        if (!(isInt(e.sets) && e.sets >= 1 && e.sets <= maxSets)) err(ew, `sets : entier 1 à ${maxSets} attendu`);
        if (!(isInt(e.restSec) && e.restSec >= 0 && e.restSec <= 600)) err(ew, 'restSec : entier 0 à 600 attendu');
        if (e.rir !== null) err(ew, 'rir doit être null (porté par la périodisation)');
        if (ex && (ex.metric === 'time')) {
          if (!(isInt(e.durationSec) && e.durationSec > 0) || e.repMin !== null || e.repMax !== null) err(ew, 'exercice au temps : durationSec entier > 0 et repMin / repMax null attendus');
        } else if (ex && ex.metric === 'distance') {
          if (!(isInt(e.distanceM) && e.distanceM > 0) || e.repMin !== null || e.repMax !== null) err(ew, 'exercice à la distance : distanceM entier > 0 et repMin / repMax null attendus');
        } else if (ex) {
          if (!(isInt(e.repMin) && isInt(e.repMax) && e.repMin >= 1 && e.repMin <= e.repMax)) err(ew, 'repMin / repMax : entiers avec 1 <= repMin <= repMax attendus');
        }
        if (v2 && isObj(pres)) {
          if (pres.kind !== 'double-progression' && ex && ex.metric !== 'load-reps') err(ew, `prescription ${String(pres.kind)} : exercice à charge (load-reps) attendu`);
          if (pres.kind === 'double-progression' && pres.incrementKg !== undefined && !(isNum(pres.incrementKg) && pres.incrementKg > 0)) err(ew, 'double progression : incrementKg : nombre > 0 attendu s’il est donné (sinon le cran du matériel)');
          v2Lines.push({ ew, line: e, pres });
        }
      });
    });
    if (v2 && method !== null) validateMethodLines(method, g.progression, v2Lines, err);
  }

  // --- strength/standards.json (STR-0300, D-740 : mouvements de référence du Strength Score maison) et clés `strengthStandardKey` ---
  validateStrength(c.strength ?? null, exercisesById, err);

  return {
    errors,
    stats: {
      muscles: muscleIds.size,
      equipment: equipmentIds.size,
      exercises: exercisesById.size,
      programs: programIds.size,
      profiles: profilesById.size,
    },
  };
}

/**
 * Fichiers des médias (I6-07) : chaque fichier référencé est au registre de provenance (`media/sources.json` : exercice, source, chemin
 * d'origine, taille, SHA-256) et lui correspond octet pour octet ; plafond par fichier, budget du catalogue, aucun fichier orphelin, aucune
 * adresse réseau dans le registre.
 */
function validateMediaFiles(mediaFiles, registry, opts, err) {
  const dir = opts.mediaDir;
  const where = 'exercises/media';
  const maxTotal = opts.mediaTotalMaxBytes ?? MEDIA_TOTAL_MAX_BYTES;
  const present = existsSync(dir) ? readdirSync(dir).filter((f) => f !== 'sources.json') : [];
  if (mediaFiles.length === 0 && present.length === 0) return;
  const entries = isObj(registry) && registry.schemaVersion === 1 && Array.isArray(registry.files) ? registry.files : null;
  if (!entries) {
    err(`${where}/sources.json`, 'registre de provenance manquant ou mal formé { schemaVersion: 1, files: [] }');
    return;
  }
  if (NETWORK.test(JSON.stringify(registry))) err(`${where}/sources.json`, 'adresse réseau interdite dans le registre');
  const byFile = new Map(entries.filter(isObj).map((e) => [e.file, e]));
  const referenced = new Set();
  let total = 0;
  for (const m of mediaFiles) {
    referenced.add(m.file);
    const path = join(dir, m.file);
    if (!existsSync(path)) continue; // déjà signalé : fichier média introuvable
    const bytes = readFileSync(path);
    total += bytes.length;
    if (bytes.length > MEDIA_MAX_BYTES) err(m.where, `média trop lourd : ${m.file} (${bytes.length} octets > ${MEDIA_MAX_BYTES})`);
    const entry = byFile.get(m.file);
    if (!entry) {
      err(m.where, `absent du registre de provenance : ${m.file}`);
      continue;
    }
    if (entry.exerciseId !== m.exerciseId || `${entry.source}:${entry.originPath}` !== m.source) err(m.where, `registre incohérent (exercice ou source) : ${m.file}`);
    if (entry.bytes !== bytes.length || entry.sha256 !== createHash('sha256').update(bytes).digest('hex')) err(m.where, `empreinte ou taille différente du registre : ${m.file}`);
    if (Object.hasOwn(MEDIA_SOURCES, entry.source) && MEDIA_SOURCES[entry.source].authorPerImage === true && entry.author !== m.author) err(m.where, `auteur de l’image différent du registre : ${m.file}`);
    if (Object.hasOwn(MEDIA_SOURCES, entry.source) && MEDIA_SOURCES[entry.source].authorPerImage !== true && Object.hasOwn(entry, 'author')) err(m.where, `auteur de l’image au registre pour une source à auteur unique : ${m.file}`);
    validateReduction(entry, bytes, m, err);
  }
  if (total > maxTotal) err(where, `budget total des médias dépassé : ${total} octets > ${maxTotal}`);
  for (const f of present) if (!referenced.has(f)) err(where, `média orphelin : ${f}`);
  for (const e of entries) if (isObj(e) && !referenced.has(e.file)) err(`${where}/sources.json`, `entrée sans média référencé : ${String(e.file)}`);
}

/** Valeurs de couleur admises dans un SVG embarqué : aucune couleur en dur, seulement l'encre courante et les variables de la charte. */
const SVG_PAINT_OK = /^(none|currentColor|var\(--ct-[a-z0-9-]+\))$/;

/** Revue à froid de MEDIA-03 : liste BLANCHE (le SVG est inséré tel quel dans la page), la liste noire ci-dessous ne reste qu'en appoint. */
const SVG_ELEMENTS = new Set(['svg', 'g', 'path', 'circle', 'line', 'ellipse', 'rect', 'polyline']);
const SVG_ATTRIBUTES = new Set(['viewBox', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'opacity', 'fill', 'stroke', 'class', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'fill-opacity']);
const SVG_NS = 'http://www.w3.org/2000/svg';
/** SHELL-0294d (BL-144, D-611) : seule classe admise (accent bronze, règle dans `ExerciseMedia.css`) ; jamais d'attribut `style` (bloqué par la CSP, SVG inséré par innerHTML). */
const SVG_CLASS_OK = 'ct-picto-muscle';

/**
 * Raisons de refus d'un SVG hors liste blanche : aucune entité ni déclaration (`&`, `<!`, `<?`), éléments et attributs admis seulement,
 * valeurs entre guillemets doubles, `xmlns` exact sur `svg` seul, aucune valeur `data:` ni `url(` ni `javascript`.
 * @param {string} text
 * @returns {string[]}
 */
export function svgWhitelistErrors(text) {
  const out = [];
  if (/[&]|<!|<\?/.test(text)) out.push('entité, commentaire ou déclaration');
  for (const tag of text.matchAll(/<([^>]*)>/g)) {
    const inner = tag[1];
    if (/^\//.test(inner)) {
      const name = inner.slice(1).trim();
      if (!SVG_ELEMENTS.has(name)) out.push(`balise fermante ${name}`);
      continue;
    }
    const nameMatch = /^([A-Za-z][A-Za-z0-9-]*)/.exec(inner);
    const name = nameMatch?.[1] ?? '';
    if (!SVG_ELEMENTS.has(name)) {
      out.push(`élément ${name || inner.slice(0, 20)}`);
      continue;
    }
    let rest = inner.slice(name.length);
    for (const attr of rest.matchAll(/\s+([A-Za-z][A-Za-z0-9:-]*)="([^"]*)"/g)) {
      const [, key, value] = attr;
      if (key === 'xmlns') {
        if (name !== 'svg' || value !== SVG_NS) out.push(`xmlns ${value}`);
      } else if (!SVG_ATTRIBUTES.has(key)) out.push(`attribut ${key}`);
      else if (key === 'class' && value !== SVG_CLASS_OK) out.push(`class ${value}`);
      if (/data:|url\(|javascript/i.test(value)) out.push(`valeur ${key}`);
    }
    rest = rest.replace(/\s+([A-Za-z][A-Za-z0-9:-]*)="([^"]*)"/g, '');
    if (!/^\s*\/?\s*$/.test(rest)) out.push(`attributs illisibles dans ${name}`);
  }
  return out;
}

/**
 * Pictogrammes (MEDIA-03) : un fichier `<id>.svg` par exercice existant et sans photo (la photo reste prioritaire), au plus
 * PICTOGRAM_MAX_BYTES, SVG inerte : ni script, ni `on*=`, ni lien, ni adresse externe, ni foreignObject, ni feuille de style, ni couleur en dur.
 * @param {Array<{file:string, text:string}>} files
 */
function validatePictograms(files, list, err) {
  const byId = new Map(list.filter((x) => isObj(x) && isStr(x.id)).map((x) => [x.id, x]));
  for (const { file, text } of files) {
    const w = `exercises/pictograms/${file}`;
    const id = file.endsWith('.svg') ? file.slice(0, -4) : '';
    const ex = byId.get(id);
    if (!ex) err(w, 'pictogramme sans exercice (nom attendu : <id>.svg)');
    else if (isObj(ex.media) && Array.isArray(ex.media.images) && ex.media.images.length > 0) err(w, 'pictogramme d’un exercice qui a une photo (la photo est prioritaire)');
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > PICTOGRAM_MAX_BYTES) err(w, `pictogramme trop lourd (${bytes} octets > ${PICTOGRAM_MAX_BYTES})`);
    if (!/^<svg[\s>]/.test(text) || !/viewBox="[^"]+"/.test(text)) err(w, 'SVG attendu avec un viewBox');
    const body = text.replace(' xmlns="http://www.w3.org/2000/svg"', '');
    if (/<script/i.test(body)) err(w, 'script interdit dans un pictogramme');
    if (/\son[a-z]+\s*=/i.test(body)) err(w, 'attribut d’événement (on*) interdit dans un pictogramme');
    if (/href\s*=|xlink:/i.test(body)) err(w, 'lien (href) interdit dans un pictogramme');
    if (/foreignObject/i.test(body)) err(w, 'foreignObject interdit dans un pictogramme');
    if (/<style|<image|<use|<!DOCTYPE|<!ENTITY|javascript:/i.test(body)) err(w, 'élément interdit dans un pictogramme (style, image, use, entité)');
    if (NETWORK.test(body) || /url\(/i.test(body)) err(w, 'adresse externe interdite dans un pictogramme');
    for (const m of body.matchAll(/\b(?:fill|stroke)="([^"]*)"/g)) if (!SVG_PAINT_OK.test(m[1])) err(w, `couleur en dur interdite : ${m[1]}`);
    for (const reason of svgWhitelistErrors(text)) err(w, `pictogramme non admis : ${reason}`);
    // SHELL-0294d (BL-144, D-611) : la CSP n'a plus 'unsafe-inline' : un attribut style venu d'innerHTML serait bloqué ; l'accent passe par une classe.
    if (/\sstyle\s*=/i.test(body)) err(w, 'style interdit dans un pictogramme (utiliser la classe ct-picto-muscle)');
  }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Blocs d'un PNG (type, données) si la signature et le CRC de chaque bloc sont justes et qu'il finit par IEND ; sinon la raison. */
function pngChunks(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return { error: 'signature' };
  const chunks = [];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const len = bytes.readUInt32BE(at);
    if (at + 12 + len > bytes.length) return { error: 'bloc tronqué' };
    const typeAndData = bytes.subarray(at + 4, at + 8 + len);
    const type = typeAndData.subarray(0, 4).toString('latin1');
    if (crc32(typeAndData) !== bytes.readUInt32BE(at + 8 + len)) return { error: `CRC du bloc ${type}` };
    chunks.push({ type, data: typeAndData.subarray(4) });
    at += 12 + len;
    if (type === 'IEND') return at === bytes.length ? { chunks } : { error: 'octets après IEND' };
  }
  return { error: 'IEND absent' };
}

/**
 * BL-011 (NETTOYAGE, lot 0.28.1) : une source réduite (`reduceMaxHeight`, MEDIA-02) impose au registre la taille et l'empreinte de
 * l'original et la transformation exacte, et au fichier un PNG gris 8 bits intègre (CRC de chaque bloc) dont la hauteur respecte la
 * réduction ; une source non réduite ne porte aucun de ces champs.
 */
function validateReduction(entry, bytes, m, err) {
  const source = Object.hasOwn(MEDIA_SOURCES, entry.source) ? MEDIA_SOURCES[entry.source] : null;
  const maxHeight = source?.reduceMaxHeight;
  const fields = ['originBytes', 'originSha256', 'transform'];
  if (!maxHeight) {
    if (fields.some((f) => Object.hasOwn(entry, f))) err(m.where, `champs de réduction sur une source non réduite : ${m.file}`);
    return;
  }
  const complete = Number.isInteger(entry.originBytes) && entry.originBytes > 0 && typeof entry.originSha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.originSha256) && entry.transform === `gris-8-bits-hauteur-${maxHeight}`;
  if (!complete) err(m.where, `média réduit : provenance d’origine incomplète (originBytes, originSha256, transform « gris-8-bits-hauteur-${maxHeight} ») : ${m.file}`);
  const png = pngChunks(bytes);
  if (png.error) return err(m.where, `média réduit : PNG invalide (${png.error}) : ${m.file}`);
  const ihdr = png.chunks[0]?.type === 'IHDR' ? png.chunks[0].data : null;
  if (!ihdr || ihdr.length !== 13 || ihdr[8] !== 8 || ihdr[9] !== 0) return err(m.where, `média réduit : PNG invalide (gris 8 bits attendu) : ${m.file}`);
  const height = ihdr.readUInt32BE(4);
  if (height > maxHeight) err(m.where, `média réduit : hauteur ${height} > ${maxHeight} : ${m.file}`);
}

/** Groupes du Strength Score, dans l'ordre de l'écran (D-311 ; config.ts `STRENGTH_GROUPS`). */
export const STRENGTH_GROUP_IDS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes'];

/** STR-0300 (D-740) : champs refusés, qui porteraient une source ou des chiffres tiers (seuils : src/domain/training/config.ts). */
const STRENGTH_FORBIDDEN = ['source', 'percentiles'];
const STRENGTH_LIFT_FORBIDDEN = ['male', 'female', 'sourceLift'];

/**
 * Mouvements de référence du Strength Score maison (schéma 2) : groupes dans l'ordre, clés uniques, groupes de la liste, charge totale
 * booléenne, aucun champ de source ni de chiffre tiers ; chaque clé d'exercice connue, chaque mouvement porté par au moins un exercice,
 * groupes d'un mouvement égaux à ceux que désignent les muscles PRINCIPAUX de chaque exercice qui porte sa clé.
 */
function validateStrength(s, exercisesById, err) {
  const where = 'standards.json';
  const lifts = new Map();
  const groupMuscles = new Map();
  if (s !== null) {
    if (!isObj(s) || s.schemaVersion !== 2 || !Array.isArray(s.lifts) || !Array.isArray(s.groups)) {
      err(where, 'forme attendue { schemaVersion: 2, groups, lifts }');
      s = null;
    }
  }
  if (s !== null) {
    for (const field of STRENGTH_FORBIDDEN) if (field in s) err(where, `champ interdit : ${field}`);
    const ids = s.groups.map((g) => (isObj(g) ? g.id : null));
    if (JSON.stringify(ids) !== JSON.stringify(STRENGTH_GROUP_IDS)) err(where, `groupes attendus dans l'ordre : ${STRENGTH_GROUP_IDS.join(', ')}`);
    for (const g of s.groups) if (isObj(g) && Array.isArray(g.muscles)) groupMuscles.set(g.id, new Set(g.muscles));
    s.lifts.forEach((l, i) => {
      const w = `${where} lifts[${i}]`;
      if (!isObj(l) || !isStr(l.key) || !KEBAB.test(l.key)) return err(w, 'key manquante ou invalide');
      if (lifts.has(l.key)) err(w, `clé dupliquée : ${l.key}`);
      lifts.set(l.key, l);
      for (const field of STRENGTH_LIFT_FORBIDDEN) if (field in l) err(w, `champ interdit : ${field}`);
      if (typeof l.totalLoad !== 'boolean') err(w, 'totalLoad : booléen attendu');
      if (!Array.isArray(l.groups) || l.groups.length === 0) err(w, 'groups : tableau non vide attendu');
      else for (const g of l.groups) if (!STRENGTH_GROUP_IDS.includes(g)) err(w, `groupe hors liste : ${String(g)}`);
    });
  }
  const used = new Set();
  for (const x of exercisesById.values()) {
    if (x.strengthStandardKey === null || !isStr(x.strengthStandardKey)) continue;
    const lift = lifts.get(x.strengthStandardKey);
    if (lift === undefined) {
      err(`exercises.json (${x.id})`, `strengthStandardKey inconnue des mouvements de référence : ${x.strengthStandardKey}`);
      continue;
    }
    used.add(lift.key);
    const primary = new Set((Array.isArray(x.muscles) ? x.muscles : []).filter((m) => isObj(m) && m.role === 'primary').map((m) => m.id));
    const derived = STRENGTH_GROUP_IDS.filter((g) => [...(groupMuscles.get(g) ?? [])].some((m) => primary.has(m)));
    const declared = Array.isArray(lift.groups) ? [...lift.groups].sort((a, b) => STRENGTH_GROUP_IDS.indexOf(a) - STRENGTH_GROUP_IDS.indexOf(b)) : [];
    if (JSON.stringify(declared) !== JSON.stringify(derived)) err(`exercises.json (${x.id})`, `strengthStandardKey ${lift.key} : groupes [${declared.join(', ')}] différents de ceux des muscles principaux [${derived.join(', ')}]`);
  }
  for (const key of lifts.keys()) if (!used.has(key)) err(where, `mouvement de référence sans exercice : ${key}`);
}

function readJson(path, errors) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${path} : lecture ou JSON invalide (${e instanceof Error ? e.message : String(e)})`);
    return null;
  }
}

/** Charge le dossier content/ et le valide. */
export function validateContentDir(dir, opts = {}) {
  const errors = [];
  const root = resolve(dir);
  const programsDir = join(root, 'programs');
  const programFiles = existsSync(programsDir) ? readdirSync(programsDir).filter((f) => f.endsWith('.json')).sort() : [];
  const content = {
    muscles: readJson(join(root, 'exercises', 'muscles.json'), errors),
    equipment: readJson(join(root, 'exercises', 'equipment.json'), errors),
    exercises: readJson(join(root, 'exercises', 'exercises.json'), errors),
    profiles: readJson(join(root, 'equipment-profiles', 'profiles.json'), errors),
    programs: programFiles.map((file) => ({ file, data: readJson(join(programsDir, file), errors) })),
    strength: existsSync(join(root, 'strength', 'standards.json')) ? readJson(join(root, 'strength', 'standards.json'), errors) : null,
    mediaRegistry: existsSync(join(root, 'exercises', 'media', 'sources.json')) ? readJson(join(root, 'exercises', 'media', 'sources.json'), errors) : null,
  };
  const pictogramsDir = join(root, 'exercises', 'pictograms');
  if (existsSync(pictogramsDir)) {
    content.pictograms = readdirSync(pictogramsDir)
      .sort()
      .map((file) => ({ file, text: readFileSync(join(pictogramsDir, file), 'utf8') }));
  }
  const result = validateContent(content, { mediaDir: join(root, 'exercises', 'media'), ...opts });
  return { errors: [...errors, ...result.errors], stats: result.stats };
}

function main() {
  const dir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'content');
  const { errors, stats } = validateContentDir(dir);
  if (errors.length > 0) {
    for (const e of errors) console.log(`::error::${e}`);
    console.log(`validate-content : ${errors.length} erreur(s).`);
    process.exit(1);
  }
  console.log(`validate-content : OK (${stats.exercises} exercices, ${stats.programs} programmes, ${stats.muscles} muscles, ${stats.equipment} matériels, ${stats.profiles} profils).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
