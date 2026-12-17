import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '../../../domain/training';
import { setVideoLinkOpener } from '../../../platform/videoLink';
import ExerciseMedia from './ExerciseMedia';

// VIDEO-0340 (D-1050, D-1074) : bouton vidéo sous l'illustration, sur la fiche et en séance (même bloc à la demande) ; réseau requis, dit à l'écran ;
// sans lien ou sans ouvreur : aucun bouton ; échec d'ouverture : dit à l'écran, jamais un bouton muet.

function exercise(videoUrl?: string | null): Exercise {
  return {
    origin: 'embedded',
    id: 'exercice-sans-image',
    nameFr: 'Exercice d’essai',
    aliasesEn: [],
    muscles: [{ id: 'chest', weight: 1 }],
    equipment: ['barbell'],
    pattern: 'push-horizontal',
    kind: 'compound',
    metric: 'load-reps',
    bodyweightFraction: null,
    defaultRepRange: [6, 10],
    defaultRestSec: 150,
    instructions: { setup: '', execution: '', mistakes: [] },
    media: null,
    strengthStandardKey: null,
    schemaVersion: 1,
    ...(videoUrl === undefined ? {} : { videoUrl }),
  };
}

describe('ExerciseMedia : bouton vidéo (VIDEO-0340)', () => {
  afterEach(() => setVideoLinkOpener(undefined));

  it('avec un lien : bouton « Voir la vidéo » et mention du réseau ; un appui ouvre le lien une fois', async () => {
    const open = vi.fn(async () => undefined);
    setVideoLinkOpener({ open });
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} />);
    expect(screen.getByText('S’ouvre dans le navigateur ; réseau requis.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voir la vidéo : Exercice d’essai' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://youtu.be/abc'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('échec d’ouverture : message visible, bouton toujours là pour réessayer', async () => {
    setVideoLinkOpener({ open: () => Promise.reject(new Error('refus')) });
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voir la vidéo : Exercice d’essai' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Impossible d’ouvrir la vidéo. Vérifie le réseau puis réessaie.');
    expect(screen.getByRole('button', { name: 'Voir la vidéo : Exercice d’essai' })).toBeTruthy();
  });

  it('sans lien, lien invalide ou sans ouvreur : aucun bouton ni mention', () => {
    setVideoLinkOpener({ open: vi.fn(async () => undefined) });
    const { rerender } = render(<ExerciseMedia exercise={exercise()} />);
    expect(screen.queryByRole('button', { name: /Voir la vidéo/ })).toBeNull();
    rerender(<ExerciseMedia exercise={exercise('http://youtu.be/abc')} />);
    expect(screen.queryByRole('button', { name: /Voir la vidéo/ })).toBeNull();
    setVideoLinkOpener(null);
    rerender(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} />);
    expect(screen.queryByRole('button', { name: /Voir la vidéo/ })).toBeNull();
    expect(screen.queryByText(/réseau requis/)).toBeNull();
  });
});

// VIDEO-0340 (D-1281, Q-125 A) : lien modifiable sur la fiche seulement ; « Revenir au lien proposé » pour un exercice du contenu, « Retirer le lien »
// pour un exercice créé par Ali ; en séance, le lien choisi est lu mais aucune saisie n'apparaît.
function fakeLinks(initial: Record<string, string> = {}, failSet = false) {
  const links = new Map(Object.entries(initial));
  const repo = {
    list: vi.fn(async () => new Map(links) as ReadonlyMap<string, string>),
    set: vi.fn(async (id: string, url: string) => {
      if (failSet) throw new Error('écriture refusée');
      links.set(id, url.trim());
    }),
    clear: vi.fn(async (id: string) => {
      links.delete(id);
    }),
  };
  return { repo, load: () => Promise.resolve(repo) };
}

function custom(): Exercise {
  const { origin: _o, ...rest } = exercise(null);
  return { ...rest, origin: 'custom', id: 'b3f1c2d4-0000-4000-8000-000000000001', nameFr: 'Exercice perso' } as unknown as Exercise;
}

describe('ExerciseMedia : lien vidéo modifiable sur la fiche (VIDEO-0340, D-1281)', () => {
  afterEach(() => setVideoLinkOpener(undefined));

  it('changer le lien puis revenir au lien proposé : une écriture par geste, le bouton ouvre le lien en vigueur', async () => {
    const open = vi.fn(async () => undefined);
    setVideoLinkOpener({ open });
    const { repo, load } = fakeLinks();
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} videoLinks={load} editable />);
    expect(screen.queryByRole('button', { name: 'Revenir au lien proposé' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Changer le lien' }));
    const field = screen.getByLabelText('Lien vidéo (https)') as HTMLInputElement;
    expect(field.value).toBe('https://youtu.be/abc');
    fireEvent.change(field, { target: { value: '  https://example.org/v  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith('exercice-sans-image', 'https://example.org/v'));
    expect(screen.queryByLabelText('Lien vidéo (https)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir la vidéo : Exercice d’essai' }));
    await waitFor(() => expect(open).toHaveBeenLastCalledWith('https://example.org/v'));
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir au lien proposé' }));
    await waitFor(() => expect(repo.clear).toHaveBeenCalledWith('exercice-sans-image'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Revenir au lien proposé' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Voir la vidéo : Exercice d’essai' }));
    await waitFor(() => expect(open).toHaveBeenLastCalledWith('https://youtu.be/abc'));
    expect(repo.set).toHaveBeenCalledTimes(1);
    expect(repo.clear).toHaveBeenCalledTimes(1);
  });

  it('adresse refusée (http, vide) : rien n’est écrit, l’erreur est dite', async () => {
    setVideoLinkOpener({ open: vi.fn(async () => undefined) });
    const { repo, load } = fakeLinks();
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} videoLinks={load} editable />);
    fireEvent.click(await screen.findByRole('button', { name: 'Changer le lien' }));
    fireEvent.change(screen.getByLabelText('Lien vidéo (https)'), { target: { value: 'http://example.org/v' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Le lien doit commencer par https://');
    expect(repo.set).not.toHaveBeenCalled();
  });

  it('écriture en échec : dite à l’écran, champ conservé', async () => {
    setVideoLinkOpener({ open: vi.fn(async () => undefined) });
    const { load } = fakeLinks({}, true);
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} videoLinks={load} editable />);
    fireEvent.click(await screen.findByRole('button', { name: 'Changer le lien' }));
    fireEvent.change(screen.getByLabelText('Lien vidéo (https)'), { target: { value: 'https://example.org/v' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Enregistrement impossible. Réessaie.');
    expect(screen.getByLabelText('Lien vidéo (https)')).toBeTruthy();
  });

  it('exercice créé par Ali : « Retirer le lien » (jamais « Revenir au lien proposé »), puis plus de bouton vidéo', async () => {
    setVideoLinkOpener({ open: vi.fn(async () => undefined) });
    const ex = custom();
    const { repo, load } = fakeLinks({ [ex.id]: 'https://example.org/perso' });
    render(<ExerciseMedia exercise={ex} videoLinks={load} editable />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le lien' }));
    expect(screen.queryByRole('button', { name: 'Revenir au lien proposé' })).toBeNull();
    await waitFor(() => expect(repo.clear).toHaveBeenCalledWith(ex.id));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Voir la vidéo/ })).toBeNull());
    expect(screen.getByRole('button', { name: 'Changer le lien' })).toBeTruthy();
  });

  it('en séance (sans édition) : le lien choisi est ouvert, aucune saisie', async () => {
    const open = vi.fn(async () => undefined);
    setVideoLinkOpener({ open });
    const { load } = fakeLinks({ 'exercice-sans-image': 'https://example.org/choisi' });
    render(<ExerciseMedia exercise={exercise('https://youtu.be/abc')} videoLinks={load} />);
    await waitFor(() => expect(load).toBeDefined());
    fireEvent.click(await screen.findByRole('button', { name: 'Voir la vidéo : Exercice d’essai' }));
    await waitFor(() => expect(open).toHaveBeenLastCalledWith('https://example.org/choisi'));
    expect(screen.queryByRole('button', { name: 'Changer le lien' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revenir au lien proposé' })).toBeNull();
  });
});
