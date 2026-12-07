import type { ReactNode } from 'react';
import { useLayout } from './useLayout';

/**
 * UI-0320b (BL-191, D-1013 point 4) : rendu seulement sur la disposition PC (raccourcis clavier, consignes souris). Aucune consigne
 * propre au PC sur l'iPhone. Importé directement (`../../ui/PlatformOnly`), jamais par le barrel.
 *
 * @example
 * <DesktopOnly><Kbd keys="Ctrl+K" /></DesktopOnly>
 */
export function DesktopOnly({ children }: { readonly children: ReactNode }) {
  return useLayout() === 'pc' ? <>{children}</> : null;
}

/** UI-0320b : rendu seulement sur la disposition iPhone (geste tactile, réglage propre à l'appareil). Jamais sur le PC. */
export function PhoneOnly({ children }: { readonly children: ReactNode }) {
  return useLayout() === 'mobile' ? <>{children}</> : null;
}
