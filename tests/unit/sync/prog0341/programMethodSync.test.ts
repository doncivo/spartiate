import { afterEach, describe, expect, it } from 'vitest';
import ppl from '../../../../content/programs/ppl-reddit-6j.json';
import stronglifts from '../../../../content/programs/stronglifts-5x5.json';
import { createManualClock } from '../../../../src/domain/clock';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import { createExerciseCatalog } from '../../../../src/domain/training';
import { emptyMethodState } from '../../../../src/domain/training/methodEngine';
import type { Id, IsoDateTime } from '../../../../src/domain/types';
import { migrate } from '../../../../src/db/migrator';
import { migrations } from '../../../../src/db/migrations';
import { reintegrateUnknownFields } from '../../../../src/db/repositories';
import { programToRoutine, type StarterProgram } from '../../../../src/features/training/content';
import { resetAllData } from '../../../../src/sync/dataReset';
import { createMemorySyncLogger } from '../../../../src/sync/log';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * PROG-0341 (D-26, ADR 0021, Q-88 A) : méthode des programmes connus, publiée. Périmètre de non-régression : (a) routine chargée sur un appareil
 * (méthode sur la routine et ses lignes) et état de méthode, vus sur l'autre ; (b) conflit hors ligne sur le même état (identifiant naturel : une seule
 * ligne, dernière écriture par champ, même résultat des deux côtés) ; (c) instantané : un appareil qui rejoint tard reçoit routine et états ;
 * (d) « Repartir de zéro » : états effacés partout ; (e) appareil resté en schéma 28 : colonnes et table gardées dans `sync_unknown`, réintégrées après
 * la migration 0032. Horloges manuelles, données synthétiques.
 */
const PC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const IPHONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
let n = 0;
const ids = { next: () => (`50000000-0000-4000-8000-${String(++n).padStart(12, '0')}`) as Id };

async function pcAndIphone(schemaPc: SimSchema = 'i0'): Promise<[SimDevice, SimDevice]> {
  const pc = await createSimDevice(PC, { name: 'PC', schema: schemaPc });
  const iphone = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(pc.clock.nowMs()) });
  devices = [pc, iphone];
  await setupFirst(pc);
  await pc.cycle();
  await pair(pc, iphone);
  await iphone.cycle();
  syncFolders(devices);
  await pc.cycle();
  return [pc, iphone];
}
async function roundTrip(list: readonly SimDevice[] = devices): Promise<void> {
  for (let i = 0; i < 2; i += 1) {
    for (const d of list) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(list);
  }
}
async function loadProgram(d: SimDevice): Promise<string> {
  const routine = programToRoutine(stronglifts as unknown as StarterProgram, createExerciseCatalog([]), ids);
  await d.data.transaction(async (r) => {
    await (await r.trainingRoutines()).create(routine);
    await (await r.programMethods()).save(routine.id, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 60 });
  });
  return routine.id;
}
/** États vivants relus par le repository (forme métier, indépendante des colonnes), avec leur identifiant. */
async function states(d: SimDevice): Promise<readonly Record<string, unknown>[]> {
  const repo = await d.data.repos.programMethods();
  const routines = await d.driver.select<{ id: string }>('SELECT id FROM routine WHERE deleted_at IS NULL ORDER BY id');
  const out: Record<string, unknown>[] = [];
  for (const r of routines) for (const st of (await repo.states(r.id)).states) out.push({ id: `${r.id}|${st.slot}|${st.exerciseId}`, slot: st.slot, load_kg: st.loadKg, failures: st.failures, last_action: st.lastAction, gone: 0 });
  return out;
}
const methods = (d: SimDevice) => d.driver.select('SELECT r.progression_method AS m, COUNT(e.method_prescription) AS lines FROM routine r JOIN routine_day dd ON dd.routine_id = r.id JOIN routine_exercise e ON e.routine_day_id = dd.id GROUP BY r.id');

describe('(a) routine à méthode et état vus sur l’autre appareil', () => {
  it('chargée sur l’iPhone → méthode, lignes et état identiques sur le PC', async () => {
    const [pc, iphone] = await pcAndIphone();
    await loadProgram(iphone);
    await roundTrip();
    expect(await methods(pc)).toEqual(await methods(iphone));
    expect(await methods(pc)).toEqual([{ m: 'linear', lines: expect.any(Number) }]);
    expect(await states(pc)).toEqual(await states(iphone));
    expect((await states(pc)).length).toBe(1);
  });
});

describe('(b) conflit hors ligne sur le même état', () => {
  it('même identifiant naturel des deux côtés : une seule ligne, l’état ENTIER d’un des deux appareils (jamais un mélange), même résultat partout', async () => {
    const [pc, iphone] = await pcAndIphone();
    const routineId = await loadProgram(pc);
    await roundTrip();
    await (await pc.data.repos.programMethods()).save(routineId, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 62.5, lastAction: 'increase' });
    iphone.clock.advance(5_000);
    await (await iphone.data.repos.programMethods()).save(routineId, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 60, failures: 1, lastAction: 'hold' });
    await roundTrip();
    await roundTrip();
    expect(await states(pc)).toEqual(await states(iphone));
    expect(await states(pc)).toEqual([{ id: `${routineId}|linear|squat-barbell`, slot: 'linear', load_kg: 60, failures: 1, last_action: 'hold', gone: 0 }]);
  });
});

describe('(c) instantané : un appareil qui rejoint tard', () => {
  it('routine à méthode et état arrivent par l’instantané', async () => {
    const writer = await createSimDevice(PC, { name: 'PC', schema: 'i0' });
    const late = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(writer.clock.nowMs()) });
    devices = [writer, late];
    await setupFirst(writer);
    await writer.cycle();
    await loadProgram(writer);
    await writer.cycle();
    writer.clock.advance(8 * 86_400_000);
    late.clock.advance(8 * 86_400_000);
    await writer.cycle();
    writer.clock.advance(11 * 60_000);
    late.clock.advance(11 * 60_000);
    await pair(writer, late);
    await late.cycle();
    expect(await states(late)).toEqual(await states(writer));
    expect(await methods(late)).toEqual(await methods(writer));
  });
});

describe('(d) « Repartir de zéro »', () => {
  it('les états de méthode sont effacés sur les deux appareils', async () => {
    const [pc, iphone] = await pcAndIphone();
    await loadProgram(iphone);
    await roundTrip();
    pc.clock.advance(1_000);
    expect((await resetAllData(pc.data, SYNC_CATALOGUE, createMemorySyncLogger())).kind).toBe('done');
    await roundTrip();
    await roundTrip();
    for (const d of [pc, iphone]) expect(await d.driver.select('SELECT COUNT(*) AS n FROM program_method_state WHERE deleted_at IS NULL'), d.id).toEqual([{ n: 0 }]);
  });
});

describe('(e) appareil resté en schéma 28 (ADR 0011 §7.2)', () => {
  it('table et colonnes reçues : aucune erreur, gardées dans sync_unknown ; réintégrées après la migration 0032', async () => {
    const [pc, iphone] = await pcAndIphone('v28');
    await loadProgram(iphone);
    await roundTrip();
    expect((await pc.driver.select<{ table_name: string }>('SELECT DISTINCT table_name FROM sync_unknown ORDER BY table_name')).map((r) => r.table_name)).toEqual(['program_method_state', 'routine', 'routine_exercise']);
    expect(await pc.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    await migrate(pc.driver, migrations);
    await reintegrateUnknownFields(pc.driver, { catalogue: SYNC_CATALOGUE, now: new Date(pc.clock.nowMs()).toISOString() as IsoDateTime });
    expect(await pc.driver.select('SELECT 1 FROM sync_unknown')).toEqual([]);
    expect(await states(pc)).toEqual(await states(iphone));
    expect(await methods(pc)).toEqual(await methods(iphone));
  });
});
describe('(f) deux clôtures hors ligne sur le même état (PPL, squat des jours 3 et 6)', () => {
  it('chaque appareil calcule un état complet ; après la synchro, les deux ont le même, et c’est l’un des deux calculés (aucun mélange)', async () => {
    const [pc, iphone] = await pcAndIphone();
    const routine = programToRoutine(ppl as unknown as StarterProgram, createExerciseCatalog([]), ids);
    await pc.data.transaction(async (r) => {
      await (await r.trainingRoutines()).create(routine);
      await (await r.programMethods()).save(routine.id, { ...emptyMethodState('squat-barbell', 'linear'), loadKg: 60, failures: 1 });
    });
    await roundTrip();
    const closeDay = async (d: SimDevice, dayIndex: number, reps: number): Promise<void> => {
      const workouts = await d.data.repos.workouts();
      const w = await workouts.start({ source: 'routine', routineId: routine.id, dayId: routine.days[dayIndex]?.id as string });
      for (const set of w.sets) await workouts.validateSet(set.id, { loadKg: set.exerciseId === 'squat-barbell' ? 60 : 20, reps: set.exerciseId === 'squat-barbell' ? reps : 8 });
      await d.data.transaction(async (r) => {
        await (await r.workouts()).close(w.id);
        await (await r.programMethods()).applyClosedWorkout(w.id, { reduced: new Set() });
      });
    };
    await closeDay(pc, 2, 5); // jour 3 réussi : +2,5 kg, échecs remis à 0
    iphone.clock.advance(5_000);
    await closeDay(iphone, 5, 3); // jour 6 manqué : 2 échecs
    const computed = [await states(pc), await states(iphone)];
    expect(computed[0]).not.toEqual(computed[1]);
    await roundTrip();
    await roundTrip();
    expect(await states(pc)).toEqual(await states(iphone));
    expect(computed).toContainEqual(await states(pc));
  });
});
