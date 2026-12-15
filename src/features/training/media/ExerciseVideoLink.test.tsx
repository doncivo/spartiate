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

  it('sans lien, lien invalide ou sans ouvreur (iPhone avant D-1131) : aucun bouton ni mention', () => {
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
