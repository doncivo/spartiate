import type { MeasurementKind } from '../../../domain/bodyProgress/measurements';
import type { BodyRatioKind } from '../../../domain/bodyProgress/ratios';
import type { MetricMean, MonthlyReport } from '../../../domain/review/monthlyReport';
import type { StrengthGroup, StrengthLevel } from '../../../domain/training/config';
import { tBodyProgress, type BodyProgressPlainKey } from '../../../i18n/bodyProgressText';
import {
  formatReportCreated,
  formatReportDay,
  formatReportMonth,
  formatReportNumber,
  formatReportShortDay,
  formatReportSigned,
  tMonthlyReport,
} from '../../../i18n/monthlyReportText';
import { tStrength, type StrengthPlainKey } from '../../../i18n/strengthText';
import type { FormattedNumber } from '../../../i18n/types';
import { isSingular } from '../../../i18n/plural';
import { formatLocaleNumber, formatMinutes } from '../../../i18n/units';
import { writePdf, type PdfBlock } from '../../../platform/pdf/writer';

/**
 * PDF-0330 (ADR 0020, D-1101) : mise en page du bilan mensuel. Textes de src/i18n, dates en français, heure en 24 h ; une section sans
 * donnée dit « Pas de données ce mois-ci. » (jamais un 0). Les octets sont écrits par `src/platform/pdf/writer.ts`.
 */

const ZONE_KEY: Readonly<Record<MeasurementKind, BodyProgressPlainKey>> = {
  neck: 'kind_neck',
  shoulders: 'kind_shoulders',
  chest: 'kind_chest',
  waist: 'kind_waist',
  hips: 'kind_hips',
  arm_left: 'kind_arm_left',
  arm_right: 'kind_arm_right',
  thigh_left: 'kind_thigh_left',
  thigh_right: 'kind_thigh_right',
  calf_left: 'kind_calf_left',
  calf_right: 'kind_calf_right',
};
const RATIO_KEY: Readonly<Record<BodyRatioKind, BodyProgressPlainKey>> = {
  waist_height: 'ratio_waist_height',
  shoulders_waist: 'ratio_shoulders_waist',
  waist_hips: 'ratio_waist_hips',
  chest_waist: 'ratio_chest_waist',
};
const GROUP_KEY: Readonly<Record<StrengthGroup, StrengthPlainKey>> = {
  chest: 'groupChest',
  back: 'groupBack',
  shoulders: 'groupShoulders',
  biceps: 'groupBiceps',
  triceps: 'groupTriceps',
  quads: 'groupQuads',
  hamstrings: 'groupHamstrings',
  glutes: 'groupGlutes',
};
const LEVEL_KEY: Readonly<Record<StrengthLevel, StrengthPlainKey>> = {
  beginner: 'levelBeginner',
  novice: 'levelNovice',
  intermediate: 'levelIntermediate',
  advanced: 'levelAdvanced',
  elite: 'levelElite',
};

export interface RenderContext {
  readonly muscleName: (id: string) => string;
  /** Instant de création (ms), écrit en date et heure locales. */
  readonly createdMs: number;
}

const heading = (text: string): PdfBlock => ({ kind: 'heading', text });
const text = (value: string, muted = false): PdfBlock => ({ kind: 'text', text: value, muted });
const row = (label: string, value: string): PdfBlock => ({ kind: 'row', label, value });
const empty = (): PdfBlock => text(tMonthlyReport('empty'), true);
const kg = (n: number): string => tMonthlyReport('weightKg', { kg: formatReportNumber(n) });
// Relecture #375 (2) : volume au dixième (D-1342) ; accord par la règle unique d'isSingular (singulier sous 2), comme Progrès et la revue.
const sets = (n: number): string => tMonthlyReport(isSingular(n) ? 'setOne' : 'setMany', { n: formatReportNumber(n) });

function metric(label: string, m: MetricMean | null, value: (m: MetricMean) => string): PdfBlock {
  return row(label, m === null ? tMonthlyReport('notMeasured') : value(m));
}

/** Blocs du bilan, dans l'ordre de D-1101. */
export function monthlyReportBlocks(report: MonthlyReport, ctx: RenderContext): PdfBlock[] {
  const b = report.bounds;
  const created = formatReportCreated(ctx.createdMs);
  const blocks: PdfBlock[] = [
    { kind: 'title', text: tMonthlyReport('title', { month: formatReportMonth(b.month) }) },
    text(b.partial ? tMonthlyReport('periodPartial', { end: formatReportDay(b.end) }) : tMonthlyReport('period', { start: formatReportDay(b.start), end: formatReportDay(b.end) })),
    text(tMonthlyReport('generated', created), true),
  ];

  blocks.push(heading(tMonthlyReport('weightTitle')));
  const w = report.weight;
  if (w.status === 'empty') blocks.push(empty());
  else {
    blocks.push(row(tMonthlyReport('weightAt', { date: formatReportDay(w.startDate) }), kg(w.startKg)));
    if (w.endDate !== w.startDate) blocks.push(row(tMonthlyReport('weightAt', { date: formatReportDay(w.endDate) }), kg(w.endKg)));
    blocks.push(w.deltaKg === null ? text(tMonthlyReport('weightDeltaNone'), true) : row(tMonthlyReport('weightDelta'), tMonthlyReport('weightKg', { kg: formatReportSigned(w.deltaKg) })));
    blocks.push(row(tMonthlyReport('weightCount'), String(w.weighIns)));
  }

  blocks.push(heading(tMonthlyReport('bodyTitle')));
  const body = report.body;
  if (body.status === 'empty') blocks.push(empty());
  else {
    if (body.measurements.length === 0) blocks.push(text(tMonthlyReport('bodyNoMeasure'), true));
    for (const m of body.measurements) {
      const value = formatReportNumber(m.value);
      blocks.push(
        row(
          tMonthlyReport('bodyMeasure', { zone: tBodyProgress(ZONE_KEY[m.kind]), date: formatReportShortDay(m.date) }),
          m.delta === null ? tMonthlyReport('bodyCm', { value }) : tMonthlyReport('bodyCmDelta', { value, delta: formatReportSigned(m.delta) }),
        ),
      );
    }
    blocks.push({ kind: 'space' }, text(tMonthlyReport('bodyRatios')));
    if (body.ratios.length === 0) blocks.push(text(tMonthlyReport('bodyNoRatio'), true));
    for (const r of body.ratios) {
      const value = formatReportNumber(r.value, 2);
      blocks.push(row(tBodyProgress(RATIO_KEY[r.kind]), r.delta === null ? value : tMonthlyReport('bodyRatioDelta', { value, delta: formatReportSigned(r.delta, 2) })));
    }
  }

  blocks.push(heading(tMonthlyReport('strengthTitle')));
  const s = report.strength;
  if (s.status === 'empty') blocks.push(empty());
  else if (s.status === 'unknown') blocks.push(text(tMonthlyReport(s.reason === 'noSex' ? 'strengthNoSex' : 'strengthNoBodyweight'), true));
  else {
    blocks.push(text(tMonthlyReport('strengthAtEnd'), true));
    blocks.push(row(tMonthlyReport('strengthGlobal'), s.global === null ? tMonthlyReport('unknown') : tMonthlyReport('strengthScore', { score: s.global.score, level: tStrength(LEVEL_KEY[s.global.level]) })));
    blocks.push(row(tMonthlyReport('strengthBodyweight'), kg(s.bodyweightKg)));
    for (const g of s.groups) {
      const label = tStrength(GROUP_KEY[g.group]);
      blocks.push(
        g.score === null || g.level === null
          ? row(label, tMonthlyReport('unknown'))
          : { kind: 'bar', label: g.liftName === null ? label : `${label} (${g.liftName})`, value: tMonthlyReport('strengthScore', { score: g.score, level: tStrength(LEVEL_KEY[g.level]) }), ratio: g.score / 100 },
      );
    }
  }

  blocks.push(heading(tMonthlyReport('trainingTitle')));
  const t = report.training;
  if (t.status === 'empty') blocks.push(empty());
  else {
    blocks.push(row(tMonthlyReport('trainingSessions'), String(t.sessions)));
    blocks.push(
      t.adherence === null
        ? text(tMonthlyReport('trainingAdherenceNone'), true)
        : row(tMonthlyReport(t.adherence.weeks <= 1 ? 'trainingAdherenceOne' : 'trainingAdherence', { weeks: t.adherence.weeks, date: formatReportDay(t.adherenceUntil) }), tMonthlyReport('trainingAdherenceValue', { percent: t.adherence.percent, done: t.adherence.done, planned: t.adherence.planned })),
    );
    blocks.push({ kind: 'space' }, text(tMonthlyReport('trainingVolume')));
    if (t.volume.length === 0) blocks.push(text(tMonthlyReport('trainingVolumeNone'), true));
    const max = Math.max(1, ...t.volume.map((v) => v.sets));
    for (const v of t.volume) blocks.push({ kind: 'bar', label: ctx.muscleName(v.muscleId), value: sets(v.sets), ratio: v.sets / max });
  }

  blocks.push(heading(tMonthlyReport('nutritionTitle')));
  const n = report.nutrition;
  if (n.status === 'empty') blocks.push(empty());
  else {
    const grams = (g: number | null): string => (g === null ? tMonthlyReport('unknown') : tMonthlyReport('nutritionGrams', { n: formatLocaleNumber(Math.round(g)) as FormattedNumber }));
    blocks.push(
      row(tMonthlyReport('nutritionDays'), String(n.days)),
      row(tMonthlyReport('nutritionKcal'), tMonthlyReport('nutritionKcalValue', { n: formatLocaleNumber(Math.round(n.kcal)) as FormattedNumber })),
      row(tMonthlyReport('nutritionProtein'), grams(n.proteinG)),
      row(tMonthlyReport('nutritionFat'), grams(n.fatG)),
      row(tMonthlyReport('nutritionCarb'), grams(n.carbG)),
    );
  }

  blocks.push(heading(tMonthlyReport('recoveryTitle')));
  const r = report.recovery;
  if (r.status === 'empty') blocks.push(empty());
  else {
    blocks.push(
      metric(tMonthlyReport('recoveryScore'), r.recovery, (m) => tMonthlyReport('recoveryScoreValue', { n: m.mean, measured: m.measured })),
      metric(tMonthlyReport('recoveryHrv'), r.hrv, (m) => tMonthlyReport('recoveryHrvValue', { n: m.mean, measured: m.measured })),
      metric(tMonthlyReport('recoveryRestingHr'), r.restingHr, (m) => tMonthlyReport('recoveryRestingHrValue', { n: m.mean, measured: m.measured })),
      metric(tMonthlyReport('recoverySleep'), r.sleepMinutes, (m) => tMonthlyReport(m.measured <= 1 ? 'recoverySleepValueOne' : 'recoverySleepValue', { duration: formatMinutes(m.mean), measured: m.measured })),
    );
  }

  blocks.push(heading(tMonthlyReport('recordsTitle')));
  const rec = report.records;
  if (rec.status === 'noSession') blocks.push(text(tMonthlyReport('recordsNoSession'), true));
  else if (rec.items.length === 0) blocks.push(text(tMonthlyReport('recordsNone')));
  else {
    for (const item of rec.items) {
      const value = formatReportNumber(item.value);
      blocks.push(row(tMonthlyReport('recordLine', { date: formatReportShortDay(item.day), name: item.exerciseName }), tMonthlyReport(item.kind === 'load' ? 'recordLoad' : 'recordSetVolume', { value })));
    }
  }
  return blocks;
}

/** Octets du PDF du bilan. */
export function renderMonthlyReportPdf(report: MonthlyReport, ctx: RenderContext): Uint8Array {
  return writePdf({
    title: tMonthlyReport('docTitle', { month: formatReportMonth(report.bounds.month) }),
    blocks: monthlyReportBlocks(report, ctx),
    footer: (page, pages) => tMonthlyReport('footer', { page, pages }),
  });
}

/** Nom proposé du fichier : `spartiate-bilan-AAAA-MM.pdf`. */
export const monthlyReportFileName = (month: string): string => `spartiate-bilan-${month}.pdf`;
