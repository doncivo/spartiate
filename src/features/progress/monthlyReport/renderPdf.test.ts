import { beforeAll, describe, expect, it } from 'vitest';
import type { MonthlyReport } from '../../../domain/review/monthlyReport';
import { PDF_IMPORT_LIMITS } from '../../../domain/training/pdfImport';
import type { LocalDate } from '../../../domain/types';
import { tMonthlyReport } from '../../../i18n/monthlyReportText';
import { extractPdfText } from '../../../platform/pdf';
import { monthlyReportBlocks, monthlyReportFileName, renderMonthlyReportPdf } from './renderPdf';

/** PDF-0330 (BL-210, D-1101) : PDF du bilan mensuel relu par pdf.js réel. Modèles inventés. */

beforeAll(async () => {
  (globalThis as Record<string, unknown>)['pdfjsWorker'] = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
});

const D = (s: string): LocalDate => s as LocalDate;
const CREATED = new Date(2026, 11, 15, 21, 7).getTime();
const ctx = { muscleName: (id: string) => ({ chest: 'Pectoraux', triceps: 'Triceps' })[id] ?? id, createdMs: CREATED };

const EMPTY: MonthlyReport = {
  bounds: { month: '2026-11', start: D('2026-11-01'), end: D('2026-11-30'), partial: false },
  weight: { status: 'empty' },
  body: { status: 'empty' },
  strength: { status: 'empty' },
  training: { status: 'empty' },
  nutrition: { status: 'empty' },
  recovery: { status: 'empty' },
  records: { status: 'noSession' },
};

const FULL: MonthlyReport = {
  bounds: { month: '2026-11', start: D('2026-11-01'), end: D('2026-11-30'), partial: false },
  weight: { status: 'ready', startKg: 80.6, endKg: 79.9, startDate: D('2026-11-02'), endDate: D('2026-11-29'), deltaKg: -0.7, weighIns: 12 },
  body: {
    status: 'ready',
    measurements: [{ kind: 'waist', value: 84.5, date: D('2026-11-20'), delta: -1.5, from: D('2026-10-25') }],
    ratios: [{ kind: 'waist_height', value: 0.47, delta: -0.01 }],
  },
  strength: {
    status: 'ready',
    global: { score: 58, level: 'intermediate', counted: 1 },
    bodyweightKg: 80.2,
    groups: [
      { group: 'chest', score: 58, level: 'intermediate', liftName: 'Développé couché à la barre' },
      { group: 'back', score: null, level: null, liftName: null },
    ],
  },
  training: { status: 'ready', sessions: 7, adherence: { percent: 88, done: 7, planned: 8, weeks: 4 }, adherenceUntil: D('2026-11-29'), volume: [{ muscleId: 'chest', sets: 7 }, { muscleId: 'triceps', sets: 3.5 }] },
  nutrition: { status: 'ready', days: 20, kcal: 2501, proteinG: 150, fatG: null, carbG: 280 },
  recovery: { status: 'ready', recovery: { mean: 71, measured: 25 }, hrv: null, restingHr: { mean: 53, measured: 25 }, sleepMinutes: { mean: 432, measured: 24 } },
  records: { status: 'ready', items: [{ day: D('2026-11-20'), exerciseName: 'Squat à la barre', kind: 'load', value: 120 }] },
};

async function textOf(report: MonthlyReport): Promise<{ bytes: Uint8Array; text: string; pages: number }> {
  const bytes = renderMonthlyReportPdf(report, ctx);
  const result = await extractPdfText(bytes, PDF_IMPORT_LIMITS);
  if (!('pages' in result)) throw new Error(`refus : ${JSON.stringify(result)}`);
  return { bytes, pages: result.pages.length, text: result.pages.flat().join('\n').replace(/[\u00a0\u202f]/g, ' ') };
}

const SECTIONS = ['weightTitle', 'bodyTitle', 'strengthTitle', 'trainingTitle', 'nutritionTitle', 'recoveryTitle', 'recordsTitle'] as const;

describe('PDF du bilan mensuel', () => {
  it('Given un mois rempli, Then %PDF, titre, période, création en 24 h, sept sections dans l’ordre et leurs valeurs ; ni NaN ni undefined', async () => {
    const { bytes, text } = await textOf(FULL);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    expect(text).toContain('Bilan de Novembre 2026');
    expect(text).toContain('Du 1er novembre 2026 au 30 novembre 2026.');
    expect(text).toContain('Créé le 15 décembre 2026 à 21:07');
    const positions = SECTIONS.map((k) => text.indexOf(tMonthlyReport(k)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    for (const value of ['80,6 kg', '79,9 kg', '-0,7 kg', 'Tour de taille', '84,5 cm (-1,5 cm)', '0,47 (-0,01 sur 4 semaines)', '58 · Intermédiaire', 'Développé couché à la barre', '80,2 kg', '88 % (7 sur 8)', '7 séries', '3,5 séries', '2 501 kcal', '150 g', '71 sur 100', 'non mesuré', '53 bpm', '7 h 12', 'Squat à la barre', 'charge 120 kg']) {
      expect(text, value).toContain(value);
    }
    for (const bad of ['NaN', 'undefined', 'null', 'Infinity', '{']) expect(text, bad).not.toContain(bad);
  });

  it('Given un mois sans donnée, Then chaque section dit « Pas de données ce mois-ci. » ou « Aucune séance ce mois-ci. », jamais un 0', async () => {
    const { text } = await textOf(EMPTY);
    for (const k of SECTIONS) expect(text).toContain(tMonthlyReport(k));
    expect(text.split(tMonthlyReport('empty')).length - 1).toBe(6);
    expect(text).toContain(tMonthlyReport('recordsNoSession'));
    expect(text).not.toMatch(/\b0 (kg|kcal|g|séries?)\b/);
    for (const bad of ['NaN', 'undefined', 'null']) expect(text).not.toContain(bad);
  });

  it('Given le mois en cours, Then « Mois en cours, arrêté au … » ; Given un mois avec séances sans record, Then « Aucun record ce mois-ci. »', async () => {
    const { text } = await textOf({ ...EMPTY, bounds: { month: '2026-12', start: D('2026-12-01'), end: D('2026-12-15'), partial: true }, records: { status: 'ready', items: [] } });
    expect(text).toContain('Mois en cours, arrêté au 15 décembre 2026.');
    expect(text).toContain(tMonthlyReport('recordsNone'));
  });

  it('Given Strength Score inconnu faute de profil, Then la raison est dite', () => {
    const blocks = monthlyReportBlocks({ ...EMPTY, strength: { status: 'unknown', reason: 'noSex' } }, ctx);
    expect(blocks).toContainEqual({ kind: 'text', text: tMonthlyReport('strengthNoSex'), muted: true });
  });

  it('nom proposé : spartiate-bilan-AAAA-MM.pdf', () => {
    expect(monthlyReportFileName('2026-11')).toBe('spartiate-bilan-2026-11.pdf');
  });
});
