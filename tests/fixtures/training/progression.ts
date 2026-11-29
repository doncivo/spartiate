import type { ExerciseSession, HistorySet, PrescribeInput, ProgressionEquipment, RepTarget } from '../../../src/domain/training/types';
import { DEFAULT_PROGRESSION_CONFIG } from '../../../src/domain/training/config';
import type { IsoDateTime } from '../../../src/domain/types';

/**
 * Fixtures synthétiques I2-01 (D-38 : aucune donnée réelle). `SALLE_COMPLETE` reprend les valeurs du profil embarqué par défaut
 * (content/equipment-profiles/profiles.json, converti par `toEmbeddedProfile`) : barre olympique 20 kg, disques 1,25 à 30 kg (un par
 * masse et par côté), haltères 2 à 50 kg par pas de 2, incréments barre 2,5 et haltère 2 ; machines et poulies sans palier connu.
 */

export const NOW = '2026-11-07T18:00:00.000Z' as IsoDateTime;
const DAY = 86_400_000;
export const daysAgo = (days: number): IsoDateTime => new Date(Date.parse(NOW) - days * DAY).toISOString() as IsoDateTime;

export const SALLE_COMPLETE: ProgressionEquipment = {
  inventory: {
    available: ['barbell', 'ez-bar', 'dumbbell', 'kettlebell', 'leg-press-machine', 'high-pulley', 'flat-bench'],
    forced: [],
    forbidden: [],
    bodyweight: true,
    barbells: [
      { type: 'Barre olympique', weightKg: 20, equipmentId: 'barbell' },
      { type: 'Petite barre droite', weightKg: 8, equipmentId: 'barbell' },
      { type: 'Barre EZ', weightKg: 8.5, equipmentId: 'ez-bar' },
      { type: 'Barre hexagonale', weightKg: 18, equipmentId: 'trap-bar' },
    ],
    platesPerSideKg: [1.25, 2.5, 5, 10, 15, 20, 25, 30].map((weightKg) => ({ weightKg, count: 1 })),
    dumbbells: { minKg: 2, maxKg: 50, stepKg: 2 },
    kettlebellsKg: [4, 34],
    machines: [],
    cables: [],
    // Kettlebells 4 à 34 kg, pas inconnu (« à vérifier » dans le profil embarqué).
    toVerify: ['kettlebells'],
  },
  increments: { barbell: 2.5, dumbbell: 2 },
};

/** Salle aux kettlebells vérifiées (4 et 34 kg seulement). */
export const KETTLEBELL_GYM: ProgressionEquipment = { inventory: { ...SALLE_COMPLETE.inventory, toVerify: [] }, increments: SALLE_COMPLETE.increments };

/** Salle avec une machine à charges guidées par pas de 5 kg (vecteur « stack 5 kg » du § 11.6). */
export const STACK_GYM: ProgressionEquipment = {
  inventory: { ...SALLE_COMPLETE.inventory, machines: [{ equipmentId: 'leg-press-machine', stackMinKg: 5, stackMaxKg: 200, stepKg: 5 }] },
  increments: SALLE_COMPLETE.increments,
};

export const BENCH = { id: 'bench-press-barbell', metric: 'load-reps', equipment: ['barbell', 'flat-bench'] } as const;
export const CURL = { id: 'curl-dumbbell', metric: 'load-reps', equipment: ['dumbbell'] } as const;
export const LEG_PRESS = { id: 'leg-press', metric: 'load-reps', equipment: ['leg-press-machine'] } as const;
export const CURL_EZ = { id: 'curl-ez-bar', metric: 'load-reps', equipment: ['ez-bar'] } as const;
export const DEADLIFT_TRAP = { id: 'deadlift-trap-bar', metric: 'load-reps', equipment: ['trap-bar'] } as const;
export const SWING = { id: 'swing-kettlebell', metric: 'load-reps', equipment: ['kettlebell'] } as const;
export const PLANK = { id: 'plank', metric: 'time', equipment: [] } as const;

/** Série de travail validée. */
export const set = (loadKg: number | null, reps: number | null, over: Partial<HistorySet> = {}): HistorySet => ({ position: 0, setKind: 'work', done: true, reps, loadKg, rir: null, ...over });

let seq = 0;
/** Séance close de `daysBefore` jours, séries de travail validées à `loadKg` (positions 0, 1, 2…). */
export function session(daysBefore: number, loadKg: number, reps: readonly number[], over: Partial<ExerciseSession> = {}): ExerciseSession {
  seq += 1;
  return {
    workoutId: `w-${String(daysBefore).padStart(3, '0')}-${String(seq)}`,
    endedAt: daysAgo(daysBefore),
    difficulty: null,
    sets: reps.map((r, position) => set(loadKg, r, { position })),
    ...over,
  };
}

export const target = (repMin: number, repMax: number, sets = 3): RepTarget => ({ sets, repMin, repMax, rir: null });

export const input = (over: Partial<PrescribeInput> = {}): PrescribeInput => ({
  exercise: BENCH,
  history: [],
  lastDecision: null,
  profile: null,
  equipment: SALLE_COMPLETE,
  target: target(8, 10),
  config: DEFAULT_PROGRESSION_CONFIG,
  now: NOW,
  ...over,
});

// MOTEUR-0281a (§ 11.3 « Sans charge ») : exercices au poids du corps et chronométrés, matériel de lest.
export const PUSH_UP = { id: 'push-up', metric: 'bodyweight-reps', equipment: ['bodyweight'], kind: 'compound' } as const;
export const DIPS = { id: 'dips', metric: 'bodyweight-reps', equipment: ['parallel-bars', 'loading-belt'], kind: 'compound' } as const;
export const FARMER = { id: 'farmer-carry', metric: 'distance', equipment: ['dumbbell', 'kettlebell'] } as const;

/** Profil « poids de corps » : aucun lest possible (ni ceinture, ni haltère, ni kettlebell, ni disque). */
export const BODYWEIGHT_ONLY: ProgressionEquipment = {
  inventory: { available: ['parallel-bars', 'pull-up-bar'], forced: [], forbidden: [], bodyweight: true, barbells: [], platesPerSideKg: [], dumbbells: null, kettlebellsKg: [], machines: [], cables: [] },
  increments: {},
};

/** Ceinture de lest et disques de 1,25 / 2,5 / 5 kg (deux de chaque par côté), sans haltère. */
export const BELT_GYM: ProgressionEquipment = {
  inventory: {
    ...BODYWEIGHT_ONLY.inventory,
    available: ['parallel-bars', 'pull-up-bar', 'loading-belt'],
    platesPerSideKg: [1.25, 2.5, 5].map((weightKg) => ({ weightKg, count: 2 })),
  },
  increments: {},
};

/** Séance close chronométrée de `daysBefore` jours : séries `timed` validées, durées en secondes. */
export function timedSession(daysBefore: number, seconds: readonly number[], over: Partial<ExerciseSession> = {}): ExerciseSession {
  seq += 1;
  return {
    workoutId: `t-${String(daysBefore).padStart(3, '0')}-${String(seq)}`,
    endedAt: daysAgo(daysBefore),
    difficulty: null,
    sets: seconds.map((durationSec, position) => set(null, null, { position, setKind: 'timed', durationSec })),
    ...over,
  };
}

/** Séance close au poids du corps : lest `ballastKg` (null : aucun), répétitions par série. */
export const bwSession = (daysBefore: number, ballastKg: number | null, reps: readonly number[], over: Partial<ExerciseSession> = {}): ExerciseSession => {
  const s = session(daysBefore, 0, reps, over);
  return { ...s, sets: s.sets.map((x) => ({ ...x, loadKg: ballastKg })) };
};

/** MOTEUR-0307 (BL-112) : séance close d'un exercice de distance (portés) : charge tenue `loadKg` (null : aucune), mètres par série. */
export function distanceSession(daysBefore: number, loadKg: number | null, meters: readonly (number | null)[], over: Partial<ExerciseSession> = {}): ExerciseSession {
  seq += 1;
  return {
    workoutId: `d-${String(daysBefore).padStart(3, '0')}-${String(seq)}`,
    endedAt: daysAgo(daysBefore),
    difficulty: null,
    sets: meters.map((distanceM, position) => set(loadKg, null, { position, distanceM })),
    ...over,
  };
}
