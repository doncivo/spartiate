/**
 * VIDEO-0340 (D-1050, D-1130) : lien vidéo d'un exercice, ouvert dans le navigateur du système (aucune vidéo copiée dans l'app).
 * Seule une adresse `https:` absolue, sans identifiant ni espace, d'au plus `VIDEO_LINK_MAX_LENGTH` caractères est retenue ; toute autre valeur
 * donne `null` (aucun bouton, jamais un bouton qui échoue). Pur : aucun appel réseau, aucune dépendance Tauri ni React.
 */
export const VIDEO_LINK_MAX_LENGTH = 2048;

export function normalizeVideoLink(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text === '' || text.length > VIDEO_LINK_MAX_LENGTH || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname === '' || url.username !== '' || url.password !== '') return null;
  return text;
}

/** Lien vidéo d'un exercice (champ `videoUrl`, facultatif), normalisé ; `null` si absent ou invalide. */
export function exerciseVideoLink(exercise: { readonly videoUrl?: string | null }): string | null {
  return normalizeVideoLink(exercise.videoUrl ?? null);
}

/**
 * Lien effectif d'un exercice (D-1194, D-1195) : celui choisi par Ali (table publiée `exercise_video_link`) s'il est valide, sinon le lien proposé du
 * contenu (`videoUrl`) ; ni l'un ni l'autre : `null` (aucun bouton).
 */
export function effectiveVideoLink(exercise: { readonly videoUrl?: string | null }, chosen: string | null | undefined): string | null {
  return normalizeVideoLink(chosen ?? null) ?? exerciseVideoLink(exercise);
}
