import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { tDisclosure } from '../i18n/uiDisclosureText';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { useLayout } from './useLayout';
import './InfoTip.css';

export interface InfoTipProps {
  /** Sujet de l'explication : le bouton se nomme « Explication : <sujet> ». */
  readonly subject: string;
  /** Texte de l'explication (résolu par l'appelant, jamais en dur ici). */
  readonly text: string;
}

/**
 * UI-0320b (BL-191, D-1013 point 1) : bouton ⓘ de 44 pt ; l'explication ne s'affiche qu'à l'ouverture (clic ou toucher), plus aucun
 * paragraphe explicatif permanent. PC : bulle sous le bouton, Échap ou clic à l'extérieur ferment, focus rendu au bouton. iPhone : feuille
 * du bas (`Sheet`, piège à focus, Échap, bouton « Fermer »). Importé directement (`../../ui/InfoTip`), jamais par le barrel.
 *
 * @example
 * <InfoTip subject={t('x.title')} text={t('x.explanation')} />
 */
export function InfoTip({ subject, text }: InfoTipProps) {
  const pc = useLayout() === 'pc';
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLSpanElement>(null);
  const bubbleId = useId();

  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open || !pc) return undefined;
    const away = (event: Event) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, pc, close]);

  const label = tDisclosure('infoLabel', { subject });
  return (
    <span className="ct-info-tip" ref={root}>
      <button
        ref={button}
        type="button"
        className="ct-info-tip__button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open && pc ? bubbleId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon icon={Info} size="md" />
      </button>
      {open && pc ? (
        <span id={bubbleId} role="note" className="ct-info-tip__bubble">
          <span className="ct-info-tip__text">{text}</span>
          <button type="button" className="ct-info-tip__close" onClick={close}>
            {tDisclosure('close')}
          </button>
        </span>
      ) : null}
      {!pc ? (
        <Sheet open={open} onClose={close} label={label}>
          <p className="ct-info-tip__text">{text}</p>
          <button type="button" className="ct-info-tip__close" onClick={close}>
            {tDisclosure('close')}
          </button>
        </Sheet>
      ) : null}
    </span>
  );
}
