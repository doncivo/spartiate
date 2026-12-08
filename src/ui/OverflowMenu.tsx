import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { tDisclosure } from '../i18n/uiDisclosureText';
import type { ContextMenuItem } from './ContextMenu';
import { Icon } from './Icon';
import './ContextMenu.css';
import './OverflowMenu.css';

export interface OverflowMenuProps {
  /** Sujet des actions : le bouton se nomme « Plus d'actions : <sujet> ». */
  readonly subject: string;
  /** Mêmes éléments que le menu contextuel PC : le menu n'ajoute jamais d'action propre. */
  readonly items: readonly ContextMenuItem[];
}

/**
 * UI-0320b (BL-191, D-1013) : bouton ⋯ de 44 pt qui ouvre un menu (iPhone et PC, au toucher ou au clic). Réutilise le type d'élément et
 * l'aspect de `ContextMenu`. Clavier : Flèche bas sur le bouton ouvre ; dans le menu flèches, Début, Fin, Entrée, Échap (focus rendu au
 * bouton), Tab ferme et rend le focus au bouton (motif APG : le Tab natif repart de là). Importé directement (`../../ui/OverflowMenu`), jamais par le barrel.
 *
 * @example
 * <OverflowMenu subject={name} items={[{ id: 'edit', label: t('x.edit'), onSelect: edit }]} />
 */
export function OverflowMenu({ subject, items }: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLSpanElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (event: Event) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const close = (restore: boolean) => {
    setOpen(false);
    if (restore) button.current?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const entries = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = entries.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      entries[(index + step + entries.length) % entries.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      entries[event.key === 'Home' ? 0 : entries.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      close(true);
    }
  };

  return (
    <span className="ct-overflow" ref={root}>
      <button
        ref={button}
        type="button"
        className="ct-overflow__button"
        aria-label={tDisclosure('moreActionsLabel', { subject })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Icon icon={MoreHorizontal} size="md" />
      </button>
      {open ? (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={tDisclosure('moreActionsLabel', { subject })}
          className="ct-context-menu ct-overflow__menu"
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              aria-disabled={item.disabled === true ? 'true' : undefined}
              className="ct-context-menu__item"
              data-danger={item.danger ? 'true' : undefined}
              onClick={() => {
                if (item.disabled === true) return;
                close(true);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}
