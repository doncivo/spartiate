import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ConstraintAlert, Explanation, ExplanationNote, ExplanationKey, ExplainedOption } from '../domain/training/explain';
import { DEFAULT_PROGRESSION_CONFIG } from '../domain/training/config';
import { inactivityPauseDays } from '../domain/training/constraints';
import rendus from '../../tests/fixtures/i18n/progression-rendus.json';
import { progressionFr } from './fr.progression';
import { alertText, explanationText, optionText, progressionInput, progressionNoteText, progressionNumber, tProgression, inactivityPauseText } from './progressionText';

/**
 * SHELL-0311b (C-085) : `tProgression` est typé de bout en bout. Chaque clé émise par le domaine porte le type exact de ses paramètres
 * (`ExplanationParams`, `NoteParams`, `AlertParams`, `OptionParams` dans src/domain/training/explain.ts) et le texte ne reçoit que ces paires.
 * Les rendus ci-dessous ont été relevés sur le code d'avant (paramètres libres) : aucun texte affiché ne change.
 */
const ALL = { load: 62.5, delta: 2.5, cut: 10, sets: 3, reps: 8, set: 2, rir: 2, sec: 45, m: 20, top: 12, rank: 2, ratio: 150, sessions: 4, kept: 60, kg: 102, pause: inactivityPauseDays(DEFAULT_PROGRESSION_CONFIG) } as const;
const golden = rendus as Record<string, string>;

/** Paramètres de la table du domaine pour une clé : les noms `{x}` du texte parmi `ALL`, comme l'émetteur les donne. */
const paramsOf = (text: string): Record<string, number> =>
  Object.fromEntries([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').filter((n) => n in ALL).map((n) => [n, ALL[n as keyof typeof ALL]]));

describe('C-085 : tProgression typé', () => {
  it('refuse une clé inconnue, un paramètre manquant ou inconnu (tsc)', () => {
    // @ts-expect-error clé inconnue
    expect(() => tProgression('nope')).not.toThrow();
    // @ts-expect-error paramètre `delta` manquant
    expect(() => tProgression('explainIncrease', { sets: 1, reps: 1 })).not.toThrow();
    // @ts-expect-error paramètre `foo` inconnu
    expect(() => tProgression('explainRepLadder', { foo: 1 })).not.toThrow();
    // @ts-expect-error une clé sans paramètre n'en reçoit pas
    expect(() => tProgression('accept', { n: 1 })).not.toThrow();
    expectTypeOf(tProgression).parameter(0).toEqualTypeOf<keyof typeof progressionFr>();
  });

  it('le domaine émet des paires clé / paramètres exactes (discriminées)', () => {
    expectTypeOf<Extract<Explanation, { key: 'increase' }>['params']>().toEqualTypeOf<Readonly<{ delta: number; sets: number; reps: number }>>();
    expectTypeOf<Extract<Explanation, { key: 'toEnter' }>['params']>().toEqualTypeOf<Readonly<Record<never, never>>>();
    expectTypeOf<Extract<ExplanationNote, { key: 'noteReferenceOffGrid' }>['params']>().toEqualTypeOf<Readonly<{ load: number; kept: number }>>();
    expectTypeOf<Extract<ConstraintAlert, { key: 'alertStall' }>['params']>().toEqualTypeOf<Readonly<{ sessions: number }>>();
    expectTypeOf<Extract<ExplainedOption, { key: 'optionFatigueReps' }>['params']>().toEqualTypeOf<Readonly<{ reps: number }>>();
  });
});

describe('C-085 : aucun changement de texte affiché (rendus relevés avant la migration)', () => {
  it('chaque clé du catalogue', () => {
    for (const key of Object.keys(progressionFr) as (keyof typeof progressionFr)[]) {
      const params = { ...ALL, value: 'V', option: 'O', date: '12 novembre', from: 'F', ramp: 'R', band: 'B', percent: 72, meters: 'M', status: 'S', pause: inactivityPauseText(ALL.pause), n: key.endsWith('Many') ? 2 : 1 };
      expect((tProgression as (k: string, p: object) => string)(key, params)).toBe(golden[`key:${key}`]);
    }
  });

  it('chaque phrase d’explication, pour un haltère et pour deux, et chaque note', () => {
    const sentenceKeys = Object.keys(golden).filter((k) => k.startsWith('sentence:1:'));
    expect(sentenceKeys.length).toBeGreaterThan(40);
    const byText = (k: string): ExplanationKey => k as ExplanationKey;
    void byText;
    for (const held of [1, 2] as const) {
      for (const full of Object.keys(golden).filter((k) => k.startsWith(`sentence:${held}:`))) {
        const textKey = full.split(':')[2] ?? '';
        const domainKey = textKey.replace(/^explain/, '').replace(/^./, (c) => c.toLowerCase());
        const e = { key: domainKey, params: paramsOf(progressionFr[textKey as keyof typeof progressionFr]) } as unknown as Explanation;
        expect(explanationText(e, held), full).toBe(golden[full]);
      }
      for (const full of Object.keys(golden).filter((k) => k.startsWith(`note:${held}:`))) {
        const key = full.split(':')[2] ?? '';
        const note = { key, params: paramsOf(progressionFr[key as keyof typeof progressionFr]) } as unknown as ExplanationNote;
        expect(progressionNoteText(note, held), full).toBe(golden[full]);
      }
    }
  });

  it('alertes et choix facultatifs', () => {
    expect(alertText({ key: 'alertStall', params: { sessions: 4 } })).toBe('4 séances sans progrès : trois pistes ci-dessous, aucune n’est imposée.');
    expect(alertText({ key: 'alertRecoveryLow', params: { cut: 10 } })).toBe(golden['key:alertRecoveryLow']);
    expect(optionText({ key: 'optionFatigueReps', params: { reps: 2 } }, 'V')).toBe('2 répétitions de moins par série : V.');
    expect(optionText({ key: 'optionStallVariant', params: {} }, '')).toBe(progressionFr.optionStallVariant);
  });
});

describe('C-084 relecture : champ de correction prérempli au format de saisie', () => {
  it('1 000 kg : « 1000 » sans séparateur (relisible par la saisie), l’affichage garde U+202F', () => {
    expect(progressionInput(1000)).toBe('1000');
    expect(progressionInput(62.5)).toBe('62,5');
    expect(/^\d+(,\d+)?$/.test(progressionInput(1000))).toBe(true);
    expect(progressionNumber(1000)).toBe('1 000');
  });

  it('pourcentages et rangs des alertes, options et notes à la française', () => {
    expect(alertText({ key: 'alertRecoveryLow', params: { cut: 7.5 } })).toBe('Récupération basse : charge réduite de 7,5 %.');
    expect(optionText({ key: 'optionFatigueLoad', params: { cut: 7.5 } }, 'V')).toContain('−7,5 %');
    expect(progressionNoteText({ key: 'noteOutlierHeld', params: { ratio: 150.5 } }, 1)).toContain('150,5 %');
    expect(progressionNoteText({ key: 'notePosition', params: { rank: 2, cut: 7.5 } }, 1)).toContain('7,5 %');
  });
});

describe('MAX-0340 : 1RM recalé à la française', () => {
  it('virgule décimale dans la phrase et dans la note', () => {
    expect(explanationText({ key: 'maxEffort', params: { kg: 97.53 } }, null)).toBe('Charge recalée par la séance effort maximal (1RM 97,53 kg)');
    expect(progressionNoteText({ key: 'noteMaxEffortReference', params: { kg: 97.53 } }, null)).toBe('Charge recalée par la séance effort maximal (1RM 97,53 kg)');
  });
});
