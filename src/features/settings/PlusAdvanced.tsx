import { useState } from 'react';
import { tPlus } from '../../i18n/plusText';
import { tPlusHome } from '../../i18n/plusHomeText';
import { SyncDetailsReset } from '../sync/SyncDetailsReset';
import { SyncSettingsSection, useSyncAvailable } from '../sync/SyncSettingsSection';
import { LinkRow } from './LinkRow';
import { usePlusOpen } from './PlusNav';

/**
 * PLUS-0324 (D-1018, D-1022) : zone « Avancé » en bas de Plus, en texte rouge : Repartir de zéro (EFFACER), Oublier le dossier iCloud Drive
 * (OUBLIER, dossier seul ou dossier et clé), Réinitialiser la synchronisation (RÉINITIALISER). Chaque action exige son mot tapé ; la synchro
 * elle-même ne change pas (mêmes appels qu'avant).
 */
export function PlusAdvanced() {
  const open = usePlusOpen();
  const syncAvailable = useSyncAvailable();
  // Après « Oublier », plus de dossier : « Réinitialiser » disparaît sans attendre le prochain cycle de la synchro.
  const [forgotten, setForgotten] = useState(false);
  return (
    <section className="ct-settings__card ct-flat ct-plus-advanced" role="region" aria-label={tPlusHome('advancedTitle')}>
      <h2 className="ct-settings__section ct-section-title" data-tone="danger">
        {tPlusHome('advancedTitle')}
      </h2>
      <LinkRow label={tPlus('resetRow')} tone="danger" onClick={() => open('reset')} />
      {syncAvailable && (
        <>
          <SyncSettingsSection heading={false} showStatus={false} showPairing={false} forget="only" onForgotten={() => setForgotten(true)} />
          {!forgotten && (
            <div data-tone="danger">
              <SyncDetailsReset part="action" />
            </div>
          )}
        </>
      )}
    </section>
  );
}

