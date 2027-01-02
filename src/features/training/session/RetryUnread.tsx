import { Button } from '../../../ui';

/** État d'une lecture de filtre (gênes, exercices écartés) : lue ou en cours d'ouverture, en échec, ou relue après « Réessayer ». */
export type ReadState = 'ok' | 'unread' | 'retrying';

export interface RetryUnreadProps {
  readonly reading: boolean;
  readonly disabled: boolean;
  readonly readingLabel: string;
  readonly retryLabel: string;
  readonly noteClassName: string;
  readonly onRetry: () => void;
}

/**
 * D-1444 (Q-257 B) : « Réessayer » des lectures en échec (séance proposée, remplacement). Pendant l'essai, « Lecture… » est annoncé par une zone
 * toujours montée ; le bouton reste focalisable mais sans effet (pas de double appui, focus gardé si la lecture échoue encore).
 */
export function RetryUnread({ reading, disabled, readingLabel, retryLabel, noteClassName, onRetry }: RetryUnreadProps) {
  return (
    <div>
      <div role="status">{reading ? <p className={noteClassName}>{readingLabel}</p> : null}</div>
      <Button variant="secondary" disabled={disabled} ariaDisabled={reading} ariaBusy={reading} onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}
