import { tTraining } from '../../i18n/trainingText';
import { Button } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { EquipmentView } from '../training/EquipmentView';
import { useTrainingData } from '../training/trainingState';

/**
 * PLUS-0324 (D-1020) : « Matériel » ouvert depuis Plus (profils de matériel, venus d'Entraînement). Même vue et mêmes données que
 * l'ancienne section ; chargé à la demande avec ses textes.
 */
export function PlusEquipment() {
  const container = useAppContainer();
  const { state, reload } = useTrainingData(container.data);
  if (state.status === 'ready') return <EquipmentView data={state.data} access={container.data} ids={container.ids} reload={reload} />;
  if (state.status === 'error') {
    return (
      <div role="alert" className="ct-training__error-block">
        <p>{tTraining('loadError')}</p>
        <Button variant="secondary" onClick={() => void reload()}>
          {tTraining('retry')}
        </Button>
      </div>
    );
  }
  return (
    <p className="ct-training__muted" role="status">
      {tTraining('loading')}
    </p>
  );
}
