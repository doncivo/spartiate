import { describe, expect, it } from 'vitest';
import { buildExportArchive, EXPORT_SV, exportFitsImportLimit, IMPORT_ZIP_LIMITS, TRAINING_EXPORT_TABLES, trainingColumns, trainingTable, type ExportData, type ExportWeight, type TrainingRow, type TrainingTable, type TrainingValue } from './archive';
import { buildFullExport } from './fullExport';
import { readZip } from './zip';
import { DEFAULT_PROGRESSION_CONFIG } from '../training/config';

/**
 * DATA-0305 (C-136, § 21.3 a ; Q-50) : hors de `npm run test`, lancé par `npm run test:perf` (vitest.perf.config.ts). Mesure de l'export d'une base SYNTHÉTIQUE de 12 mois (valeurs inventées, aucune donnée réelle) contre le
 * plafond de lecture (24 Mio en DATA-0305, 48 Mio depuis l'ADR 0019 ; `IMPORT_ZIP_LIMITS.maxBytes`, aligné sur import.rs). Volumes d'un usage soutenu, arrondis au-dessus :
 * pesée quotidienne, 5 séances de 30 séries par semaine, 8 décisions de progression par séance (une par exercice), 8 repas par jour,
 * récupération quotidienne sur 16 muscles, etc. Toutes les colonnes non nulles sont remplies ; les textes nullables restent nuls sauf noms,
 * libellés et références ; la prescription tracée porte la configuration complète du moteur (`activeConfig`), comme `recordDecision`.
 */
const DAYS = 365;
const VOLUMES: Readonly<Record<TrainingTable, number>> = {
  exercise: 80,
  equipment_profile: 6,
  routine: 12,
  routine_day: 60,
  routine_exercise: 480,
  program_method_state: 20,
  workout: 5 * 52,
  workout_set: 5 * 52 * 30,
  progression_profile: 120,
  recommendation_decision: 5 * 52 * 8,
  mesocycle: 13,
  food: 800,
  food_portion: 1_600,
  meal_entry: DAYS * 8,
  nutrition_target: 24,
  day_completeness: DAYS,
  recipe: 40,
  recipe_ingredient: 400,
  recovery_day: DAYS,
  muscle_recovery: DAYS * 16,
  recovery_factor: DAYS,
  measurement: 52 * 10,
  progress_photo: 52 * 3,
  food_favorite: 150,
  supplement: 10,
  supplement_intake: DAYS * 3,
  cardio_session: 150,
  exercise_exclusion: 30,
  injury: 10,
  water_intake: 3_000,
};

const pad = (n: number, w: number): string => String(n).padStart(w, '0');
const uuid = (table: number, i: number): string => `${pad(table, 8)}-0000-4000-8000-${pad(i, 12)}`;
const dayOf = (i: number): string => new Date(Date.UTC(2025, 10, 1) + (i % (2 * DAYS)) * 86_400_000).toISOString().slice(0, 10);

/** Prescription tracée réaliste (forme de `Prescription`, moteur 2, quatre séries, configuration complète). */
const PRESCRIPTION = JSON.stringify({
  status: 'prescribed',
  headline: { kind: 'increase', loadKg: 82.5 },
  reasons: ['ladder', 'confidence-ok'],
  sets: [{ reps: 8, loadKg: 82.5 }, { reps: 8, loadKg: 82.5 }, { reps: 7, loadKg: 82.5 }, { reps: 7, loadKg: 82.5 }],
  loadKg: 82.5,
  deltaKg: 2.5,
  reference: { loadKg: 80, reps: [8, 8, 7, 7], e1rmKg: 101.3 },
  ladderSetIndex: 2,
  estimated1rmKg: 102.1,
  confidence: 0.82,
  recalibration: null,
  options: [{ kind: 'fatigue-load', loadKg: 77.5, reps: null }],
  deload: false,
  rirTarget: 2,
  inactivityCut: 0,
  positionRank: 1,
  positionCut: 0,
  positionBasisKg: 82.5,
  engineVersion: 2,
  activeConfig: DEFAULT_PROGRESSION_CONFIG,
});
const LONG_JSON: Readonly<Record<string, string>> = {
  prescription: PRESCRIPTION,
  contributors: JSON.stringify([
    { key: 'hrv', value: 48.2, weight: 0.4, delta: -0.12 },
    { key: 'sleep', value: 412, weight: 0.3, delta: 0.05 },
    { key: 'resting_hr', value: 54, weight: 0.2, delta: 0.02 },
    { key: 'exertion', value: 6.5, weight: 0.1, delta: -0.03 },
  ]),
};
const NAMED_TEXT = /name|brand|label|notes?$|kind|muscle|_id$/;

function value(type: string, name: string, nullable: boolean, i: number, max: number | undefined, values: readonly (string | number)[] | undefined): TrainingValue {
  const cap = (s: string): string => (max === undefined ? s : s.slice(0, max));
  switch (type) {
    case 'id':
      return cap(uuid(99, i));
    case 'int':
      return values?.[0] !== undefined ? Number(values[0]) : 100 + (i % 900);
    case 'real':
      return 82.35 + (i % 50) / 100;
    case 'bool':
      return i % 2;
    case 'enum':
      return values?.[0] ?? 'x';
    case 'date':
      return dayOf(i);
    case 'time':
      return '07:30';
    case 'datetime':
    case 'localdatetime':
      return `${dayOf(i)}T07:30:00.000Z`;
    case 'json':
      return cap(LONG_JSON[name] ?? `[{"muscle":"chest","weight":1},{"muscle":"triceps","weight":0.5},{"k":${String(i)}}]`);
    default:
      if (nullable && !NAMED_TEXT.test(name)) return null;
      return cap(name.endsWith('_id') ? uuid(98, i) : 'Texte inventé de synthèse, sans donnée réelle.'.slice(0, 40));
  }
}

function rows(name: TrainingTable, count: number, tableIndex: number): TrainingRow[] {
  const columns = trainingColumns(name);
  const specs = new Map(trainingTable(name).columns.map((col) => [col.name, col] as const));
  return Array.from({ length: count }, (_, i) => ({
    id: uuid(tableIndex, i),
    values: Object.fromEntries(
      columns.map((col) => {
        const s = specs.get(col);
        return [col, s ? value(s.type, col, s.nullable, i, s.max, s.values) : `${dayOf(i)}T07:30:00.000Z`];
      }),
    ),
  }));
}

/** `years` : 1 = 12 mois (volumes ci-dessus), 2 = 24 mois (mêmes volumes par jour, DATA-0311). */
function synthetic(years: 1 | 2): ExportData {
  const weights: ExportWeight[] = Array.from({ length: DAYS * years }, (_, i) => ({ id: `weight|${dayOf(i)}|manual`, date: dayOf(i), kg: 82 + (i % 30) / 10, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: `${dayOf(i)}T06:45:00.000Z` }));
  const training = Object.fromEntries(TRAINING_EXPORT_TABLES.map((name, t) => [name, rows(name, VOLUMES[name] * years, t + 1)]));
  return {
    profile: { id: 'profile|singleton', sex: 'male', birthYear: 1990, heightCm: 181, goal: null, experience: null, units: 'metric' },
    weights,
    settings: { 'ui.theme': 'light' },
    training,
  };
}

const MIB = 1024 * 1024;
const report = (label: string, bytes: number, months = 12): void => {
  process.stdout.write(`DATA-0305 C-136 ${label} ${String(months)} mois : ${String(bytes)} octets (${(bytes / MIB).toFixed(2)} Mio)\n`);
};

describe('DATA-0305 C-136 : export d’une base synthétique de 12 mois', () => {
  const data = synthetic(1);

  it('chaque table exportée a un volume annoncé (aucune table oubliée de la mesure)', () => {
    expect(Object.keys(VOLUMES).sort()).toEqual([...TRAINING_EXPORT_TABLES].sort());
  });

  it('export habituel : sous le plafond, relu par les limites de l’import ; garde de format à 16 Mio (D-836)', async () => {
    const built = await buildExportArchive(data, { date: '2026-10-31T20:00:00.000Z', sv: EXPORT_SV });
    report('export habituel', built.bytes.length);
    expect(exportFitsImportLimit(built.bytes.length)).toBe(true);
    expect(readZip(built.bytes, IMPORT_ZIP_LIMITS).length).toBe(3);
    // Mesure du 28/11 : 13,49 Mio. Une hausse du format (colonne ou JSON plus lourds) au-delà de 16 Mio doit être vue, pas découverte à l'export.
    expect(built.bytes.length).toBeLessThanOrEqual(16 * MIB);
  });

  it('export complet (data.json + CSV par table) : sous le plafond, relu par les limites de l’import', async () => {
    const built = await buildFullExport(data, { date: '2026-10-31T20:00:00.000Z', sv: EXPORT_SV, appVersion: '0.30.5' });
    report('export complet', built.bytes.length);
    expect(exportFitsImportLimit(built.bytes.length)).toBe(true);
    expect(readZip(built.bytes, IMPORT_ZIP_LIMITS).length).toBeGreaterThan(3);
  });
});

/**
 * DATA-0311 (C-136, Q-50 C, D-913) : mêmes volumes par jour sur 24 mois. Mesure CI du 29/11 après la compaction (configuration du moteur écrite une fois) : 38,09 Mio, au-dessus des 24 Mio d'alors ; l'ADR 0019
 * (D-938) a relevé le plafond à 48 Mio. L'export complet doit rester sous ce plafond.
 */
describe('DATA-0311 C-136 : export d’une base synthétique de 24 mois', () => {
  const data = synthetic(2);

  it('export complet : sous le plafond de 48 Mio (ADR 0019), relu par les limites de l’import ; garde de format à 42 Mio', async () => {
    const built = await buildFullExport(data, { date: '2026-10-31T20:00:00.000Z', sv: EXPORT_SV, appVersion: '0.31.2' });
    report('export complet', built.bytes.length, 24);
    // Mesure CI du 29/11 (run 46268553674) : 38,09 Mio. Une hausse du format au-delà de 42 Mio (87,5 % du plafond) doit être vue, pas découverte à l'export.
    expect(built.bytes.length).toBeLessThanOrEqual(42 * MIB);
    expect(exportFitsImportLimit(built.bytes.length)).toBe(true);
    expect(readZip(built.bytes, IMPORT_ZIP_LIMITS).length).toBeGreaterThan(3);
  });

  it('export habituel : mesuré et rapporté', async () => {
    const built = await buildExportArchive(data, { date: '2026-10-31T20:00:00.000Z', sv: EXPORT_SV });
    report('export habituel', built.bytes.length, 24);
    expect(built.bytes.length).toBeGreaterThan(0);
  });
});
