import { useState } from 'react';
import { todayLocal } from '../../domain/clock';
import { defaultReportMonth, reportMonths, type ReportMonth } from '../../domain/review/monthlyReport';
import type { FirstWeekday } from '../../domain/week';
import { formatReportMonth, tMonthlyReport } from '../../i18n/monthlyReportText';
import { logFailure } from '../../platform';
import { Button } from '../../ui';
import { InfoTip } from '../../ui/InfoTip';
import { useAppContainer } from '../app/AppContainerContext';
import { saveFile } from '../app/saveFile';
import './TrainingProgress.css';
import './progressBlocks.css';
import './MonthlyReportExport.css';

/**
 * PDF-0330 (BL-210, D-1102) : Progrès › Séances › Bilan mensuel. Choix du mois et « Exporter le PDF » ; le générateur (lecture, modèle,
 * mise en page, écrivain) est importé au clic seulement (ADR 0020). Enregistrement par `saveFile` (« Enregistrer sous » sur le PC,
 * « Enregistrer dans Fichiers » sur l'iPhone) ; annulation sans message ; tout échec est affiché avec son code et « Réessayer ».
 */

type Status = { readonly kind: 'idle' } | { readonly kind: 'busy' } | { readonly kind: 'saved' } | { readonly kind: 'failed'; readonly step: 'read' | 'write'; readonly code: string };

const SCOPE = 'monthly-report-export';

const codeOf = (error: unknown): string => {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'string' && /^[a-z0-9-]+$/i.test(code) ? code : 'generate';
};

export function MonthlyReportExport({ firstWeekday = 'monday' }: { readonly firstWeekday?: FirstWeekday }) {
  const container = useAppContainer();
  const today = todayLocal(container.clock);
  const months = reportMonths(today);
  const [month, setMonth] = useState<ReportMonth>(() => defaultReportMonth(today));
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const canSave = container.files.canSave();
  const title = tMonthlyReport('blockTitle');

  async function runExport(): Promise<void> {
    setStatus({ kind: 'busy' });
    let generated: { readonly name: string; readonly bytes: Uint8Array };
    try {
      const { generateMonthlyReport } = await import('./monthlyReport/generate');
      generated = await generateMonthlyReport(container.data, month, today, firstWeekday, container.clock.nowMs());
    } catch (error) {
      logFailure(SCOPE, error);
      setStatus({ kind: 'failed', step: 'read', code: codeOf(error) });
      return;
    }
    const outcome = await saveFile(container.files, { suggestedName: generated.name, mime: 'application/pdf', data: generated.bytes }, SCOPE);
    if (outcome.status === 'saved') setStatus({ kind: 'saved' });
    else if (outcome.status === 'cancelled') setStatus({ kind: 'idle' });
    else setStatus({ kind: 'failed', step: 'write', code: outcome.code });
  }

  const busy = status.kind === 'busy';
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-monthly">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-monthly" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        <InfoTip subject={title} text={tMonthlyReport('blockRule')} />
      </div>
      <p className="ct-today__text">{tMonthlyReport('blockText')}</p>
      {canSave ? (
        <>
          <label className="ct-tprogress__monthly">
            <span>{tMonthlyReport('monthLabel')}</span>
            <select value={month} disabled={busy} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatReportMonth(m)}
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" disabled={busy} onClick={() => void runExport()}>
            {busy ? tMonthlyReport('exporting') : tMonthlyReport('export')}
          </Button>
        </>
      ) : (
        <p className="ct-today__muted" role="status">
          {tMonthlyReport('unavailable')}
        </p>
      )}
      {status.kind === 'saved' ? (
        <p className="ct-today__muted" role="status">
          {tMonthlyReport('saved')}
        </p>
      ) : null}
      {status.kind === 'failed' ? (
        <div role="alert">
          <p className="ct-today__text">{tMonthlyReport(status.step === 'read' ? 'failedRead' : 'failedWrite', { code: status.code })}</p>
          <Button variant="secondary" onClick={() => void runExport()}>
            {tMonthlyReport('retry')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
