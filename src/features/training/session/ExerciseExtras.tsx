import type { Exercise } from '../../../domain/training/types';
import { tSession } from '../../../i18n/trainingSessionText';

/**
 * SESS-01c (§ 13.2) : notes de l'exercice (consignes du contenu : mise en place, exécution, erreurs fréquentes) ; le calculateur de disques est dans
 * `../plates/PlateCalculator` (PLATES-0330). Bloc à la demande, chargé par la séance active avec son catalogue de textes.
 */

export function ExerciseNotes({ exercise }: { readonly exercise: Exercise }) {
  const { setup, execution, mistakes } = exercise.instructions;
  if (setup.trim() === '' && execution.trim() === '' && mistakes.length === 0) return null;
  return (
    <details className="ct-session__notes">
      <summary className="ct-session__notes-summary">{tSession('notes')}</summary>
      {setup.trim() !== '' && (
        <>
          <p className="ct-training__label">{tSession('notesSetup')}</p>
          <p>{setup}</p>
        </>
      )}
      {execution.trim() !== '' && (
        <>
          <p className="ct-training__label">{tSession('notesExecution')}</p>
          <p>{execution}</p>
        </>
      )}
      {mistakes.length > 0 && (
        <>
          <p className="ct-training__label">{tSession('notesMistakes')}</p>
          <ul>
            {mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
