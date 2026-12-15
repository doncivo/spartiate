/**
 * CSV-0340 (BL-227, D-1055) : export CSV des séances, une ligne par série. Squelette (tests rouges) : l'implémentation suit.
 */

import type { ExportData } from './archive';

export const SETS_CSV_COLUMNS = ['date', 'heure', 'seance', 'exercice', 'serie', 'type', 'repetitions', 'charge_kg', 'duree_s', 'distance_m', 'rir'] as const;
export type SetsCsvColumn = (typeof SETS_CSV_COLUMNS)[number];
export type SetsCsvKind = 'warmup' | 'work' | 'drop' | 'partial' | 'timed';

export interface SetsCsvFormat {
  readonly separator: ';' | ',';
  readonly decimal: ',' | '.';
  readonly bom: boolean;
  readonly includeWarmup: boolean;
  readonly includeUndone: boolean;
}
export const SETS_CSV_FORMAT: SetsCsvFormat = { separator: ';', decimal: ',', bom: true, includeWarmup: true, includeUndone: false };

export interface SetsCsvLabels {
  readonly header: Readonly<Record<SetsCsvColumn, string>>;
  readonly kind: Readonly<Record<SetsCsvKind, string>>;
}
export interface SetsCsvInput {
  readonly rows: readonly unknown[];
}

export function setsCsvCell(_value: string | number | null, _format: SetsCsvFormat): string {
  throw new Error('CSV-0340 : à écrire');
}
export function setsCsvInput(_data: ExportData): SetsCsvInput {
  throw new Error('CSV-0340 : à écrire');
}
export function buildSetsCsv(_input: SetsCsvInput, _labels: SetsCsvLabels, _format: SetsCsvFormat = SETS_CSV_FORMAT): string {
  throw new Error('CSV-0340 : à écrire');
}
export function encodeSetsCsv(_text: string): Uint8Array {
  throw new Error('CSV-0340 : à écrire');
}
export function setsCsvFileName(_iso: string): string {
  throw new Error('CSV-0340 : à écrire');
}
