import { useEffect, useMemo, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import { addDays } from '../../domain/localDate';
import { recommendationsOf } from '../../domain/review/weeklyRecommendations';
import { weeklyReview } from '../../domain/review/weeklyReview';
import type { FirstWeekday } from '../../domain/week';
import { recommendationRuleLine, recommendationText, reviewFileName, reviewMarkdown, reviewSourceLine, reviewText, reviewLastWeekTitle, reviewThemeName, reviewWeekLabel, tWeeklyReview, type WeeklyReviewPlainKey } from '../../i18n/weeklyReviewText';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { InfoTip } from '../../ui/InfoTip';
import './progressBlocks.css';
import { Button } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { copyText } from './copyText';
import { shareReviewText, type ReviewShareOutcome } from './reviewExport';
import { tWeekSummary } from '../../i18n/weekSummaryText';
import { loadWeekSummaryText } from './weekSummaryData';
import { loadWeeklyReview, REVIEW_TABLES, type ReviewLoaded } from './weeklyReviewData';
import './WeeklyReview.css';

/**
 * BILAN-029 : Progrès › Bilan de la semaine (§ 17.3, modèle de secours ; D-294, D-410). Bilan de la dernière semaine complète (réglage
 * « Début de semaine »), semaines précédentes recalculées à la demande, chaque phrase avec sa source ; export Markdown local. Bloc chargé à
 * la demande avec son catalogue de textes et sa règle (jamais dans le départ). PROG-0322 (lot 0.32, D-1013, D-1030) : bloc « Cette semaine » en tête
 * de Progrès › Séances ; faits en lignes, sources et règles derrière ⓘ, thèmes sans données regroupés en une ligne, thème sans conseil masqué,
 * semaines précédentes et Exporter derrière « › ». RESUME-0340 (BL-226, D-1054) : « Copier le résumé de la semaine » (séances seules, presse-papiers ;
 * emplacement, période et format tranchés par Ali : D-1231 à D-1237, docs/RESUME-0340.md).
 */

type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | ({ readonly status: 'ready' } & ReviewLoaded);
type ExportStatus = ReviewShareOutcome | 'failed' | null;

const EXPORT_TEXT: Readonly<Record<Exclude<ExportStatus, null>, WeeklyReviewPlainKey>> = {
  shared: 'exportShared',
  cancelled: 'exportCancelled',
  downloaded: 'exportDownloaded',
  failed: 'exportFailed',
};

export interface WeeklyReviewProps {
  /** Réglage « Début de semaine », lu par l'hôte (SectionNotice). */
  readonly firstWeekday?: FirstWeekday;
  /** Export ; défaut : feuille de partage du système, sinon téléchargement. */
  readonly share?: (text: string, fileName: string) => Promise<ReviewShareOutcome>;
  /** RESUME-0340 : copie du résumé ; défaut : presse-papiers du système. */
  readonly copy?: (text: string) => Promise<boolean>;
  /** RESUME-0340 : lecture du texte du résumé ; défaut : séances de la période (repositories). */
  readonly loadSummary?: typeof loadWeekSummaryText;
}

export function WeeklyReview({ firstWeekday = 'monday', share = shareReviewText, copy = copyText, loadSummary = loadWeekSummaryText }: WeeklyReviewProps) {
  const container = useAppContainer();
  const synced = useSyncedData(REVIEW_TABLES);
  const today = todayLocal(container.clock);
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(0);
  const [exportStatus, setExportStatus] = useState<ExportStatus>(null);
  // RESUME-0340 (D-1153) : texte préparé avant le geste, copié sans attente dans le clic (activation de l'utilisateur gardée dans WKWebView).
  const [summaryText, setSummaryText] = useState<string | 'failed' | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed' | null>(null);

  useEffect(() => {
    let live = true;
    loadWeeklyReview(container.data, today, firstWeekday).then(
      (loaded) => {
        if (live) setState({ status: 'ready', ...loaded });
      },
      () => {
        if (live) setState({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, today, synced, attempt, firstWeekday]);

  useEffect(() => {
    let live = true;
    loadSummary(container.data, today, firstWeekday).then(
      (text) => {
        if (live) setSummaryText(text);
      },
      () => {
        if (live) setSummaryText('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [container, today, synced, attempt, firstWeekday, loadSummary]);

  const onCopy = (): void => {
    if (summaryText === null || summaryText === 'failed') return;
    copy(summaryText).then(
      (ok) => setCopyStatus(ok ? 'copied' : 'failed'),
      () => setCopyStatus('failed'),
    );
  };

  const review = useMemo(() => {
    if (state.status !== 'ready') return null;
    const start = state.weeks[selected] ?? state.weeks[0];
    return start === undefined ? null : weeklyReview(state.data, start);
  }, [state, selected]);

  const recommendations = useMemo(() => (review === null ? [] : recommendationsOf(review.sentences)), [review]);

  const onExport = async (): Promise<void> => {
    if (review === null || state.status !== 'ready') return;
    try {
      setExportStatus(await share(reviewMarkdown(review, state.muscleName, recommendations), reviewFileName(review.weekStart)));
    } catch {
      setExportStatus('failed');
    }
  };

  // FIX-0323 (BL-235, D-1059) : le titre nomme la semaine affichée ; la dernière semaine complète est « Semaine dernière (jj/mm – jj/mm) ».
  const title = review === null ? tWeeklyReview('lastWeekTitleBare') : selected === 0 ? reviewLastWeekTitle(review.weekStart, review.weekEnd) : reviewWeekLabel(review.weekStart, review.weekEnd);
  const facts = review === null ? [] : review.sentences.filter((s) => s.kind !== 'insufficient');
  const missing = review === null ? [] : review.sentences.filter((s) => s.kind === 'insufficient');
  const given = recommendations.filter((r) => r.kind !== 'none');
  const reviewInfo = review === null ? '' : [tWeeklyReview('lead'), ...facts.map((s) => `${reviewText(s, state.status === 'ready' ? state.muscleName : (id) => id)} · ${reviewSourceLine(s)}`)].join('\n');
  const recInfo = [tWeeklyReview('recommendationsLead'), ...given.flatMap((r) => recommendationRuleLine(r) ?? [])].join('\n');

  return (
    <section className="ct-today__card ct-review ct-flat" aria-labelledby="ct-review-title">
      <div className="ct-pblock__head">
        <h2 id="ct-review-title" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        {review === null ? null : <InfoTip subject={title} text={reviewInfo} />}
      </div>
      {state.status === 'loading' ? (
        <p className="ct-today__muted" role="status">
          {tWeeklyReview('loading')}
        </p>
      ) : state.status === 'failed' ? (
        <div role="alert">
          <p className="ct-today__text">{tWeeklyReview('loadFailed')}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            {tWeeklyReview('retry')}
          </Button>
        </div>
      ) : review === null ? null : (
        <>
          {facts.length > 0 ? (
            <ul className="ct-review__list">
              {facts.map((s) => (
                <li key={s.theme} className="ct-review__line">
                  {reviewText(s, state.muscleName)}
                </li>
              ))}
            </ul>
          ) : null}
          {missing.length > 0 ? (
            <div className="ct-pblock__head ct-review__line ct-review__line--missing">
              <span>{tWeeklyReview('insufficientGroup', { themes: missing.map((s) => reviewThemeName(s.theme)).join(', ') })}</span>
              <InfoTip subject={tWeeklyReview('insufficientSubject')} text={missing.map((s) => reviewText(s, state.muscleName)).join('\n')} />
            </div>
          ) : null}
          <div className="ct-pblock__head">
            <h3 id="ct-review-recommendations" className="ct-review__week-title">
              {tWeeklyReview('recommendationsTitle')}
            </h3>
            <InfoTip subject={tWeeklyReview('recommendationsTitle')} text={recInfo} />
          </div>
          {given.length === 0 ? (
            <p className="ct-today__muted">{tWeeklyReview('recNone')}</p>
          ) : (
            <ul className="ct-review__list" aria-labelledby="ct-review-recommendations">
              {given.map((r) => (
                <li key={r.theme} className="ct-review__line">
                  {recommendationText(r, state.muscleName)}
                </li>
              ))}
            </ul>
          )}
          <div className="ct-review__actions">
            <Button variant="secondary" disabled={summaryText === null || summaryText === 'failed'} onClick={onCopy}>
              {tWeekSummary('copy')}
            </Button>
            <p className="ct-today__muted ct-review__status" role="status">
              {summaryText === 'failed' ? tWeekSummary('loadFailed') : copyStatus === null ? tWeekSummary('copyHint') : tWeekSummary(copyStatus === 'copied' ? 'copied' : 'copyFailed')}
            </p>
          </div>
          {selected === 0 ? null : (
            <div className="ct-review__actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(0);
                  setExportStatus(null);
                }}
              >
                {tWeeklyReview('backToLatest')}
              </Button>
            </div>
          )}
          <DisclosureRow title={tWeeklyReview('previousTitle')}>
            <div className="ct-review__actions">
              <Button variant="secondary" onClick={() => void onExport()}>
                {tWeeklyReview('export')}
              </Button>
              {exportStatus === null ? null : (
                <p className="ct-today__muted ct-review__status" role="status">
                  {tWeeklyReview(EXPORT_TEXT[exportStatus])}
                </p>
              )}
            </div>
            <ul className="ct-review__weeks" aria-label={tWeeklyReview('previousTitle')}>
              {state.weeks.slice(1).map((start, i) => (
                <li key={start}>
                  <button
                    type="button"
                    className="ct-review__week"
                    aria-pressed={selected === i + 1}
                    onClick={() => {
                      setSelected(i + 1);
                      setExportStatus(null);
                    }}
                  >
                    {reviewWeekLabel(start, addDays(start, 6))}
                  </button>
                </li>
              ))}
            </ul>
          </DisclosureRow>
        </>
      )}
    </section>
  );
}
