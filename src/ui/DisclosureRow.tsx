import { useId, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Icon } from './Icon';
import './DisclosureRow.css';

export interface DisclosureRowProps {
  readonly title: string;
  /** Résumé court à droite (« 3 actifs »). */
  readonly summary?: string;
  /** Contenu replié : la ligne l'ouvre et le ferme (aria-expanded). Ignoré si `onOpen` est fourni. */
  readonly children?: ReactNode;
  readonly defaultOpen?: boolean;
  /** Navigation : la ligne appelle `onOpen` (pas d'aria-expanded). */
  readonly onOpen?: () => void;
  /** TODAY-0321 : prévient l'appelant de l'ouverture ou de la fermeture (ex. résumé replié affiché seulement quand la ligne est fermée). */
  readonly onToggle?: (open: boolean) => void;
  /** D-1423 : appelé avant de replier ; la ligne ne se referme que si `close` est lancé (voir `GuardedDisclosure`). */
  readonly beforeClose?: (close: () => void) => void;
}

/**
 * UI-0320b (BL-191, D-1013) : ligne « titre … résumé › » de 44 pt. Avec `children` elle déplie le contenu en dessous ; avec `onOpen` elle
 * navigue. Importé directement (`../../ui/DisclosureRow`), jamais par le barrel.
 *
 * @example
 * <DisclosureRow title={t('x.reminders')} summary="3 actifs">{details}</DisclosureRow>
 */
export function DisclosureRow({ title, summary, children, defaultOpen = false, onOpen, onToggle, beforeClose }: DisclosureRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const regionId = useId();
  const navigates = onOpen !== undefined;
  return (
    <div className="ct-disclosure">
      <button
        type="button"
        className="ct-disclosure__row"
        aria-expanded={navigates ? undefined : open}
        aria-controls={!navigates && open ? regionId : undefined}
        onClick={
          navigates
            ? onOpen
            : () => {
                const toggle = (): void => {
                  onToggle?.(!open);
                  setOpen((value) => !value);
                };
                if (open && beforeClose) beforeClose(toggle);
                else toggle();
              }
        }
      >
        <span className="ct-disclosure__title">{title}</span>
        {summary ? <span className="ct-disclosure__summary">{summary}</span> : null}
        <Icon icon={ChevronRight} size="md" className="ct-disclosure__chevron" />
      </button>
      {!navigates && open ? (
        <div id={regionId} className="ct-disclosure__content">
          {children}
        </div>
      ) : null}
    </div>
  );
}
