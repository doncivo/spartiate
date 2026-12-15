import { monthlyReport, type ReportMonth } from '../../../domain/review/monthlyReport';
import type { LocalDate } from '../../../domain/types';
import type { FirstWeekday } from '../../../domain/week';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { loadMonthlyReport } from './monthlyReportData';
import { monthlyReportFileName, renderMonthlyReportPdf } from './renderPdf';

/**
 * PDF-0330 (ADR 0020) : point d'entrée du générateur, importé dynamiquement au clic sur « Exporter le PDF » : lecture, modèle, mise en page
 * et écrivain forment un bloc à part, jamais dans le départ ni dans le bloc de Progrès › Séances. Aucun appel réseau.
 */
export interface GeneratedReport {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export async function generateMonthlyReport(access: DataAccess, month: ReportMonth, today: LocalDate, firstWeekday: FirstWeekday, createdMs: number): Promise<GeneratedReport> {
  const loaded = await loadMonthlyReport(access, month, today, firstWeekday);
  const report = monthlyReport(loaded.input);
  return { name: monthlyReportFileName(month), bytes: renderMonthlyReportPdf(report, { muscleName: loaded.muscleName, createdMs }) };
}
