import type { UnusualValues } from '../../domain/recovery';
import { tRecoveryFactors } from '../../i18n/recoveryFactorsText';
import { InfoTip } from '../../ui/InfoTip';

/**
 * Carte « valeurs inhabituelles, repos conseillé » (I6-01 point A, § 16.7) : affichage seul d'une valeur déjà calculée par `unusualValues`
 * (domaine). Texte seulement (la marque « ! » est décorative), aucun chiffre sur l'écran verrouillé (aucune notification), aucune hypothèse médicale.
 */
export function UnusualValuesCard({ values }: { readonly values: UnusualValues }) {
  return (
    <section className="ct-today__card ct-recovery ct-unusual" aria-labelledby="ct-unusual-title">
      <div className="ct-today__title-row">
        <h2 id="ct-unusual-title" className="ct-today__eyebrow ct-section-title">
          <span aria-hidden="true" className="ct-recovery__mark">
            !{' '}
          </span>
          {tRecoveryFactors('unusualTitle')}
        </h2>
        {/* TODAY-0321 (D-1013) : l'introduction et l'avertissement passent derrière ⓘ ; les raisons et le conseil restent visibles. */}
        <InfoTip subject={tRecoveryFactors('unusualTitle')} text={`${tRecoveryFactors('unusualLead')} ${tRecoveryFactors('unusualDisclaimer')}`} />
      </div>
      <ul className="ct-recovery__list">
        {values.reasons.map((reason) => (
          <li key={reason} className="ct-today__text">
            {tRecoveryFactors(reason === 'hrv_low' ? 'unusualHrvLow' : 'unusualRhrHigh')}
          </li>
        ))}
      </ul>
      <p className="ct-today__text">{tRecoveryFactors('unusualAdvice')}</p>
    </section>
  );
}
