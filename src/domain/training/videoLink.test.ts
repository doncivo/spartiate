import { describe, expect, it } from 'vitest';
import { effectiveVideoLink, exerciseVideoLink, normalizeVideoLink, VIDEO_LINK_MAX_LENGTH } from './videoLink';

// VIDEO-0340 (D-1050, D-1130) : un lien vidéo n'est retenu que s'il est une adresse https lisible ; sinon aucun bouton (jamais un bouton qui échoue).

describe('normalizeVideoLink', () => {
  it('garde une adresse https, espaces de bord retirés', () => {
    expect(normalizeVideoLink('  https://www.youtube.com/watch?v=abc  ')).toBe('https://www.youtube.com/watch?v=abc');
    expect(normalizeVideoLink('https://youtu.be/abc')).toBe('https://youtu.be/abc');
  });

  it('refuse tout autre schéma (http, javascript, file, data, asset) et toute adresse relative', () => {
    for (const raw of ['http://www.youtube.com/watch?v=abc', 'javascript:alert(1)', 'file:///C:/video.mp4', 'data:text/html,x', 'asset://localhost/x', '/watch?v=abc', 'www.youtube.com/watch?v=abc']) {
      expect(normalizeVideoLink(raw), raw).toBeNull();
    }
  });

  it('refuse un identifiant dans l’adresse, un espace intérieur, une adresse trop longue, une valeur vide ou non textuelle', () => {
    expect(normalizeVideoLink('https://user:secret@example.com/v')).toBeNull();
    expect(normalizeVideoLink('https://example.com/une vidéo')).toBeNull();
    expect(normalizeVideoLink(`https://example.com/${'a'.repeat(VIDEO_LINK_MAX_LENGTH)}`)).toBeNull();
    expect(normalizeVideoLink(`https://example.com/${'a'.repeat(VIDEO_LINK_MAX_LENGTH - 'https://example.com/'.length)}`)).not.toBeNull();
    for (const raw of ['', '   ', null, undefined, 42, {}]) expect(normalizeVideoLink(raw)).toBeNull();
  });
});

describe('exerciseVideoLink', () => {
  it('lit le champ videoUrl de l’exercice, normalisé ; absent ou invalide : null', () => {
    expect(exerciseVideoLink({ videoUrl: ' https://youtu.be/abc ' })).toBe('https://youtu.be/abc');
    expect(exerciseVideoLink({ videoUrl: 'http://youtu.be/abc' })).toBeNull();
    expect(exerciseVideoLink({ videoUrl: null })).toBeNull();
    expect(exerciseVideoLink({})).toBeNull();
  });
});

describe('effectiveVideoLink (D-1194, D-1195)', () => {
  it('le lien choisi par Ali passe avant le lien proposé du contenu ; sans choix : lien proposé ; ni l’un ni l’autre : null', () => {
    expect(effectiveVideoLink({ videoUrl: 'https://youtu.be/proposé' }, 'https://youtu.be/choisi')).toBe('https://youtu.be/choisi');
    expect(effectiveVideoLink({ videoUrl: 'https://youtu.be/proposé' }, null)).toBe('https://youtu.be/proposé');
    expect(effectiveVideoLink({ videoUrl: 'https://youtu.be/proposé' }, 'http://invalide')).toBe('https://youtu.be/proposé');
    expect(effectiveVideoLink({}, undefined)).toBeNull();
  });
});
