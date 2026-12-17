import { describe, expect, it } from 'vitest';
import type { ExportData, TrainingRow } from './archive';
import { buildSetsCsv, encodeSetsCsv, SETS_CSV_COLUMNS, SETS_CSV_FORMAT, setsCsvCell, setsCsvFileName, setsCsvInput, type SetsCsvFormat, type SetsCsvLabels } from './setsCsv';

/**
 * CSV-0340 (BL-227, D-1055) : export CSV des séances, une ligne par série. Mise en forme pure ; les tests tournent en Europe/Paris
 * (vitest.config.ts), donc l'heure locale d'un instant UTC d'hiver est UTC+1. Données inventées.
 */

const LABELS: SetsCsvLabels = {
  header: { date: 'date', heure: 'heure', seance: 'séance', exercice: 'exercice', serie: 'série', type: 'type', repetitions: 'répétitions', charge_kg: 'charge (kg)', duree_s: 'durée (s)', distance_m: 'distance (m)', rir: 'RIR', technique: 'technique', cote: 'côté' },
  kind: { warmup: 'échauffement', work: 'travail', drop: 'dégressive', partial: 'partielle', timed: 'chronométrée' },
  technique: { myo: 'myo-reps', rest_pause: 'rest-pause' },
  sides: (left, right) => `G ${String(left)} · D ${String(right)}`,
};

const workout = (id: string, values: Record<string, string | number | null>): TrainingRow => ({ id, values: { name: 'Séance', started_at: '2026-12-01T17:05:00.000Z', ended_at: '2026-12-01T18:00:00.000Z', ...values } });
const set = (id: string, values: Record<string, string | number | null>): TrainingRow => ({
  id,
  values: { workout_id: 'w1', exercise_id: 'e-bench', exercise_name: 'Développé couché', position: 0, set_kind: 'work', reps: 8, load_kg: 82.5, duration_sec: null, distance_m: null, rir: 2, done: 1, ...values },
});
const data = (workouts: TrainingRow[], sets: TrainingRow[]): ExportData => ({ profile: null, weights: [], settings: {}, training: { workout: workouts, workout_set: sets } });

const lines = (text: string): string[] => text.replace(/^\uFEFF/, '').split('\r\n');

describe('CSV-0340 : cellule CSV (échappement)', () => {
  const fmt: SetsCsvFormat = { ...SETS_CSV_FORMAT, separator: ';', decimal: ',' };
  it('texte simple inchangé ; vide pour null', () => {
    expect(setsCsvCell('Squat', fmt)).toBe('Squat');
    expect(setsCsvCell(null, fmt)).toBe('');
  });
  it('guillemets doublés et cellule entre guillemets', () => {
    expect(setsCsvCell('Tirage "bas"', fmt)).toBe('"Tirage ""bas"""');
  });
  it('séparateur ou retour à la ligne dans le texte : entre guillemets', () => {
    expect(setsCsvCell('Haut; bas', fmt)).toBe('"Haut; bas"');
    expect(setsCsvCell('ligne 1\nligne 2', fmt)).toBe('"ligne 1\nligne 2"');
    expect(setsCsvCell('a\rb', fmt)).toBe('"a\rb"');
    // La virgule n'est pas le séparateur ici : pas de guillemets.
    expect(setsCsvCell('Curl, marteau', fmt)).toBe('Curl, marteau');
    expect(setsCsvCell('Curl, marteau', { ...fmt, separator: ',' })).toBe('"Curl, marteau"');
  });
  it('texte qui commencerait une formule de tableur : apostrophe devant', () => {
    expect(setsCsvCell('=SOMME(A1)', fmt)).toBe("'=SOMME(A1)");
    expect(setsCsvCell('+1', fmt)).toBe("'+1");
    expect(setsCsvCell('-x', fmt)).toBe("'-x");
    expect(setsCsvCell('@x', fmt)).toBe("'@x");
  });
  it('nombres : virgule ou point décimal, jamais de notation scientifique', () => {
    expect(setsCsvCell(82.5, fmt)).toBe('82,5');
    expect(setsCsvCell(82.5, { ...fmt, decimal: '.' })).toBe('82.5');
    expect(setsCsvCell(100, fmt)).toBe('100');
    expect(setsCsvCell(0, fmt)).toBe('0');
    expect(setsCsvCell(1e-7, { ...fmt, decimal: '.' })).toBe('0.0000001');
    expect(setsCsvCell(1e21, fmt)).toBe('1000000000000000000000');
  });
  it('virgule décimale avec séparateur virgule : le nombre est mis entre guillemets', () => {
    expect(setsCsvCell(82.5, { ...fmt, separator: ',', decimal: ',' })).toBe('"82,5"');
  });
});

describe('CSV-0340 : fichier des séries', () => {
  it('en-tête dans l’ordre des colonnes, une ligne par série, CRLF, heure locale (Paris), virgule décimale, type en français', () => {
    const input = setsCsvInput(data([workout('w1', { name: 'Haut A' })], [set('s1', {}), set('s2', { position: 1, load_kg: 85, reps: 6, rir: 1 })]));
    const text = buildSetsCsv(input, LABELS);
    expect(text.startsWith('﻿')).toBe(true);
    expect(text.endsWith('\r\n')).toBe(true);
    expect(lines(text)).toEqual([
      'date;heure;séance;exercice;série;type;répétitions;charge (kg);durée (s);distance (m);RIR;technique;côté',
      '2026-12-01;18:05;Haut A;Développé couché;1;travail;8;82,5;;;2;;',
      '2026-12-01;18:05;Haut A;Développé couché;2;travail;6;85;;;1;;',
      '',
    ]);
    // MYO-0340 (Q-140 A, D-1314) : « technique » et « côté » ajoutées en fin de ligne, les 11 colonnes de D-1190 gardent leur place.
    expect(SETS_CSV_COLUMNS).toHaveLength(13);
  });

  it('ordre : séances par début croissant, séries par position ; numéro de série par exercice dans la séance', () => {
    const input = setsCsvInput(
      data(
        [workout('w2', { name: 'Bas', started_at: '2026-12-03T07:00:00.000Z' }), workout('w1', { name: 'Haut' })],
        [
          set('b', { workout_id: 'w2', exercise_id: 'e-squat', exercise_name: 'Squat', position: 0 }),
          set('a3', { position: 2, exercise_id: 'e-row', exercise_name: 'Rowing' }),
          set('a2', { position: 1 }),
          set('a1', { position: 0 }),
        ],
      ),
    );
    const rows = lines(buildSetsCsv(input, LABELS)).slice(1, -1).map((l) => l.split(';').slice(1, 5).join('|'));
    expect(rows).toEqual(['18:05|Haut|Développé couché|1', '18:05|Haut|Développé couché|2', '18:05|Haut|Rowing|1', '08:00|Bas|Squat|1']);
  });

  it('séance non terminée exclue ; série non faite exclue par défaut, incluse si demandé', () => {
    const input = setsCsvInput(data([workout('w1', {}), workout('w9', { ended_at: null })], [set('s1', {}), set('s2', { position: 1, done: 0 }), set('s9', { workout_id: 'w9' })]));
    expect(lines(buildSetsCsv(input, LABELS))).toHaveLength(3);
    expect(lines(buildSetsCsv(input, LABELS, { ...SETS_CSV_FORMAT, includeUndone: true }))).toHaveLength(4);
  });

  it('échauffements : inclus et nommés selon le format, exclus si demandé (le numéro de série suit les lignes écrites)', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('w', { set_kind: 'warmup', load_kg: 40 }), set('s1', { position: 1 })]));
    const withWarmup = lines(buildSetsCsv(input, LABELS, { ...SETS_CSV_FORMAT, includeWarmup: true }));
    expect(withWarmup[1]).toContain(';1;échauffement;8;40;');
    expect(withWarmup[2]).toContain(';2;travail;');
    const without = lines(buildSetsCsv(input, LABELS, { ...SETS_CSV_FORMAT, includeWarmup: false }));
    expect(without).toHaveLength(3);
    expect(without[1]).toContain(';1;travail;');
  });

  it('série chronométrée ou cardio : durée et distance, répétitions vides', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('t', { set_kind: 'timed', reps: null, load_kg: null, rir: null, duration_sec: 45, distance_m: 250.5 })]));
    expect(lines(buildSetsCsv(input, LABELS))[1]).toBe('2026-12-01;18:05;Séance;Développé couché;1;chronométrée;;;45;250,5;;;');
  });

  it('nom de séance et d’exercice saisis par l’utilisateur : échappés (séparateur, guillemets, formule)', () => {
    const input = setsCsvInput(data([workout('w1', { name: 'Push; "lourd"' })], [set('s1', { exercise_name: '=Curl' })]));
    expect(lines(buildSetsCsv(input, LABELS))[1]).toBe('2026-12-01;18:05;"Push; ""lourd""";\'=Curl;1;travail;8;82,5;;;2;;');
  });

  it('point décimal et séparateur virgule si le format le demande', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('s1', {})]));
    expect(lines(buildSetsCsv(input, LABELS, { ...SETS_CSV_FORMAT, separator: ',', decimal: '.' }))[1]).toBe('2026-12-01,18:05,Séance,Développé couché,1,travail,8,82.5,,,2,,');
  });

  it('aucune séance : en-tête seul ; archive sans entraînement acceptée', () => {
    expect(lines(buildSetsCsv(setsCsvInput({ profile: null, weights: [], settings: {} }), LABELS))).toHaveLength(2);
  });

  it('Q-140 A (D-1314) : technique de l’activation et de ses mini-séries ; côtés « G 10 · D 8 » (répétitions = côté le plus faible)', () => {
    const input = setsCsvInput(
      data(
        [workout('w1', {})],
        [
          set('a', { technique: 'myo', reps: 12, load_kg: 20 }),
          set('m', { position: 1, technique: 'myo', technique_parent_id: 'a', reps: 4, load_kg: 20, rir: null }),
          set('r', { position: 2, technique: 'rest_pause', reps: 6, rir: null }),
          set('g', { position: 3, exercise_id: 'e-lunge', exercise_name: 'Fente', reps: 8, load_kg: 16, rir: null, side_left: 10, side_right: 8 }),
        ],
      ),
    );
    expect(lines(buildSetsCsv(input, LABELS)).slice(1, -1).map((l) => l.split(';').slice(4).join(';'))).toEqual([
      '1;travail;12;20;;;2;myo-reps;',
      '2;travail;4;20;;;;myo-reps;',
      '3;travail;6;82,5;;;;rest-pause;',
      '1;travail;8;16;;;;;G 10 · D 8',
    ]);
  });

  it('relecture #354 (3) : série gauche/droite fusionnée hors ligne : répétitions = côté le plus faible, recalculé depuis les côtés', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('g', { reps: 10, load_kg: 16, rir: null, side_left: 12, side_right: 11 })]));
    expect(lines(buildSetsCsv(input, LABELS))[1]).toBe('2026-12-01;18:05;Séance;Développé couché;1;travail;11;16;;;;;G 12 · D 11');
  });

  it('technique inconnue (appareil plus récent) : valeur brute ; un seul côté renseigné : cellule vide', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('s1', { technique: 'cluster', side_left: 10, side_right: null })]));
    expect(lines(buildSetsCsv(input, LABELS))[1]).toBe('2026-12-01;18:05;Séance;Développé couché;1;travail;8;82,5;;;2;cluster;');
  });

  it('type inconnu (appareil plus récent) : valeur brute, jamais d’exception', () => {
    const input = setsCsvInput(data([workout('w1', {})], [set('s1', { set_kind: 'myo' })]));
    expect(lines(buildSetsCsv(input, LABELS))[1]).toContain(';1;myo;');
  });
});

describe('CSV-0340 : encodage et nom de fichier', () => {
  it('UTF-8 avec marque d’ordre des octets EF BB BF, accents en UTF-8', () => {
    const bytes = encodeSetsCsv('﻿é\r\n');
    expect([...bytes]).toEqual([0xef, 0xbb, 0xbf, 0xc3, 0xa9, 0x0d, 0x0a]);
  });
  it('sans marque si le format la retire', () => {
    const input = setsCsvInput(data([], []));
    const text = buildSetsCsv(input, LABELS, { ...SETS_CSV_FORMAT, bom: false });
    expect(text.startsWith('date;')).toBe(true);
  });
  it('nom : jour local de l’instant d’export', () => {
    expect(setsCsvFileName('2026-11-28T23:30:00.000Z')).toBe('spartiate-series-2026-11-29.csv');
    expect(setsCsvFileName('2026-11-28T10:00:00.000Z')).toBe('spartiate-series-2026-11-28.csv');
  });
});
