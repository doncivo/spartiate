import { RECOVERY_CONFIG } from './config';
import type { MuscleRecoveryRow, RecoveryWorkout } from './types';

const HOUR_MS = 3_600_000;

/**
 * Récupération par muscle (§ 16.3), APPROXIMATION dite telle quelle : 0 % à la fin de la séance, linéaire jusqu'à 100 % sur une durée de
 * 48 h hors échec, quel que soit le groupe, allongée surtout par « Dur » (D-1336, Morán-Navarro 2017, voir `config.muscle`) :
 * `baseHours × volume × (1 + hardExtension × part « Dur »)`, le volume (séries × poids du muscle) ne faisant que raccourcir (24 à 48 h).
 * Le cardio importé n'entre pas (D-88). Séries comptées : terminées, hors échauffement ;
 * une mini-série de myo-reps ou de rest-pause à sa part de volume (`volumeSets`, SI-1).
 * Plusieurs séances : la moins récupérée l'emporte. Un muscle sans séance dans la fenêtre n'a pas de ligne (inconnu ≠ 100 %) ;
 * un identifiant absent du catalogue est ignoré, jamais deviné.
 */
export function muscleRecovery(input: { readonly workouts: readonly RecoveryWorkout[]; readonly now: string }): readonly MuscleRecoveryRow[] {
  const cfg = RECOVERY_CONFIG;
  const nowMs = Date.parse(input.now);
  const best = new Map<string, MuscleRecoveryRow>();
  for (const w of input.workouts) {
    const endMs = Date.parse(w.endedAt);
    const elapsedH = (nowMs - endMs) / HOUR_MS;
    if (!Number.isFinite(elapsedH) || elapsedH < 0 || elapsedH > cfg.muscle.lookbackHours) continue;
    const load = new Map<string, { sets: number; hard: number }>();
    for (const s of w.sets) {
      if (!s.completed || s.isWarmup) continue;
      for (const m of s.muscles) {
        if (!Object.prototype.hasOwnProperty.call(cfg.muscleGroups, m.id)) continue;
        const acc = load.get(m.id) ?? { sets: 0, hard: 0 };
        const sets = m.weight * (s.volumeSets ?? 1);
        load.set(m.id, { sets: acc.sets + sets, hard: acc.hard + (s.difficulty === 'hard' ? sets : 0) });
      }
    }
    for (const [muscleId, { sets, hard }] of load) {
      if (!(sets > 0)) continue;
      const group = cfg.muscleGroups[muscleId] ?? '';
      const volume = Math.min(cfg.muscle.maxScale, Math.max(cfg.muscle.minScale, sets / cfg.muscle.referenceEffectiveSets));
      const hours = cfg.muscle.baseHours * volume * (1 + cfg.muscle.hardExtension * (hard / sets));
      const percent = Math.min(100, Math.max(0, Math.round((elapsedH / hours) * 100)));
      const row: MuscleRecoveryRow = {
        muscleId,
        group,
        percent,
        hours,
        lastWorkedAt: new Date(endMs).toISOString(),
        readyAt: new Date(endMs + hours * HOUR_MS).toISOString(),
      };
      const previous = best.get(muscleId);
      if (previous === undefined || row.percent < previous.percent) best.set(muscleId, row);
    }
  }
  return [...best.values()].sort((a, b) => (a.muscleId < b.muscleId ? -1 : a.muscleId > b.muscleId ? 1 : 0));
}

/**
 * Pourcentage d'une ligne enregistrée relu à l'heure `now` (C-062) : la valeur écrite au calcul est un instantané, elle ne bouge plus ensuite ;
 * l'affichage la recalcule d'après la fin de séance et la durée (`lastWorkedAt`, `hours`). Jamais sous la valeur enregistrée, borné à 100 ;
 * heure illisible : la valeur enregistrée.
 */
export function muscleRecoveryPercentAt(row: Pick<MuscleRecoveryRow, 'percent' | 'hours' | 'lastWorkedAt'>, now: string): number {
  const nowMs = Date.parse(now);
  const workedMs = Date.parse(row.lastWorkedAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(workedMs) || !(row.hours > 0)) return row.percent;
  const live = Math.round(((nowMs - workedMs) / HOUR_MS / row.hours) * 100);
  return Math.min(100, Math.max(row.percent, live));
}
