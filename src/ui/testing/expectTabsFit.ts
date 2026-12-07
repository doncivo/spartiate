/**
 * UI-0320b (BL-191, D-1013 point 3) : vérifie qu'une rangée d'onglets tient dans la largeur donnée sans défilement caché.
 *
 * Limite jsdom : jsdom ne fait aucune mise en page (`scrollWidth` et `clientWidth` valent 0). Dans ce cas l'aide ESTIME la largeur
 * depuis les libellés (`estimateTabsWidth`, mêmes constantes que Tabs.css : 14 px semi-gras, 12 px de marge de chaque côté, 4 px d'écart,
 * 4 px de rembourrage de la barre). La preuve réelle revient aux e2e iphone (440 px, `scrollWidth <= clientWidth` mesurés dans le moteur).
 */
const CHAR_WIDTH_PX = 8; // estimation prudente d'un caractère à 14 px semi-gras
const TAB_PADDING_PX = 24;
const TAB_MIN_WIDTH_PX = 44;
const GAP_PX = 4;
const LIST_PADDING_PX = 8;

export function estimateTabsWidth(labels: readonly string[]): number {
  const tabs = labels.reduce((sum, label) => sum + Math.max(TAB_MIN_WIDTH_PX, label.length * CHAR_WIDTH_PX + TAB_PADDING_PX), 0);
  return tabs + Math.max(0, labels.length - 1) * GAP_PX + LIST_PADDING_PX;
}

export function expectTabsFit(container: HTMLElement, width = 440): void {
  const list = container.querySelector<HTMLElement>('[role="tablist"]');
  if (!list) throw new Error('expectTabsFit : aucune rangée [role="tablist"] dans le conteneur.');
  if (list.clientWidth > 0) {
    if (list.scrollWidth > list.clientWidth) {
      throw new Error(`Onglets : défilement caché à ${width} px (scrollWidth ${list.scrollWidth} > clientWidth ${list.clientWidth}).`);
    }
    return;
  }
  const labels = Array.from(list.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent ?? '');
  const estimated = estimateTabsWidth(labels);
  if (estimated > width) {
    throw new Error(`Onglets : largeur estimée ${estimated} px > ${width} px (jsdom, estimation par libellés) : ${labels.join(' | ')}.`);
  }
}
