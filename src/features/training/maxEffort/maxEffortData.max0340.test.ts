import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { declareInjury } from '../../../domain/training/injuries';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RecoveryDayOutput } from '../../../domain/recovery';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import type { MesocycleRecord } from '../../../db/repositories/mesocycleRepository';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { saveInjuries } from '../../settings/injuries/injuriesStore';
import { postponementText } from './postponement';
import { ignoreMaxEffort, loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/** MAX-0340 (relecture à froid) : séance faite jamais reproposée après une pause ; gênes illisibles : aucune proposition. Valeurs inventées. */
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 360).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const day = (d: string): LocalDate => d as LocalDate;
const noon = (month: number, d: number): number => new Date(2026, month - 1, d, 12, 0, 0).getTime();
let db: TestDb;
let cycle: MesocycleRecord;
beforeAll(async () => {
  await (await import('../content')).loadTrainingContent();
}, 60_000);
beforeEach(async () => {
  // Cycle de 4 semaines commencé le 12/10 : décharge finie le 8/11, fenêtre ouverte le 9/11.
  db = await openBaseDb('60000000-0000-4000-8000-000000000343' as DeviceId, noon(10, 20));
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const repo = await db.data.repos.workouts();
  const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 75 });
  await repo.close(w.id);
  const spec = createMesocycleSpec({ routineId: u(1), startDate: day('2026-10-12'), weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  cycle = await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: day('2026-10-20') }));
});
afterEach(async () => {
  await db.close();
});

describe('proposition de la séance effort maximal', () => {
  it('faite le 10/11, pause du 11 au 25/11 : jamais reproposée le 30/11 (fenêtre et séance faite dans la même unité, jours effectifs)', async () => {
    db.clock.set(noon(11, 10));
    const offer = await loadMaxEffortProposal(db.data, cycle, day('2026-11-10'));
    if (offer === null) throw new Error('proposition');
    expect(await startMaxEffort(db.data, offer, day('2026-11-10'))).toBe('started');
    const repo = await db.data.repos.workouts();
    const open = await repo.getOpen();
    if (open === null) throw new Error('séance');
    for (const s of open.sets) await repo.validateSet(s.id, { reps: 6, loadKg: s.targetLoadKg ?? 20 });
    await repo.close(open.id);
    db.clock.set(noon(11, 30));
    const paused = { ...cycle, pauses: [{ from: day('2026-11-11'), to: day('2026-11-25'), lightWeek: false }] };
    expect(await loadMaxEffortProposal(db.data, paused, day('2026-11-30'))).toBeNull();
  });

  it('non faite, même pause : encore proposée le 30/11 (7 jours effectifs)', async () => {
    db.clock.set(noon(11, 30));
    const paused = { ...cycle, pauses: [{ from: day('2026-11-11'), to: day('2026-11-25'), lightWeek: false }] };
    expect((await loadMaxEffortProposal(db.data, paused, day('2026-11-30')))?.kind).toBe('offer');
  });

  describe('lancement depuis un écran resté ouvert : la proposition est revérifiée, rien n’est écrit si elle ne vaut plus', () => {
    const TODAY = day('2026-11-10');
    const shown = async () => {
      db.clock.set(noon(11, 10));
      const offer = await loadMaxEffortProposal(db.data, cycle, TODAY);
      if (offer?.kind !== 'offer') throw new Error('proposition');
      return offer;
    };
    const refused = async (offer: Awaited<ReturnType<typeof shown>>, today = TODAY, why: Awaited<ReturnType<typeof startMaxEffort>> = 'gone') => {
      expect(await startMaxEffort(db.data, offer, today)).toBe(why);
      expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
    };

    it('déjà faite : pas de seconde séance', async () => {
      const offer = await shown();
      expect(await startMaxEffort(db.data, offer, TODAY)).toBe('started');
      const repo = await db.data.repos.workouts();
      const open = await repo.getOpen();
      if (open === null) throw new Error('séance');
      for (const s of open.sets) await repo.validateSet(s.id, { reps: 6, loadKg: s.targetLoadKg ?? 20 });
      await repo.close(open.id);
      await refused(offer);
    });

    it('refusée depuis (ici ou sur l’autre appareil)', async () => {
      const offer = await shown();
      await ignoreMaxEffort(db.data, offer);
      await refused(offer);
    });

    it('récupération devenue basse, puis illisible', async () => {
      const offer = await shown();
      await (await db.data.repos.recovery()).saveDay({
        summary: {
          day: TODAY, level: 'C', recovery: 20, abstainReason: null, quality: 'good', exertion: 2, exertionPrevDay: 3, sleepMinutes: null, sleepNeedMinutes: 450, sleepScore: null,
          bedtimeSigmaMinutes: null, targetZone: null, hrvMs: null, restingHr: null, learningNights: 14, contributors: [], explanationKeys: [], computedAt: new Date(db.clock.nowMs()).toISOString(),
        },
        muscles: [],
      });
      await refused(offer);
      await db.driver.execute('DROP TABLE recovery_day');
      await refused(offer);
    });

    it('fenêtre passée (écran ouvert depuis 14 jours), ou cycle clos par le bilan', async () => {
      const offer = await shown();
      await refused(offer, day('2026-11-23'));
      await db.driver.execute("UPDATE mesocycle SET status = 'completed', outcome = 'repeat', ended_on = '2026-11-10'");
      await refused(offer);
    });

    it('gêne déclarée depuis l’affichage : le mouvement évité n’est jamais lancé, l’ancien plan non plus', async () => {
      await db.data.transaction(async (r) =>
        (await r.trainingRoutines()).addExercise(u(2), { id: u(4), exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 1 }),
      );
      const repo = await db.data.repos.workouts();
      const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
      for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 75 });
      await repo.close(w.id);
      const offer = await shown();
      expect(offer.movements.map((m) => m.exerciseId)).toEqual(['bench-press-barbell', 'squat-barbell']);
      const before = await (await db.data.repos.injuries()).read();
      const declared = declareInjury(before, { id: u(90), muscleId: null, patterns: ['push-horizontal'], startedOn: TODAY, note: null }, TODAY);
      if (!declared.ok) throw new Error(declared.issue);
      await saveInjuries(db.data.repos, before, declared.value);
      await refused(offer, TODAY, 'changed');
      const again = await shown();
      expect(again.movements.map((m) => m.exerciseId)).toEqual(['squat-barbell']);
      expect(await startMaxEffort(db.data, again, TODAY)).toBe('started');
      expect((await repo.getOpen())?.sets.every((s) => s.exerciseId === 'squat-barbell')).toBe(true);
    });

    it('séance déjà ouverte : dit comme tel, l’autre séance reste intacte', async () => {
      const offer = await shown();
      const repo = await db.data.repos.workouts();
      const other = await repo.start({ source: 'empty', name: 'Libre' });
      expect(await startMaxEffort(db.data, offer, TODAY)).toBe('open');
      expect((await repo.getOpen())?.id).toBe(other.id);
    });
  });

  describe('récupération : une ligne ancienne illisible ne bloque pas la séance (D-1414, D-1415)', () => {
    const TODAY = day('2026-11-10');
    const save = async (d: string, over: Partial<RecoveryDayOutput['summary']> = {}) =>
      (await db.data.repos.recovery()).saveDay({
        summary: {
          day: d, level: 'C', recovery: 80, abstainReason: null, quality: 'good', exertion: 2, exertionPrevDay: 3, sleepMinutes: 450, sleepNeedMinutes: 450, sleepScore: null,
          bedtimeSigmaMinutes: null, targetZone: null, hrvMs: 50, restingHr: 50, learningNights: 14, contributors: [], explanationKeys: [], computedAt: new Date(db.clock.nowMs()).toISOString(), ...over,
        },
        muscles: [],
      });
    const breakDay = (d: string) => db.driver.execute("UPDATE recovery_day SET contributors = '[1]' WHERE date = ?", [d]);
    const proposed = () => loadMaxEffortProposal(db.data, cycle, TODAY);
    beforeEach(async () => {
      db.clock.set(noon(11, 10));
      for (let d = 1; d <= 9; d += 1) await save(`2026-11-0${String(d)}`);
    });

    it('jour même lisible et bon : proposée', async () => {
      await save(TODAY);
      await breakDay('2026-11-01');
      expect((await proposed())?.kind).toBe('offer');
    });

    it('jour même lisible : score et sommeil reportent encore ; la FC, sans base calculable, ne reporte rien', async () => {
      await save(TODAY, { recovery: 20, sleepMinutes: 310, restingHr: 70 });
      await breakDay('2026-11-01');
      expect((await proposed())?.postponements.map((p) => p.kind)).toEqual(['recovery', 'sleep']);
    });

    /** D-1436 (Q-246 B) : échec gardé du dernier import Santé, réglage local de l'iPhone. */
    const trouble = (value: unknown) => db.data.repos.settings.set('recovery.importTrouble', value);
    const unread = (type: string) => ({ v: 1, whole: null, files: [{ type, cause: 'unread', at: '2026-11-10T06:00:00.000Z' }], recomputeAt: null });

    it('import Santé en échec : non proposée, lancement refusé, raison dite ; levé dès que le fichier est lu', async () => {
      const offer = await proposed();
      if (offer?.kind !== 'offer') throw new Error('proposition');
      for (const value of [unread('sommeil'), unread('hrv'), unread('fc-repos'), { v: 1, whole: { cause: 'folder', at: '2026-11-10T06:00:00.000Z' }, files: [], recomputeAt: null }, { v: 1, whole: null, files: [], recomputeAt: '2026-11-10T06:00:00.000Z' }]) {
        await trouble(value);
        const p = await proposed();
        expect(p?.kind).toBe('importFailed');
        expect(p === null ? null : postponementText(p)?.title).toBe('Séance effort maximal non proposée : import Santé en échec');
        expect(await startMaxEffort(db.data, offer, TODAY)).toBe('gone');
      }
      expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
      await trouble(null);
      expect(await startMaxEffort(db.data, offer, TODAY)).toBe('started');
    });

    it('fichier de pas non lu : sans effet (les pas n’entrent pas dans la récupération) ; mesure basse lue : la raison mesurée d’abord', async () => {
      await trouble(unread('pas'));
      expect((await proposed())?.kind).toBe('offer');
      await trouble(unread('hrv'));
      await save(TODAY, { sleepMinutes: 310 });
      expect((await proposed())?.kind).toBe('postponed');
    });

    it('import jamais réussi et aucun résumé (import non utilisé) : sans effet, comme la carte Récupération', async () => {
      await db.driver.execute('DELETE FROM recovery_day');
      await trouble({ v: 1, whole: { cause: 'folder', at: '2026-11-10T06:00:00.000Z' }, files: [], recomputeAt: null });
      expect((await proposed())?.kind).toBe('offer');
    });

    it('jour même illisible : non proposée, raison dite', async () => {
      await save(TODAY);
      await breakDay(TODAY);
      expect((await proposed())?.kind).toBe('unreadable');
    });
  });

  it('dernier jour de la fenêtre : jamais « reproposée demain » ni « la séance reviendra » ; la veille, si', async () => {
    const at = async (d: string) => {
      const p = await loadMaxEffortProposal(db.data, cycle, day(d));
      if (p === null) throw new Error('proposition');
      const low = { ...p, kind: 'postponed' as const, postponements: [{ kind: 'recovery' as const, score: 20 }] };
      return [postponementText(low)?.info, postponementText({ ...p, kind: 'unreadable' })?.info];
    };
    const [low, unreadable] = await at('2026-11-21');
    expect(low).toBe('Recovery du jour : 20 ; seuil : 33. Elle sera reproposée demain.');
    expect(unreadable).toMatch(/La séance reviendra quand elle sera lisible\.$/);
    expect(await at('2026-11-22')).toEqual(['Recovery du jour : 20 ; seuil : 33.', 'Ta récupération n’a pas pu être lue : impossible de vérifier que tu es prêt pour un test.']);
  });

  it('gênes illisibles : aucune proposition, l’erreur remonte à l’écran qui la journalise', async () => {
    db.clock.set(noon(11, 10));
    await db.driver.execute('DROP TABLE injury');
    await expect(loadMaxEffortProposal(db.data, cycle, day('2026-11-10'))).rejects.toThrow();
  });
});
