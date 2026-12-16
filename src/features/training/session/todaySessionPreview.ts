import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import type { WeekPlan } from '../../../domain/training/mesocycle';
import { estimateSessionSec } from '../../../domain/training/generateSession';
import { positionRanks } from '../../../domain/training/positionRank';
import { prescribe } from '../../../domain/training/prescribe';
import { prescribeMethod } from '../../../domain/training/methodEngine';
import { loadMethodContext } from './methodContext';
import { prescriptionInputOf, routineLineTarget } from '../../../domain/training/prescriptionInput';
import type { Exercise, RoutineDay } from '../../../domain/training/types';
import type { IsoDateTime } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { heldFor } from '../loadDisplay';
import { readTrainingData } from '../trainingState';
import { loadPrescriptionContext } from './prescriptionContext';

/**
 * Aperçu de la carte « Séance du jour » (FIX-0223, D-260) : durée estimée du jour (`estimateSessionSec`, réglages par défaut de la génération,
 * arrondie à la minute) et charge que la séance active proposera pour les premiers exercices. Module chargé à la demande par la carte
 * (import dynamique) : le moteur de prescription n'entre jamais dans le départ.
 *
 * Même entrée que la séance active au lancement depuis la routine : séances closes, décision de référence, profil, matériel actif de cet
 * appareil, cible de la ligne (séries, plage), aucun RIR lié (séance démarrée depuis la routine), aucune journée rouge (le choix d'Ali vaut
 * pour une séance ouverte, il n'existe pas avant), deload si la semaine du cycle en est une, rang de position dans le jour.
 * Charge inconnue (à saisir, métrique sans charge, poids du corps sans lest, lecture impossible) : null, jamais un chiffre deviné.
 */

export interface TodaySessionPreview {
  /** Durée estimée en minutes entières. */
  readonly minutes: number;
  /** Charge proposée par identifiant de ligne du jour (lignes demandées seulement) ; null : inconnue. */
  readonly loads: ReadonlyMap<string, number | null>;
  /** ERGO-02 (D-261) : haltères tenus par ligne (2 : « 2 × 26 kg », 1 : « 26 kg », null : la charge ne vient pas des haltères) ; affichage seulement. */
  readonly held: ReadonlyMap<string, 1 | 2 | null>;
  /** ERGO-02b : lignes dont la charge n'a pas pu être lue ni calculée (« aperçu illisible », distinct de « à saisir »). */
  readonly unreadable: ReadonlySet<string>;
}

export async function loadTodaySessionPreview(access: DataAccess, day: RoutineDay, lineIds: readonly string[], options: { readonly nowMs: number; readonly plan: WeekPlan | null }): Promise<TodaySessionPreview> {
  const fallbackMinutes = Math.round(estimateSessionSec(day.exercises, DEFAULT_GENERATION_CONFIG) / 60);
  const loads = new Map<string, number | null>();
  const held = new Map<string, 1 | 2 | null>();
  const unreadable = new Set<string>();
  let data: Awaited<ReturnType<typeof readTrainingData>>;
  try {
    data = await readTrainingData(access);
  } catch {
    return { minutes: fallbackMinutes, loads, held, unreadable: new Set(lineIds) };
  }
  const exerciseOf = (id: string): Exercise | undefined => data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id);
  // C-012 : séries chronométrées comptées à leur durée cible, comme la génération.
  const minutes = Math.round(estimateSessionSec(day.exercises, DEFAULT_GENERATION_CONFIG, (id) => exerciseOf(id)?.metric) / 60);
  const musclesOf = (id: string) => exerciseOf(id)?.muscles ?? [];
  const ordered = [...day.exercises].sort((a, b) => a.position - b.position);
  const ranks = positionRanks(ordered.map((l) => ({ exerciseId: l.exerciseId, muscles: musclesOf(l.exerciseId) })));
  const now = new Date(options.nowMs).toISOString() as IsoDateTime;
  await Promise.all(
    ordered
      .filter((l) => lineIds.includes(l.id))
      .map(async (line) => {
        const exercise = exerciseOf(line.exerciseId);
        held.set(line.id, heldFor(exercise, data.active));
        try {
          const context = await loadPrescriptionContext(access, line.exerciseId, exercise, musclesOf);
          // PROG-0341 : même méthode que la séance (programme connu) ; hausse minimale publiée sinon.
          const method = await loadMethodContext(access, { routineId: day.routineId, routineDayId: day.id }, line.exerciseId, exercise, data.active);
          const input = prescriptionInputOf({
              exerciseId: line.exerciseId,
              exercise,
              context,
              equipment: data.active,
              target: routineLineTarget(line, null),
              now,
              recovery: null,
              // PROG-01 : décharge d'un cycle de 4 ou 6 semaines (2 séries, 90 %) ; sinon deload I2.
              deload: options.plan?.deload === true,
              ...(options.plan?.deload === true && options.plan.deloadSets !== undefined ? { deloadSets: options.plan.deloadSets } : {}),
              ...(options.plan?.deload === true && options.plan.deloadLoad !== undefined ? { deloadLoad: options.plan.deloadLoad } : {}),
              positionRank: ranks.get(line.exerciseId) ?? 1,
              // C-025 : même fuseau que la séance active.
              utcOffsetMinutes: -new Date(options.nowMs).getTimezoneOffset(),
            });
          const p = method.plan !== null ? prescribeMethod(input, method.plan) : prescribe(method.minIncrementKg === null ? input : { ...input, minIncrementKg: method.minIncrementKg });
          loads.set(line.id, p.status === 'prescribed' && p.loadKg !== null && p.loadKg > 0 ? p.loadKg : null);
        } catch {
          loads.set(line.id, null);
          unreadable.add(line.id);
        }
      }),
  );
  return { minutes, loads, held, unreadable };
}
