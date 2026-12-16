import { describe, expect, it } from 'vitest';
import { createUuidGenerator } from '../../domain/id';
import { filterCompatibleExercises, validateEquipmentProfile, validateRoutine } from '../../domain/training';
import { parseIncrements, parseInventory } from '../../db/parse/equipmentJson';
import { duplicateEmbeddedProfile, loadTrainingContent, programToRoutine } from './content';

/** I1-01 (interface) : chargeur du contenu embarqué (import dynamique, mis en cache) et conversions vers le domaine. */

const ids = createUuidGenerator();
const must = <T,>(value: T | undefined): T => {
  if (value === undefined) throw new Error('valeur absente');
  return value;
};

describe('contenu embarqué de l’entraînement', () => {
  it('au moins 150 exercices (D-83), 4 programmes de départ puis 6 programmes connus (PROG-0341), 3 profils ; profil par défaut « Salle complète » (FIX-0173, identifiant conservé) ; chargé une seule fois', async () => {
    const first = loadTrainingContent();
    expect(loadTrainingContent()).toBe(first);
    const content = await first;
    expect(content.catalog.list().length).toBeGreaterThanOrEqual(150);
    expect(content.programs.map((p) => p.id)).toEqual(['full-body-3j', 'haut-bas-4j', 'ppl-6j', 'maison-halteres-3j', 'wendler-531-bbb-4j', 'gzclp-4j', 'nsuns-5j', 'ppl-reddit-6j', 'phul-4j', 'stronglifts-5x5']);
    expect(content.profiles.map((p) => [p.id, p.name])).toEqual([
      ['salle-complete', 'Salle complète'],
      ['maison-halteres', 'Maison haltères'],
      ['poids-de-corps', 'Poids de corps'],
    ]);
    expect(content.defaultProfileId).toBe('salle-complete');
    expect(content.catalog.get('bench-press-barbell')?.origin).toBe('embedded');
    // I6-07 : média sous licence vérifiée (D-231) ; un exercice sans correspondance reste sans média (repli, D-71).
    expect(content.catalog.get('bench-press-barbell')?.media).toEqual({ images: ['bench-press-barbell.png'], video: null, license: 'CC-BY-SA-4.0', source: 'everkinetic:dist/png/0042-tension.png', author: null });
    // BL-010 : source à auteur par image (wger) : l'auteur est repris du catalogue.
    expect(content.catalog.get('plank')?.media).toEqual({ images: ['plank.png'], video: null, license: 'CC-BY-SA-4.0', source: 'wger:exercise-images/458/b7bd9c28-9f1d-4647-bd17-ab6a3adf5770.png', author: 'utkb' });
    expect(content.catalog.get('copenhagen-plank')?.media).toBeNull();
  });

  it('chaque programme devient une routine valide, nom d’exercice figé depuis le catalogue, durée en secondes pour la planche', async () => {
    const content = await loadTrainingContent();
    for (const program of content.programs) {
      const routine = programToRoutine(program, content.catalog, ids);
      expect(validateRoutine(routine), program.id).toEqual([]);
      for (const day of routine.days) for (const line of day.exercises) expect(line.exerciseName, line.exerciseId).toBe(content.catalog.get(line.exerciseId)?.nameFr);
    }
    const fullBody = programToRoutine(must(content.programs[0]), content.catalog, ids);
    const plank = must(fullBody.days[0]).exercises.find((l) => l.exerciseId === 'plank');
    expect(plank).toMatchObject({ repMin: 30, repMax: 30, exerciseName: 'Planche' });
  });

  it('chaque profil embarqué se duplique en un profil valide, valeurs à vérifier conservées', async () => {
    const content = await loadTrainingContent();
    for (const profile of content.profiles) {
      const copy = duplicateEmbeddedProfile(profile, ids, `${profile.name} (copie)`);
      expect(validateEquipmentProfile(copy), profile.id).toEqual([]);
      expect(parseInventory(copy.inventory), profile.id).toEqual(copy.inventory);
      expect(parseIncrements(copy.increments), profile.id).toEqual(copy.increments);
    }
    const salle = must(content.profiles[0]);
    expect(salle.inventory.toVerify).toEqual(expect.arrayContaining(['kettlebells', 'barbell:Barre EZ']));
    expect(salle.increments).toEqual({ barbell: 2.5, dumbbell: 2 });
    // I2-01 : chaque barre est reliée à son matériel (grille de charges du moteur) ; la barre guidée sans poids n'est pas retenue.
    expect(salle.inventory.barbells.map((b) => [b.equipmentId, b.weightKg])).toEqual([['barbell', 20], ['barbell', 8], ['ez-bar', 8.5], ['trap-bar', 18]]);
  });

  it('compatibilité : les groupes d’alternatives du JSON ; poids de corps sans barre', async () => {
    const content = await loadTrainingContent();
    const body = must(content.profiles.find((p) => p.id === 'poids-de-corps'));
    const salle = must(content.profiles.find((p) => p.id === 'salle-complete'));
    const forBody = filterCompatibleExercises(content.catalog.list(), body).map((e) => e.id);
    expect(forBody).toContain('push-up');
    expect(forBody).not.toContain('bench-press-barbell');
    const forSalle = filterCompatibleExercises(content.catalog.list(), salle).map((e) => e.id);
    expect(forSalle).toContain('bench-press-barbell');
    // FIX-0173 : la salle complète a un pupitre (preacher-bench) ; la machine belt squat reste absente.
    expect(forSalle).toContain('preacher-curl');
    expect(forSalle).not.toContain('belt-squat');
  });

  it('les programmes de la salle sont entièrement compatibles avec Fitness Park', async () => {
    const content = await loadTrainingContent();
    const salle = must(content.profiles[0]);
    for (const program of content.programs.filter((p) => p.compatibleProfileIds.includes('salle-complete'))) {
      for (const day of program.days) for (const line of day.exercises) expect(filterCompatibleExercises([must(content.catalog.get(line.exerciseId))], salle), `${program.id} ${line.exerciseId}`).toHaveLength(1);
    }
  });
});
