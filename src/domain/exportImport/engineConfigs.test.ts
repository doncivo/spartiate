import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildExportArchive, canonicalDataJson, IMPORT_ZIP_LIMITS, parseExportArchive, trainingColumns, type ExportData, type TrainingRow } from './archive';
import { buildFullExport } from './fullExport';
import { compactEngineConfigs, expandEngineConfigs } from './engineConfigs';
import { buildZip, readZip } from './zip';
import { DEFAULT_PROGRESSION_CONFIG } from '../training/config';

/** DATA-0311 (C-136, D-913) : la configuration du moteur n'est écrite qu'une fois par archive, restaurée à l'octet près. */
const CONFIG_A = JSON.stringify(DEFAULT_PROGRESSION_CONFIG);
const CONFIG_B = JSON.stringify({ ...DEFAULT_PROGRESSION_CONFIG, tag: 'autre "guillemets" \\ { } texte' });
const presc = (config: string, extra = ''): string => `{"status":"prescribed","loadKg":82.5${extra},"activeConfig":${config},"engineVersion":2}`;
const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array | undefined): string => new TextDecoder().decode(b);
const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

describe('compactEngineConfigs / expandEngineConfigs', () => {
  it('une configuration identique n’est écrite qu’une fois, chaque prescription porte une référence', () => {
    const list = [presc(CONFIG_A), presc(CONFIG_A, ',"a":1'), presc(CONFIG_B)];
    const { values, configs } = compactEngineConfigs(list);
    expect(configs).toEqual([CONFIG_A, CONFIG_B]);
    expect(values[0]).toBe('{"status":"prescribed","loadKg":82.5,"activeConfig":"$cfg:0","engineVersion":2}');
    expect(values[2]).toContain('"activeConfig":"$cfg:1"');
    for (const v of values) expect(v.length).toBeLessThan(120);
  });

  it('aller-retour exact à l’octet près, accents, espaces et ordre des clés compris', () => {
    const weird = '{ "b" : 1 ,\n "a":"é\\"}{" , "z":[1, 2.50,1e3] }';
    const list = [presc(weird), presc(CONFIG_A), '{"sans":"config"}', 'pas du json', presc(weird)];
    const { values, configs } = compactEngineConfigs(list);
    expect(expandEngineConfigs(values, configs)).toEqual(list);
  });

  it('une prescription sans activeConfig, ou avec deux, reste telle quelle', () => {
    const twice = `{"activeConfig":${CONFIG_A},"x":{"activeConfig":${CONFIG_A}}}`;
    const { values, configs } = compactEngineConfigs(['{"a":1}', twice]);
    expect(values).toEqual(['{"a":1}', twice]);
    expect(configs).toEqual([]);
  });

  it('un texte qui contient déjà le marqueur désactive toute la compaction (rien d’ambigu)', () => {
    const list = [presc(CONFIG_A), '{"note":"\\"activeConfig\\":\\"$cfg:0\\""}'];
    const { values, configs } = compactEngineConfigs(list);
    expect(values).toEqual(list);
    expect(configs).toEqual([]);
  });

  it('une référence hors de la table est refusée', () => {
    expect(() => expandEngineConfigs(['{"activeConfig":"$cfg:3"}'], [CONFIG_A])).toThrow();
  });
});

const EX_ID = '00000001-0000-4000-8000-000000000001';
const uid = (i: number): string => `00000002-0000-4000-8000-${String(i).padStart(12, '0')}`;
const row = (id: string, prescription: string): TrainingRow => ({
  id,
  values: { ...Object.fromEntries(trainingColumns('recommendation_decision').map((c) => [c, null])), exercise_id: EX_ID, engine_version: 2, prescription, reasons: '[]', accepted: 1, chosen_reps: '[8]', decided_at: '2026-11-01T10:00:00.000Z' },
});
const DATA = (prescriptions: string[]): ExportData => ({
  profile: null,
  weights: [],
  settings: {},
  training: { recommendation_decision: prescriptions.map((p, i) => row(uid(i), p)) },
});
const OPTS = { currentSv: 99, currentYear: 2026 };
const DATE = '2026-11-04T09:30:00.000Z';

function archiveOfJson(d: Record<string, unknown>): Uint8Array {
  const data = enc(JSON.stringify(d));
  const manifest = enc(JSON.stringify({ app: 'spartiate', sv: 25, date: DATE, sha256: sha(data) }));
  return buildZip([{ name: 'data.json', data }, { name: 'manifest.json', data: manifest }]);
}
const prescriptionsOf = (data: ExportData): unknown[] | undefined => data.training?.recommendation_decision?.map((r) => r.values['prescription']);

describe('data.json compact', () => {
  it('écrit la configuration une fois dans engine_configs et la restaure à l’import, octet pour octet', async () => {
    const list = Array.from({ length: 50 }, (_, i) => presc(i % 7 === 0 ? CONFIG_B : CONFIG_A, `,"i":${String(i)}`));
    const data = DATA(list);
    const json = canonicalDataJson(data);
    expect(json.split('maxRepsForEstimate').length - 1).toBe(2);
    expect(json).toContain('"engine_configs":[');
    expect(json.length).toBeLessThan(50 * 400 + CONFIG_A.length * 4);
    const { bytes } = await buildExportArchive(data, { date: DATE, sv: 25 });
    const parsed = await parseExportArchive(bytes, OPTS);
    expect(prescriptionsOf(parsed.data)).toEqual(list);
    expect(canonicalDataJson(parsed.data)).toBe(json);
  });

  it('archive du format précédent (configuration dans chaque ligne, sans engine_configs) : toujours importable, valeurs intactes', async () => {
    const list = [presc(CONFIG_A), presc(CONFIG_B)];
    const old = JSON.parse(canonicalDataJson(DATA(list))) as Record<string, unknown>;
    delete old['engine_configs'];
    const training = old['training'] as Record<string, Record<string, unknown>[]>;
    (training['recommendation_decision'] ?? []).forEach((r, i) => (r['prescription'] = list[i]));
    const parsed = await parseExportArchive(archiveOfJson(old), OPTS);
    expect(prescriptionsOf(parsed.data)).toEqual(list);
  });

  it('une référence sans table engine_configs, ou une table mal formée, est refusée à l’aperçu', async () => {
    const mk = (change: (d: Record<string, unknown>) => void): Uint8Array => {
      const d = JSON.parse(canonicalDataJson(DATA([presc(CONFIG_A)]))) as Record<string, unknown>;
      change(d);
      return archiveOfJson(d);
    };
    await expect(parseExportArchive(mk((d) => delete d['engine_configs']), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
    await expect(parseExportArchive(mk((d) => (d['engine_configs'] = [1])), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
    await expect(parseExportArchive(mk((d) => (d['engine_configs'] = ['{"a":1}', '{"b":1}'])), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
  });

  it('sans décision de progression, data.json est identique à celui d’avant (aucune clé nouvelle)', () => {
    expect(canonicalDataJson({ profile: null, weights: [], settings: {} })).toBe('{"body_weight":[],"profile":null,"settings":{}}');
  });
});

describe('export complet', () => {
  it('le CSV des décisions référence la configuration, qui figure une fois dans csv/engine_config.csv ; data.json est celui de l’export habituel', async () => {
    const list = Array.from({ length: 20 }, (_, i) => presc(CONFIG_A, `,"i":${String(i)}`));
    const data = DATA(list);
    const full = await buildFullExport(data, { date: DATE, sv: 25, appVersion: '0.31.2' });
    const files = new Map(readZip(full.bytes, IMPORT_ZIP_LIMITS).map((e) => [e.name, dec(e.data)] as const));
    const csv = files.get('csv/recommendation_decision.csv') ?? '';
    expect(csv).not.toContain('maxRepsForEstimate');
    expect(csv.match(/\$cfg:0/g)?.length).toBe(20);
    const ref = files.get('csv/engine_config.csv') ?? '';
    expect(ref.split('\r\n')[0]).toBe('ref;config');
    expect(ref).toContain(CONFIG_A.replace(/"/g, '""'));
    expect(ref.split('\r\n').filter(Boolean)).toHaveLength(2);
    const contenu = JSON.parse(files.get('contenu.json') ?? '{}') as { references?: { file: string }[] };
    expect(contenu.references?.map((r) => r.file)).toEqual(['csv/engine_config.csv']);
    const simple = await buildExportArchive(data, { date: DATE, sv: 25 });
    expect(files.get('data.json')).toBe(dec(readZip(simple.bytes, IMPORT_ZIP_LIMITS).find((e) => e.name === 'data.json')?.data));
    const parsed = await parseExportArchive(full.bytes, OPTS);
    expect(prescriptionsOf(parsed.data)).toEqual(list);
  });

  it('sans décision, aucun fichier engine_config.csv', async () => {
    const full = await buildFullExport({ profile: null, weights: [], settings: {} }, { date: DATE, sv: 25, appVersion: '0.31.2' });
    expect(readZip(full.bytes, IMPORT_ZIP_LIMITS).some((e) => e.name === 'csv/engine_config.csv')).toBe(false);
  });
});

/** DATA-0311 (relecture indépendante, défaut Important) : une archive hostile ne fait jamais gonfler la mémoire, elle est refusée à l'aperçu. */
describe('engine_configs : bornes de restauration', () => {
  const hostile = (config: string, count: number, extra = ''): Uint8Array => {
    const d = JSON.parse(canonicalDataJson(DATA([presc(CONFIG_A)]))) as Record<string, unknown>;
    d['engine_configs'] = [config];
    const one = (d['training'] as Record<string, Record<string, unknown>[]>)['recommendation_decision']?.[0] ?? {};
    (d['training'] as Record<string, unknown[]>)['recommendation_decision'] = Array.from({ length: count }, (_, i) => ({ ...one, id: uid(i), prescription: `{"activeConfig":"$cfg:0"${extra}}` }));
    return archiveOfJson(d);
  };
  const big = (n: number): string => `{"a":"${'x'.repeat(n)}"}`;

  it('DATA-0311 : une entrée de engine_configs de plus de 64 Kio est refusée', async () => {
    await expect(parseExportArchive(hostile(big(70_000), 1), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
  });

  it('DATA-0311 : une prescription restaurée de plus de 64 Kio est refusée dès sa restauration', async () => {
    await expect(parseExportArchive(hostile(big(60_000), 1, `,"n":"${'y'.repeat(6_000)}"`), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
  });

  it('DATA-0311 : un total restauré de plus de 128 Mio (entrée de 60 Kio, 2 500 décisions) est refusé sans construire les chaînes', async () => {
    const started = Date.now();
    await expect(parseExportArchive(hostile(big(60_000), 2_500), OPTS)).rejects.toMatchObject({ code: 'invalid-data' });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('DATA-0311 : une entrée de 60 Kio et quelques décisions restent acceptées par la restauration (borne, pas interdiction)', async () => {
    const parsed = await parseExportArchive(hostile(big(60_000), 3), OPTS);
    expect(prescriptionsOf(parsed.data)?.every((p) => typeof p === 'string' && p.length > 60_000)).toBe(true);
  });
});
