/**
 * RESUME-0340 (D-1152) : copie d'un texte dans le presse-papiers du système, sur l'appareil, sans réseau. Presse-papiers asynchrone
 * (`navigator.clipboard.writeText`) d'abord ; sinon (WebView qui le refuse) zone de texte hors écran sélectionnée puis `execCommand('copy')`,
 * même repli que le diagnostic de démarrage. Rend false si aucune voie n'a abouti : l'échec est dit à l'écran, jamais silencieux.
 * Appelé dans le geste de l'utilisateur, sans attente avant (D-1153). Copie dans WKWebView de l'iPhone : non vérifiée (capability-matrix).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refus du presse-papiers asynchrone : repli ci-dessous.
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.appendChild(area);
  try {
    area.select();
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
