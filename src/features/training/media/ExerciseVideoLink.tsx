import { useId, useState } from 'react';
import type { Exercise } from '../../../domain/training';
import { exerciseVideoLink } from '../../../domain/training/videoLink';
import { tTrainingMedia } from '../../../i18n/trainingMediaText';
import { getVideoLinkOpener } from '../../../platform/videoLink';
import { Button } from '../../../ui/Button';

/**
 * VIDEO-0340 (D-1050, D-1074) : bouton « Voir la vidéo » sous l'illustration, dans le bloc à la demande `ExerciseMedia` (fiche et séance).
 * Le lien s'ouvre dans le navigateur du système (réseau requis, dit sous le bouton). Sans lien retenu ou sans ouvreur :
 * rien. Échec d'ouverture : message visible, le bouton reste pour réessayer (aucun échec silencieux). Textes validés par Ali (D-1197).
 */
export default function ExerciseVideoLink({ exercise }: { readonly exercise: Exercise }) {
  // Revue : l'échec est rattaché au lien, jamais affiché sous l'exercice suivant si le bloc est réutilisé.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const noteId = useId();
  const url = exerciseVideoLink(exercise);
  const opener = getVideoLinkOpener();
  if (url === null || opener === null) return null;
  const open = () => {
    setFailedUrl(null);
    opener.open(url).then(
      () => undefined,
      () => setFailedUrl(url),
    );
  };
  return (
    <div className="ct-exmedia__video">
      <Button variant="secondary" ariaLabel={tTrainingMedia('videoOpenLabel', { name: exercise.nameFr })} describedBy={noteId} onClick={open}>
        {tTrainingMedia('videoOpen')}
      </Button>
      <p id={noteId} className="ct-exmedia__video-note">{tTrainingMedia('videoNetwork')}</p>
      {failedUrl === url ? (
        <p className="ct-exmedia__video-error" role="alert">
          {tTrainingMedia('videoFailed')}
        </p>
      ) : null}
    </div>
  );
}
