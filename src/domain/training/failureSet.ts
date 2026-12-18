import type { SetKind, SetTechnique, WorkoutSet } from './session';

/**
 * SESS-01c (§ 13.2 « types Warm-up / Normal / Drop / Failure / Chrono ») : la série « Échec » est une série de TRAVAIL à RIR 0 (décision proposée :
 * aucune migration de la contrainte `set_kind`, aucun changement du catalogue publié ; le moteur la lit déjà comme une série menée à l'échec).
 * MYO-0340 (D-1170, D-1216) : « Myo-reps » et « Rest-pause » sont, de même, des séries de travail portant une technique (activation ou série
 * initiale). Module pur : choix du sélecteur de type et écriture qui en découle.
 */

export type SetKindChoice = SetKind | 'failure' | SetTechnique;

type KindFields = Pick<WorkoutSet, 'setKind' | 'rir' | 'technique' | 'techniqueParentId'>;

export const isFailureSet = (set: Pick<WorkoutSet, 'setKind' | 'rir'>): boolean => set.setKind === 'work' && set.rir === 0;

const techniqueOf = (set: Partial<KindFields>): SetTechnique | null => ((set.techniqueParentId ?? null) === null ? (set.technique ?? null) : null);

/** Valeur du sélecteur de type d'une série (technique d'abord : une activation à RIR 0 reste « Myo-reps »). */
export const setKindChoiceOf = (set: Pick<WorkoutSet, 'setKind' | 'rir'> & Partial<KindFields>): SetKindChoice => {
  const technique = techniqueOf(set);
  if (technique !== null && set.setKind === 'work') return technique;
  return isFailureSet(set) ? 'failure' : set.setKind;
};

/**
 * Écriture d'un choix : « Échec » = travail + RIR 0 ; quitter « Échec » efface le RIR 0 qu'il avait posé ; « Myo-reps » / « Rest-pause » =
 * travail + technique ; quitter une technique l'efface ; sinon le type seul.
 */
export function setKindPatch(
  choice: SetKindChoice,
  current: Pick<WorkoutSet, 'setKind' | 'rir'> & Partial<KindFields>,
): { readonly setKind: SetKind; readonly rir?: number | null; readonly technique?: SetTechnique | null } {
  const hadTechnique = techniqueOf(current) !== null;
  const leaveTechnique = hadTechnique ? { technique: null } : {};
  if (choice === 'myo' || choice === 'rest_pause') return { setKind: 'work', ...(isFailureSet(current) ? { rir: null } : {}), technique: choice };
  if (choice === 'failure') return { setKind: 'work', rir: 0, ...leaveTechnique };
  return { setKind: choice, ...(isFailureSet(current) && !hadTechnique ? { rir: null } : {}), ...leaveTechnique };
}
