import { describe, expect, it } from 'vitest';
import { ALL_DAYS, type Supplement } from '../../domain/nutrition/supplements';
import type { LocalDate, LocalTime } from '../../domain/types';
import { createFakeNotificationScheduler } from '../../platform/notifications';
import { createRecoveryNotificationService, type RecoveryNotificationDeps } from './recoveryNotifications';
import { createSupplementNotificationService, type SupplementNotificationDeps } from './supplementNotifications';

/** AUDIT-0.34 (SF-2) : un réglage illisible n'est jamais « désactivé » ; les rappels déjà posés restent posés. Même règle que les mesures (D-804). */
const CLOCK = { nowMs: () => Date.parse('2026-11-13T06:00:00Z'), zone: () => 'Europe/Paris' }; // 07:00 à Paris
const sup: Supplement = { id: '30000000-0000-4000-8000-000000000001', name: 'Synthétique', dose: 5, unit: 'g', times: ['08:00' as LocalTime], days: ALL_DAYS, active: true, since: '2026-11-01' as LocalDate };

/** Réglages en mémoire dont une clé peut devenir illisible. */
function settings() {
  const store = new Map<string, unknown>();
  const broken = new Set<string>();
  return {
    store,
    broken,
    get: async (key: string): Promise<unknown> => {
      if (broken.has(key)) throw new Error('lecture impossible');
      return store.get(key) ?? null;
    },
    set: async (key: string, value: unknown): Promise<void> => {
      if (broken.has(key)) throw new Error('écriture impossible');
      store.set(key, value);
    },
  };
}

function recovery() {
  const s = settings();
  const logs: string[] = [];
  const scheduler = createFakeNotificationScheduler();
  const score = { fails: false };
  const service = createRecoveryNotificationService({
    scheduler,
    clock: CLOCK,
    settings: s as unknown as RecoveryNotificationDeps['settings'],
    todayScore: async () => {
      if (score.fails) throw new Error('lecture impossible');
      return 62;
    },
    log: (code) => logs.push(code),
  });
  return { service, s, logs, scheduler, score };
}

describe('SF-2 : rappels de récupération, lecture en échec', () => {
  async function planned() {
    const ctx = recovery();
    ctx.s.store.set('recovery.bedtimeProposal', { v: 1, day: '2026-11-13', time: '23:00' });
    await ctx.service.setPrefs({ v: 1, bedtime: true, morning: true });
    const before = await ctx.scheduler.pending();
    expect(before).toHaveLength(8);
    return { ...ctx, before };
  }

  it.each(['recovery.notificationPrefs', 'recovery.bedtimeProposal'])('%s illisible : « failed », rappels posés gardés', async (key) => {
    const { service, s, scheduler, before, logs } = await planned();
    s.broken.add(key);
    expect(await service.replan()).toMatchObject({ status: 'failed' });
    expect(await scheduler.pending()).toEqual(before);
    expect(logs).toContain('recovery-notifications-failed');
  });

  it('score du jour illisible : « failed », rappels posés gardés (jamais lu comme une abstention)', async () => {
    const { service, scheduler, before, score } = await planned();
    score.fails = true;
    expect(await service.replan()).toMatchObject({ status: 'failed' });
    expect(await scheduler.pending()).toEqual(before);
  });

  it('l’écran apprend l’échec : readPrefs et readProposal rejettent', async () => {
    const { service, s } = recovery();
    s.broken.add('recovery.notificationPrefs').add('recovery.bedtimeProposal');
    await expect(service.readPrefs()).rejects.toThrow();
    await expect(service.readProposal()).rejects.toThrow();
  });
});

describe('SF-2 : rappels de compléments, lecture en échec', () => {
  function setup() {
    const s = settings();
    const scheduler = createFakeNotificationScheduler();
    const service = createSupplementNotificationService({
      scheduler,
      clock: CLOCK,
      settings: s as unknown as SupplementNotificationDeps['settings'],
      load: async () => ({ supplements: [sup], intakes: [] }),
      log: () => undefined,
    });
    return { service, s, scheduler };
  }

  it('réglage illisible : « failed », rappels posés gardés, readPrefs rejette', async () => {
    const { service, s, scheduler } = setup();
    await service.setPrefs({ v: 1, enabled: true });
    const before = await scheduler.pending();
    expect(before).toHaveLength(3);
    s.broken.add('supplements.notificationPrefs');
    expect(await service.replan()).toMatchObject({ status: 'failed' });
    expect(await scheduler.pending()).toEqual(before);
    await expect(service.readPrefs()).rejects.toThrow();
  });

  it('choix non enregistré : le résultat le dit (`saveFailed`), distinct d’une planification en échec', async () => {
    const { service, s } = setup();
    s.broken.add('supplements.notificationPrefs');
    expect(await service.requestPermissionAndReplan({ v: 1, enabled: true })).toMatchObject({ status: 'failed', saveFailed: true });
  });
});
