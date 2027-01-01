import { describe, expect, it } from 'vitest';
import { nextImportTrouble, parseImportTrouble, type ImportOutcome, type ImportTrouble } from './importTrouble';

/** AUDIT-0.34 (SF-4) : l'échec d'un import est gardé jusqu'à l'import réussi qui le concerne ; chaque cause garde son propre instant. */
const MON = '2026-11-09T07:00:00.000Z';
const TUE = '2026-11-10T07:00:00.000Z';
const outcome = (patch: Partial<ImportOutcome>): ImportOutcome => ({ status: 'done', files: [], recomputedDays: 0, recomputeFailed: false, ...patch });
const trouble = (patch: Partial<ImportTrouble>): ImportTrouble => ({ v: 1, whole: null, files: [], recomputeAt: null, ...patch });
const folder = (at: string): ImportTrouble['whole'] => ({ cause: 'folder', at });
const absent = outcome({ files: [{ type: 'hrv', state: 'absent' }, { type: 'sommeil', state: 'absent' }] });

describe('nextImportTrouble', () => {
  it('dossier inaccessible, lecture interrompue ou essai rejeté : gardés avec leur instant', () => {
    expect(nextImportTrouble(null, outcome({ status: 'folder-unavailable' }), false, MON)).toEqual(trouble({ whole: folder(MON) }));
    expect(nextImportTrouble(null, outcome({ status: 'cancelled' }), false, MON)).toEqual(trouble({ whole: { cause: 'failed', at: MON } }));
    expect(nextImportTrouble(null, outcome({ status: 'threw' }), false, MON)).toEqual(trouble({ whole: { cause: 'failed', at: MON } }));
  });

  it('sélecteur annulé, essai non fait (30 minutes, import en cours) : rien ne change', () => {
    const prev = trouble({ whole: folder(MON), recomputeAt: MON });
    expect(nextImportTrouble(null, outcome({ status: 'cancelled' }), true, MON)).toBeNull();
    expect(nextImportTrouble(prev, outcome({ status: 'cancelled' }), true, TUE)).toEqual(prev);
    expect(nextImportTrouble(prev, outcome({ status: 'throttled' }), false, TUE)).toEqual(prev);
    expect(nextImportTrouble(prev, outcome({ status: 'busy' }), false, TUE)).toEqual(prev);
  });

  it('dossier de nouveau lisible mais aucun fichier : l’échec reste, avec sa cause actuelle ; levé par un fichier importé', () => {
    const empty = nextImportTrouble(trouble({ whole: folder(MON) }), absent, false, TUE);
    expect(empty).toEqual(trouble({ whole: { cause: 'none', at: TUE } }));
    expect(nextImportTrouble(empty, outcome({ files: [{ type: 'hrv', state: 'imported' }] }), false, TUE)).toBeNull();
    // Aucun échec en cours : un dossier vide n'en crée pas (raccourci pas encore lancé).
    expect(nextImportTrouble(null, absent, false, TUE)).toBeNull();
  });

  it('dossier de nouveau lisible, fichiers présents mais non lus : la cause actuelle est le fichier', () => {
    const next = nextImportTrouble(trouble({ whole: folder(MON) }), outcome({ files: [{ type: 'hrv', state: 'unreadable' }, { type: 'sommeil', state: 'unterminated' }, { type: 'pas', state: 'failed' }, { type: 'fc-repos', state: 'absent' }] }), false, TUE);
    expect(next).toEqual(trouble({ files: [{ type: 'hrv', cause: 'unread', at: TUE }, { type: 'sommeil', cause: 'unread', at: TUE }, { type: 'pas', cause: 'unread', at: TUE }] }));
  });

  it('un type en échec n’est levé que par son propre import ; devenu absent, c’est dit', () => {
    const prev = trouble({ files: [{ type: 'hrv', cause: 'unread', at: MON }, { type: 'sommeil', cause: 'unread', at: MON }] });
    expect(nextImportTrouble(prev, outcome({ files: [{ type: 'hrv', state: 'absent' }, { type: 'sommeil', state: 'imported' }] }), false, TUE)).toEqual(trouble({ files: [{ type: 'hrv', cause: 'absent', at: TUE }] }));
  });

  it('fichiers choisis à la main : un type non choisi garde son échec tel quel ; aucun fichier reconnu ne lève pas l’échec du dossier', () => {
    const prev = trouble({ files: [{ type: 'hrv', cause: 'unread', at: MON }, { type: 'sommeil', cause: 'unread', at: MON }] });
    expect(nextImportTrouble(prev, outcome({ files: [{ type: 'hrv', state: 'imported' }, { type: 'sommeil', state: 'absent' }] }), true, TUE)).toEqual(trouble({ files: [{ type: 'sommeil', cause: 'unread', at: MON }] }));
    const whole = trouble({ whole: folder(MON) });
    expect(nextImportTrouble(whole, absent, true, TUE)).toEqual(whole);
    expect(nextImportTrouble(whole, outcome({ files: [{ type: 'hrv', state: 'unreadable' }] }), true, TUE)).toEqual(trouble({ whole: folder(MON), files: [{ type: 'hrv', cause: 'unread', at: TUE }] }));
  });

  it('calcul en échec : gardé tant qu’aucun calcul n’a réussi', () => {
    const prev = nextImportTrouble(null, outcome({ files: [{ type: 'hrv', state: 'imported' }], recomputeFailed: true }), false, MON);
    expect(prev).toEqual(trouble({ recomputeAt: MON }));
    expect(nextImportTrouble(prev, absent, false, TUE)).toEqual(prev);
    expect(nextImportTrouble(prev, outcome({ status: 'throttled', recomputedDays: 2 }), false, TUE)).toBeNull();
  });

  it('lundi HRV non lue et calcul en échec, mardi dossier inaccessible : chaque cause garde sa date', () => {
    const monday = nextImportTrouble(null, outcome({ files: [{ type: 'hrv', state: 'unreadable' }, { type: 'sommeil', state: 'imported' }], recomputeFailed: true }), false, MON);
    expect(nextImportTrouble(monday, outcome({ status: 'folder-unavailable' }), false, TUE)).toEqual(trouble({ whole: folder(TUE), files: [{ type: 'hrv', cause: 'unread', at: MON }], recomputeAt: MON }));
  });
});

describe('parseImportTrouble', () => {
  it('relit ce qui a été gardé ; valeur inconnue ou vide : null', () => {
    const value = trouble({ whole: folder(MON), files: [{ type: 'hrv', cause: 'absent', at: TUE }], recomputeAt: MON });
    expect(parseImportTrouble(JSON.parse(JSON.stringify(value)))).toEqual(value);
    for (const raw of [null, 'x', {}, { v: 2, files: [] }, { v: 1, whole: { cause: 'folder', at: 'hier' }, files: [] }, trouble({}), { v: 1, whole: 'autre', files: ['poids', null] }]) expect(parseImportTrouble(raw)).toBeNull();
  });
});
