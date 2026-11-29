import { DEFAULT_PROGRESSION_CONFIG, TUNABLE_BOUNDS, type TunableKey } from './config';

/**
 * MOTEUR-0307 (PRD § 11 « constantes ajustables par exercice », D-902) : champs du formulaire des surcharges d'un exercice. Module pur, importé
 * seulement par l'écran à la demande. Les fractions (0,8) s'affichent en pourcentage (80) ; les bornes sont celles de `TUNABLE_BOUNDS`
 * (D-510), converties. Un champ vide ou égal à la valeur du moteur ne crée aucune surcharge.
 */

export type TunableUnit = 'percent' | 'kg' | 'sessions' | 'days' | 'seconds';

export interface TunableField {
  readonly key: TunableKey;
  readonly unit: TunableUnit;
  /** Bornes et valeur par défaut, en valeur affichée. */
  readonly min: number;
  readonly max: number;
  readonly defaultValue: number;
}

const UNITS: Readonly<Record<TunableKey, TunableUnit>> = {
  deloadLoad: 'percent',
  maxGainPerSession: 'percent',
  snapTolerance: 'percent',
  easyRecalibrationGain: 'percent',
  unknownIncrementKg: 'kg',
  fatigueDrop: 'percent',
  stallSessions: 'sessions',
  detrainStartDays: 'days',
  lowRecoveryLoad: 'percent',
  timeStepMaxSec: 'seconds',
};

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** Valeur du moteur → valeur affichée (pourcentage pour une fraction). */
export function tunableDisplay(key: TunableKey, value: number): number {
  return UNITS[key] === 'percent' ? round6(value * 100) : value;
}

/** Valeur affichée → valeur du moteur. */
function tunableValue(key: TunableKey, shown: number): number {
  return UNITS[key] === 'percent' ? round6(shown / 100) : shown;
}

export const TUNABLE_FIELDS: readonly TunableField[] = (Object.keys(TUNABLE_BOUNDS) as TunableKey[]).map((key) => ({
  key,
  unit: UNITS[key],
  min: tunableDisplay(key, TUNABLE_BOUNDS[key].min),
  max: tunableDisplay(key, TUNABLE_BOUNDS[key].max),
  defaultValue: tunableDisplay(key, DEFAULT_PROGRESSION_CONFIG[key]),
}));

export type TuningForm = Readonly<Partial<Record<TunableKey, number | null>>>;
export type TuningResult = { readonly ok: true; readonly overrides: Partial<Record<TunableKey, number>> } | { readonly ok: false; readonly invalid: readonly TunableKey[] };

/** Formulaire (valeurs affichées, null : vide) → surcharges admises ; une valeur hors bornes ou non entière quand il le faut : refus nommé. */
export function overridesFromForm(form: TuningForm): TuningResult {
  const overrides: Partial<Record<TunableKey, number>> = {};
  const invalid: TunableKey[] = [];
  for (const field of TUNABLE_FIELDS) {
    const shown = form[field.key];
    if (shown === undefined || shown === null) continue;
    const value = tunableValue(field.key, shown);
    const bounds = TUNABLE_BOUNDS[field.key];
    if (!Number.isFinite(value) || value < bounds.min - 1e-12 || value > bounds.max + 1e-12 || (bounds.integer === true && !Number.isInteger(value))) {
      invalid.push(field.key);
      continue;
    }
    if (Math.abs(value - DEFAULT_PROGRESSION_CONFIG[field.key]) > 1e-12) overrides[field.key] = Math.min(bounds.max, Math.max(bounds.min, value));
  }
  return invalid.length > 0 ? { ok: false, invalid } : { ok: true, overrides };
}
