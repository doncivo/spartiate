import { describe, expect, it } from 'vitest';
import { nextImportTrouble, parseImportTrouble, type ImportOutcome, type ImportTrouble } from './importTrouble';

/** AUDIT-0.34 (SF-4) : l'échec d'un import est gardé jusqu'au succès qui le concerne. */
const AT = '2026-11-08T07:00:00.000Z';
const LATER = '2026-11-08T09:00:00.000Z';
const outcome = (patch: Partial<ImportOutcome>): ImportOutcome => ({ status: 'done', files: [], recomputedDays: 0, recomputeFailed: false, ...patch });
const trouble = (patch: Partial<ImportTrouble>): ImportTrouble => ({ v: 1, at: AT, whole: null, files: [], recompute: false, ...patch });

describe('nextImportTrouble', () => {
  it('dossier inaccessible, lecture interrompue ou essai rejeté : gardés avec leur instant', () => {
    expect(nextImportTrouble(null, outcome({ status: 'folder-unavailable' }), false, AT)).toEqual(trouble({ whole: 'folder' }));
    expect(nextImportTrouble(null, outcome({ status: 'cancelled' }), false, AT)).toEqual(trouble({ whole: 'failed' }));
    expect(nextImportTrouble(null, outcome({ status: 'threw' }), false, AT)).toEqual(trouble({ whole: 'failed' }));
  });

  it('sélecteur annulé : ce n’est pas un échec, et rien n’est effacé', () => {
    expect(nextImportTrouble(null, outcome({ status: 'cancelled' }), true, AT)).toBeNull();
    const prev = trouble({ whole: 'folder' });
    expect(nextImportTrouble(prev, outcome({ status: 'cancelled' }), true, LATER)).toEqual(prev);
  });

  it('essai non fait (30 minutes, import en cours) : l’échec reste, avec son instant d’origine', () => {
    const prev = trouble({ whole: 'folder', recompute: true });
    expect(nextImportTrouble(prev, outcome({ status: 'throttled' }), false, LATER)).toEqual(prev);
    expect(nextImportTrouble(prev, outcome({ status: 'busy' }), false, LATER)).toEqual(prev);
  });

  it('lecture suivante du dossier : fichiers en échec remplacés, puis effacés au succès', () => {
    const first = nextImportTrouble(trouble({ whole: 'folder' }), outcome({ files: [{ type: 'hrv', state: 'unreadable' }, { type: 'sommeil', state: 'unterminated' }, { type: 'pas', state: 'failed' }, { type: 'fc-repos', state: 'absent' }] }), false, LATER);
    expect(first).toEqual(trouble({ at: LATER, files: ['hrv', 'sommeil', 'pas'] }));
    expect(nextImportTrouble(first, outcome({ files: [{ type: 'hrv', state: 'imported' }] }), false, LATER)).toBeNull();
  });

  it('fichiers choisis à la main : seul le type importé est effacé ; aucun fichier reconnu ne lève pas l’échec du dossier', () => {
    const prev = trouble({ files: ['hrv', 'sommeil'] });
    expect(nextImportTrouble(prev, outcome({ files: [{ type: 'hrv', state: 'imported' }, { type: 'sommeil', state: 'absent' }] }), true, LATER)).toEqual(trouble({ files: ['sommeil'] }));
    expect(nextImportTrouble(trouble({ whole: 'folder' }), outcome({ files: [{ type: 'hrv', state: 'absent' }] }), true, LATER)).toEqual(trouble({ whole: 'folder' }));
  });

  it('calcul en échec : gardé tant qu’aucun calcul n’a réussi', () => {
    const prev = nextImportTrouble(null, outcome({ files: [{ type: 'hrv', state: 'imported' }], recomputeFailed: true }), false, AT);
    expect(prev).toEqual(trouble({ recompute: true }));
    expect(nextImportTrouble(prev, outcome({ files: [{ type: 'hrv', state: 'absent' }] }), false, LATER)).toEqual(prev);
    expect(nextImportTrouble(prev, outcome({ status: 'throttled', recomputedDays: 2 }), false, LATER)).toBeNull();
  });
});

describe('parseImportTrouble', () => {
  it('relit ce qui a été gardé ; valeur inconnue ou vide : null', () => {
    const value = trouble({ whole: 'folder', files: ['hrv'], recompute: true });
    expect(parseImportTrouble(JSON.parse(JSON.stringify(value)))).toEqual(value);
    for (const raw of [null, 'x', {}, { v: 2, at: AT, files: [] }, { v: 1, at: 'hier', whole: 'folder', files: [] }, trouble({}), { v: 1, at: AT, whole: 'autre', files: ['poids'] }]) expect(parseImportTrouble(raw)).toBeNull();
  });
});
