import { REPS_MAX, RIR_MAX } from '../../domain/training/routineRules';
import { DISTANCE_MAX_M, DURATION_MAX_SEC, LOAD_MAX_KG } from '../../domain/training/session';
import { decodeJson } from './jsonText';

/** DATA-0293 (C-072, Q-13 B) : valeurs d'une série avant sa dernière correction, stockées en JSON dans `workout_set.corrected_from` (écrit à la main, ADR 0008). */
export interface CorrectedFrom {
  readonly reps: number | null;
  readonly loadKg: number | null;
  readonly durationSec: number | null;
  readonly rir: number | null;
  /** MOTEUR-0311 (Q-56 A) : distance d'avant (m) ; absente : la série n'avait pas de distance (texte d'avant la 0.31.2, ou série sans distance). */
  readonly distanceM?: number | null;
  /** MYO-0340 (relecture #354, 4) : côtés d'avant d'une série gauche/droite ; absents : la série n'en avait pas. */
  readonly sides?: { readonly left: number; readonly right: number };
}

const inRange = (v: unknown, min: number, max: number, integer: boolean): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!integer || Number.isInteger(v));
const field = (v: unknown, min: number, max: number, integer: boolean): number | null | undefined => (v === null || v === undefined ? null : inRange(v, min, max, integer) ? v : undefined);

/** Lecture tolérante : texte absent, illisible ou hors bornes : `null` (jamais d'exception). */
export function parseCorrectedFrom(text: string | null): CorrectedFrom | null {
  const raw = decodeJson(text);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const reps = field(o['reps'], 1, REPS_MAX, true);
  const loadKg = field(o['loadKg'], 0, LOAD_MAX_KG, false);
  const durationSec = field(o['durationSec'], 1, DURATION_MAX_SEC, true);
  const rir = field(o['rir'], 0, RIR_MAX, true);
  const distanceM = field(o['distanceM'], 0, DISTANCE_MAX_M, false);
  if (reps === undefined || loadKg === undefined || durationSec === undefined || rir === undefined || distanceM === undefined) return null;
  // Côtés : lus seulement si les deux sont des entiers valides (répétitions ou secondes) ; sinon ignorés, le reste lu.
  const left = field(o['sideLeft'], 1, DURATION_MAX_SEC, true);
  const right = field(o['sideRight'], 1, DURATION_MAX_SEC, true);
  const sides = typeof left === 'number' && typeof right === 'number' ? { left, right } : null;
  return { reps, loadKg, durationSec, rir, ...(distanceM === null ? {} : { distanceM }), ...(sides === null ? {} : { sides }) };
}

/**
 * Texte à stocker (toujours les quatre clés ; MOTEUR-0311 : `distanceM` en cinquième, seulement si la série avait une distance), borné à 200 caractères
 * par la colonne. Un appareil plus ancien lit les quatre premières et ignore la cinquième.
 */
export const serializeCorrectedFrom = (v: CorrectedFrom): string =>
  JSON.stringify({ reps: v.reps, loadKg: v.loadKg, durationSec: v.durationSec, rir: v.rir, ...(v.distanceM === undefined || v.distanceM === null ? {} : { distanceM: v.distanceM }), ...(v.sides === undefined ? {} : { sideLeft: v.sides.left, sideRight: v.sides.right }) });
