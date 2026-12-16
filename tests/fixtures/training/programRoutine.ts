import { createExerciseCatalog } from '../../../src/domain/training';
import type { IdGenerator } from '../../../src/domain/id';
import { programToRoutine, type StarterProgram } from '../../../src/features/training/content';

/**
 * PROG-0341 : routine issue d'un programme connu embarqué (JSON de content/programs), pour les tests des couches db et sync (BL-145 : le passage
 * par features se fait ici, jamais depuis un test de src/db).
 */
export const programRoutine = (program: unknown, ids: IdGenerator) => programToRoutine(program as StarterProgram, createExerciseCatalog([]), ids);
