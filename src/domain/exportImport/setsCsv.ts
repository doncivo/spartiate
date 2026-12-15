/**
 * CSV-0340 (BL-227, D-1055) : export CSV des séances, UNE LIGNE PAR SÉRIE, à côté de l'export existant (Plus › Export et import).
 * Pur : aucune lecture de base, aucun fichier ; les textes affichés (en-têtes, types de série) sont fournis par l'appelant (src/i18n).
 *
 * Les choix visibles par Ali (colonnes et ordre, séparateur, décimale, BOM, échauffements, séries non faites, nom du fichier) sont des
 * RECOMMANDATIONS en attente de réponse (Q-CSV-1 à Q-CSV-4, docs/CSV-0340.md, D-1110) : toutes rassemblées dans les constantes
 * ci-dessous, faciles à changer. Défaut recommandé : séparateur « ; » et virgule décimale (Excel en français), UTF-8 avec BOM, CRLF,
 * échauffements inclus (colonne « type »), séries non cochées exclues, séances non terminées jamais exportées.
 *
 * Échappement (D-1160) : cellule entre guillemets (doublés) si elle contient le séparateur, « " », CR ou LF ; un texte qui commencerait
 * une formule de tableur (= + - @ % tabulation, CR) est précédé d'une apostrophe (comme l'export complet) ; nombre sans notation
 * scientifique ; jamais d'exception sur une valeur inattendue (type de série inconnu : valeur brute).
 */

import type { ExportData, TrainingValue } from './archive';

/** Ordre des colonnes (Q-CSV-1). Identifiants stables ; le libellé de l'en-tête vient de `SetsCsvLabels`. */
export const SETS_CSV_COLUMNS = ['date', 'heure', 'seance', 'exercice', 'serie', 'type', 'repetitions', 'charge_kg', 'duree_s', 'distance_m', 'rir'] as const;
export type SetsCsvColumn = (typeof SETS_CSV_COLUMNS)[number];
export type SetsCsvKind = 'warmup' | 'work' | 'drop' | 'partial' | 'timed';

export interface SetsCsvFormat {
  readonly separator: ';' | ',';
  readonly decimal: ',' | '.';
  /** Marque d'ordre des octets UTF-8 (Excel lit alors les accents). */
  readonly bom: boolean;
  readonly includeWarmup: boolean;
  /** Séries d'une séance terminée restées non cochées. */
  readonly includeUndone: boolean;
}
/** Recommandation (Q-CSV-2, Q-CSV-3) : à changer ici seulement. */
export const SETS_CSV_FORMAT: SetsCsvFormat = { separator: ';', decimal: ',', bom: true, includeWarmup: true, includeUndone: false };
/** Préfixe du nom de fichier (Q-CSV-4) : `spartiate-series-AAAA-MM-JJ.csv`, jour local de l'export. */
export const SETS_CSV_FILE_PREFIX = 'spartiate-series-';

const BOM = '﻿';
const EOL = '\r\n';

export interface SetsCsvLabels {
  readonly header: Readonly<Record<SetsCsvColumn, string>>;
  readonly kind: Readonly<Record<SetsCsvKind, string>>;
}

export interface SetsCsvWorkout {
  readonly id: string;
  readonly name: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
}
export interface SetsCsvSet {
  readonly id: string;
  readonly workoutId: string;
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly position: number;
  readonly kind: string;
  readonly reps: number | null;
  readonly loadKg: number | null;
  readonly durationSec: number | null;
  readonly distanceM: number | null;
  readonly rir: number | null;
  readonly done: boolean;
}
export interface SetsCsvInput {
  readonly workouts: readonly SetsCsvWorkout[];
  readonly sets: readonly SetsCsvSet[];
}

// --- cellules -----------------------------------------------------------------------------------------------------------------------

function plainNumber(n: number): string {
  const plain = String(n);
  if (!/e/i.test(plain)) return plain;
  if (Number.isInteger(n)) return BigInt(n).toString();
  return n.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
}

const neutralize = (text: string): string => (/^[=+\-@%\t\r]/.test(text) ? `'${text}` : text);

/** Une cellule : vide pour null ; nombre avec la décimale du format ; texte neutralisé puis entre guillemets s'il le faut. */
export function setsCsvCell(value: string | number | null, format: SetsCsvFormat): string {
  if (value === null) return '';
  const text = typeof value === 'number' ? plainNumber(value).replace('.', format.decimal) : neutralize(value);
  const needsQuotes = text.includes(format.separator) || /["\r\n]/.test(text);
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}

// --- lecture de l'archive -------------------------------------------------------------------------------------------------------------

const str = (v: TrainingValue | undefined): string => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));
const num = (v: TrainingValue | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Séances et séries de la forme d'export (mêmes lignes que l'export habituel : séances closes, lignes non supprimées). */
export function setsCsvInput(data: ExportData): SetsCsvInput {
  const workouts = (data.training?.workout ?? []).map((r) => ({
    id: r.id,
    name: str(r.values['name']),
    startedAt: str(r.values['started_at']),
    endedAt: typeof r.values['ended_at'] === 'string' ? r.values['ended_at'] : null,
  }));
  const sets = (data.training?.workout_set ?? []).map((r) => ({
    id: r.id,
    workoutId: str(r.values['workout_id']),
    exerciseId: str(r.values['exercise_id']),
    exerciseName: str(r.values['exercise_name']),
    position: num(r.values['position']) ?? 0,
    kind: str(r.values['set_kind']),
    reps: num(r.values['reps']),
    loadKg: num(r.values['load_kg']),
    durationSec: num(r.values['duration_sec']),
    distanceM: num(r.values['distance_m']),
    rir: num(r.values['rir']),
    done: r.values['done'] === 1,
  }));
  return { workouts, sets };
}

// --- fichier ------------------------------------------------------------------------------------------------------------------------

const pad = (n: number): string => String(n).padStart(2, '0');

/** Jour et heure LOCAUX (fuseau de l'appareil, 24 h) d'un instant ISO ; instant illisible : ses dix premiers caractères, heure vide. */
function localParts(iso: string): { day: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: iso.slice(0, 10), time: '' };
  return { day: `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const isKnownKind = (k: string, labels: SetsCsvLabels): k is SetsCsvKind => Object.prototype.hasOwnProperty.call(labels.kind, k);

/**
 * Texte du fichier : en-tête puis une ligne par série retenue ; séances terminées par début croissant, séries par position. Le numéro
 * de série compte les lignes ÉCRITES de chaque exercice dans la séance (1, 2, 3…). Chaque ligne se termine par CRLF.
 */
export function buildSetsCsv(input: SetsCsvInput, labels: SetsCsvLabels, format: SetsCsvFormat = SETS_CSV_FORMAT): string {
  const cell = (v: string | number | null): string => setsCsvCell(v, format);
  const lines: string[] = [SETS_CSV_COLUMNS.map((c) => cell(labels.header[c])).join(format.separator)];
  const workouts = input.workouts.filter((w) => w.endedAt !== null).sort((a, b) => compare(a.startedAt, b.startedAt) || compare(a.id, b.id));
  const byWorkout = new Map<string, SetsCsvSet[]>();
  for (const s of input.sets) {
    if (!format.includeUndone && !s.done) continue;
    if (!format.includeWarmup && s.kind === 'warmup') continue;
    const list = byWorkout.get(s.workoutId) ?? [];
    list.push(s);
    byWorkout.set(s.workoutId, list);
  }
  for (const w of workouts) {
    const { day, time } = localParts(w.startedAt);
    const counters = new Map<string, number>();
    const sets = [...(byWorkout.get(w.id) ?? [])].sort((a, b) => a.position - b.position || compare(a.id, b.id));
    for (const s of sets) {
      const n = (counters.get(s.exerciseId) ?? 0) + 1;
      counters.set(s.exerciseId, n);
      const kind = isKnownKind(s.kind, labels) ? labels.kind[s.kind] : s.kind;
      lines.push([day, time, w.name, s.exerciseName, n, kind, s.reps, s.loadKg, s.durationSec, s.distanceM, s.rir].map(cell).join(format.separator));
    }
  }
  return `${format.bom ? BOM : ''}${lines.join(EOL)}${EOL}`;
}

/** Octets UTF-8 du texte (la marque d'ordre, si présente dans le texte, devient EF BB BF). */
export function encodeSetsCsv(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** Nom du fichier : jour civil LOCAL de l'instant d'export (comme l'export habituel, C-127). */
export function setsCsvFileName(iso: string): string {
  return `${SETS_CSV_FILE_PREFIX}${localParts(iso).day}.csv`;
}
