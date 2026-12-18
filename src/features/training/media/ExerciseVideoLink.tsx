import { useEffect, useId, useState } from 'react';
import type { ExerciseVideoLinkRepository } from '../../../db/repositories/exerciseVideoLinkRepository';
import type { Exercise } from '../../../domain/training';
import { effectiveVideoLink, normalizeVideoLink, VIDEO_LINK_MAX_LENGTH } from '../../../domain/training/videoLink';
import { tTrainingMedia } from '../../../i18n/trainingMediaText';
import { getVideoLinkOpener } from '../../../platform/videoLink';
import { Button } from '../../../ui/Button';

export type VideoLinksLoader = () => Promise<ExerciseVideoLinkRepository>;

export interface ExerciseVideoLinkProps {
  readonly exercise: Exercise;
  /** VIDEO-0340 (D-1195) : liens choisis par Ali (table publiée). Absent : seul le lien proposé du contenu compte. */
  readonly videoLinks?: VideoLinksLoader | undefined;
  /** VIDEO-0340 (D-1281) : saisie du lien, sur la fiche seulement (jamais en séance). */
  readonly editable?: boolean;
}

/** Lien choisi chargé, rattaché à son exercice (jamais celui de l'exercice précédent sous le nom du suivant). */
interface Chosen {
  readonly id: string;
  readonly url: string | null;
}

/**
 * VIDEO-0340 (D-1050, D-1074) : bouton « Voir la vidéo » sous l'illustration, dans le bloc à la demande `ExerciseMedia` (fiche et séance).
 * Le lien s'ouvre dans le navigateur du système (réseau requis, dit sous le bouton). Lien en vigueur : celui choisi par Ali, sinon celui proposé
 * par le contenu (D-1195). Sans lien ou sans ouvreur : pas de bouton. Échec d'ouverture : message visible, le bouton reste pour réessayer (aucun
 * échec silencieux). Textes validés par Ali (D-1197).
 *
 * D-1281 (Q-125 A), fiche seulement : « Changer le lien » ouvre le champ « Lien vidéo (https) » et « Enregistrer » ; « Revenir au lien proposé »
 * (exercice du contenu) ou « Retirer le lien » (exercice créé par Ali) quand un lien choisi existe. Un geste = une écriture ; adresse refusée ou
 * écriture en échec : dit à l'écran, rien n'est perdu de la saisie.
 */
export default function ExerciseVideoLink({ exercise, videoLinks, editable = false }: ExerciseVideoLinkProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<'invalid' | 'save' | null>(null);
  const [busy, setBusy] = useState(false);
  const noteId = useId();
  const fieldId = useId();

  useEffect(() => {
    if (videoLinks === undefined) return undefined;
    let live = true;
    videoLinks()
      .then((repo) => repo.list())
      .then(
        (links) => {
          if (live) setChosen({ id: exercise.id, url: links.get(exercise.id) ?? null });
        },
        // Lecture en échec : le lien proposé reste ; jamais de bouton muet (l'ouverture dit son propre échec).
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [videoLinks, exercise.id]);

  const chosenUrl = chosen !== null && chosen.id === exercise.id ? chosen.url : null;
  const url = effectiveVideoLink(exercise, chosenUrl);
  const opener = getVideoLinkOpener();
  const canEdit = editable && videoLinks !== undefined;

  const open = () => {
    if (url === null || opener === null) return;
    setFailedUrl(null);
    opener.open(url).then(
      () => undefined,
      () => setFailedUrl(url),
    );
  };

  const write = async (gesture: (repo: ExerciseVideoLinkRepository) => Promise<void>, next: string | null) => {
    if (videoLinks === undefined) return;
    setBusy(true);
    setError(null);
    try {
      await gesture(await videoLinks());
      setChosen({ id: exercise.id, url: next });
      setDraft(null);
    } catch {
      setError('save');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const next = normalizeVideoLink(draft ?? '');
    if (next === null) {
      setError('invalid');
      return;
    }
    void write((repo) => repo.set(exercise.id, next), next);
  };

  const revert = () => void write((repo) => repo.clear(exercise.id), null);

  const showOpen = url !== null && opener !== null;
  if (!showOpen && !canEdit) return null;
  return (
    <div className="ct-exmedia__video">
      {showOpen ? (
        <>
          <Button variant="secondary" ariaLabel={tTrainingMedia('videoOpenLabel', { name: exercise.nameFr })} describedBy={noteId} onClick={open}>
            {tTrainingMedia('videoOpen')}
          </Button>
          <p id={noteId} className="ct-exmedia__video-note">
            {tTrainingMedia('videoNetwork')}
          </p>
          {failedUrl === url ? (
            <p className="ct-exmedia__video-error" role="alert">
              {tTrainingMedia('videoFailed')}
            </p>
          ) : null}
        </>
      ) : null}
      {canEdit ? (
        <div className="ct-exmedia__video-edit">
          <div className="ct-exmedia__video-actions">
            <Button
              variant="secondary"
              expanded={draft !== null}
              disabled={busy}
              onClick={() => {
                setError(null);
                setDraft(draft === null ? (url ?? '') : null);
              }}
            >
              {tTrainingMedia('videoChange')}
            </Button>
            {chosenUrl !== null ? (
              <Button variant="secondary" disabled={busy} onClick={revert}>
                {tTrainingMedia(exercise.origin === 'custom' ? 'videoRemove' : 'videoRevert')}
              </Button>
            ) : null}
          </div>
          {draft !== null ? (
            <form
              className="ct-exmedia__video-form"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <label htmlFor={fieldId} className="ct-exmedia__video-label">
                {tTrainingMedia('videoField')}
              </label>
              <input
                id={fieldId}
                className="ct-exmedia__video-input"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={VIDEO_LINK_MAX_LENGTH}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                {tTrainingMedia('videoSave')}
              </Button>
            </form>
          ) : null}
          {error !== null ? (
            <p className="ct-exmedia__video-error" role="alert">
              {tTrainingMedia(error === 'invalid' ? 'videoInvalid' : 'videoSaveFailed')}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
