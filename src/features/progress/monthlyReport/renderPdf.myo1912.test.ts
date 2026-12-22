import { describe, expect, it } from 'vitest';
import type { MonthlyReport } from '../../../domain/review/monthlyReport';
import type { LocalDate } from '../../../domain/types';
import { isSingular } from '../../../i18n/plural';
import { monthlyReportBlocks } from './renderPdf';

/**
 * MYO-1912 (relecture #375, 2) : volume au dixième depuis D-1342 (part des mini-séries, ⅔ depuis D-1353). Le bilan du mois accorde « série » par la règle unique de
 * tPlural / isSingular (singulier sous 2, usage français), comme l'équilibre des mouvements et la revue de la semaine. Modèle inventé.
 */

const D = (s: string): LocalDate => s as LocalDate;
const report = (volume: { muscleId: string; sets: number }[]): MonthlyReport => ({
  bounds: { month: '2026-11', start: D('2026-11-01'), end: D('2026-11-30'), partial: false },
  weight: { status: 'empty' },
  body: { status: 'empty' },
  strength: { status: 'empty' },
  training: { status: 'ready', sessions: 2, adherence: null, adherenceUntil: D('2026-11-29'), volume },
  nutrition: { status: 'empty' },
  recovery: { status: 'empty' },
  records: { status: 'noSession' },
});
const barValue = (n: number): string | undefined => {
  const bar = monthlyReportBlocks(report([{ muscleId: 'chest', sets: n }]), { muscleName: (id) => id, createdMs: 0 }).find((b) => b.kind === 'bar');
  return bar !== undefined && 'value' in bar ? String(bar.value) : undefined;
};

describe('bilan du mois : accord de « série » sur un volume au dixième (relecture #375, 2)', () => {
  it('1,3 et 1,7 série (singulier sous 2), 2 séries, 0 série : même règle qu’isSingular', () => {
    expect(barValue(1.3)).toBe('1,3 série');
    expect(barValue(1.7)).toBe('1,7 série');
    expect(barValue(2)).toBe('2 séries');
    for (const n of [0, 1, 1.3, 1.7, 2, 3.5]) expect(barValue(n)?.endsWith(isSingular(n) ? 'série' : 'séries'), String(n)).toBe(true);
  });
});
