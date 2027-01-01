import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACK_RULES } from '../../domain/cardio';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { setGeolocation, type GeoEvent, type Geolocation } from '../../platform/geolocation';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { CardioView } from './CardioView';
import { GPS_DRAFT_KEY, readGpsDraft, writeGpsDraft } from './gpsDraft';

/**
 * AUDIT-0.34, UB-1 : un suivi GPS déjà gardé est encore proposé après un refus de localisation (ou un GPS indisponible), jamais écrasé par un
 * nouveau suivi à 0 km. Positions SYNTHÉTIQUES le long d'un méridien depuis 0° / 0°.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003ab' as DeviceId;
const NOW = '2026-11-13T17:00:00.000Z';
let db: TestDb;

interface FakeGps {
  readonly geo: Geolocation;
  /** État simulé du GPS, changé en cours de test (la façade est résolue au rendu). */
  readonly mode: { permission: 'granted' | 'denied'; watchFails: boolean };
  readonly calls: { watching: number; stopped: number };
  emit(event: GeoEvent): void;
  /** Rejette le `watch` en attente (`mode.watchFails`). */
  failWatch(): void;
}
function fakeGps(): FakeGps {
  let listener: ((e: GeoEvent) => void) | null = null;
  let rejectWatch: ((error: Error) => void) | null = null;
  const calls = { watching: 0, stopped: 0 };
  const mode: FakeGps['mode'] = { permission: 'granted', watchFails: false };
  return {
    mode,
    calls,
    emit: (e) => act(() => listener?.(e)),
    failWatch: () => {
      if (rejectWatch === null) throw new Error('aucun suivi en attente');
      rejectWatch(new Error('indisponible'));
    },
    geo: {
      available: true,
      permission: async () => mode.permission,
      request: async () => 'granted',
      watch: async (cb) => {
        // Échec après l'affichage du suivi, comme le plugin : déclenché par le test (`failWatch`), jamais par une durée.
        if (mode.watchFails) return new Promise((_, reject) => (rejectWatch = reject));
        calls.watching += 1;
        listener = cb;
        return async () => {
          calls.stopped += 1;
          listener = null;
        };
      },
    },
  };
}
const fix = (i: number): GeoEvent => ({ kind: 'fix', fix: { lat: i * 0.001, lon: 0, accuracyM: 5, at: Date.parse(NOW) + i * 30_000 } });
const mount = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'ios' } })}>
      <CardioView timeZone="Europe/Paris" />
    </AppContainerProvider>,
  );
const region = () => screen.findByRole('region', { name: 'Suivi GPS' });

/** Suivi de trois points (0,222 km en 1 min), puis l'app est fermée de force (écran démonté) et rouverte 10 min plus tard. */
async function trackThenRelaunch(gps: FakeGps): Promise<HTMLElement> {
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
  await screen.findByText('En attente du signal GPS…');
  gps.emit(fix(0));
  db.clock.advance(30_000);
  gps.emit(fix(1));
  db.clock.advance(30_000);
  gps.emit(fix(2));
  await screen.findByText('Suivi en cours : 1 min · 0,2 km');
  cleanup();
  db.clock.advance(10 * 60_000);
  mount();
  return region();
}

beforeEach(async () => {
  localStorage.removeItem(GPS_DRAFT_KEY);
  db = await openBaseDb(DEVICE, NOW);
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('aucune requête réseau attendue'))));
});
afterEach(async () => {
  cleanup();
  setGeolocation(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem(GPS_DRAFT_KEY);
  await db.close();
});

const DENIED = /Localisation refusée/;
const KEPT = /^Le suivi déjà fait est gardé/;
async function expectOffered(): Promise<void> {
  // Un suivi est gardé : aucune consigne de saisie à la main à côté.
  expect(screen.queryByText(/à la main/)).toBeNull();
  expect(await screen.findByRole('button', { name: 'Reprendre le suivi' })).toBeInTheDocument();
  expect(within(await region()).getByText('0,22')).toBeInTheDocument();
  expect(screen.getByText(KEPT)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Démarrer le suivi GPS' })).toBeNull();
}

describe('AUDIT-0.34 UB-1 : suivi gardé après un refus de localisation', () => {
  it('« Reprendre » refusé : message de refus et suivi encore proposé ; localisation autorisée, il reprend où il en était', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    gps.mode.permission = 'denied';
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Reprendre le suivi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED);
    await expectOffered();
    gps.mode.permission = 'granted';
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre le suivi' }));
    await vi.waitFor(() => expect(gps.calls.watching).toBe(2));
    gps.emit(fix(3));
    expect(within(await region()).getByText('0,33')).toBeInTheDocument();
  });

  it('accès retiré pendant la sortie : le suivi jusque-là est proposé', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    for (const i of [0, 1, 2]) {
      gps.emit(fix(i));
      db.clock.advance(1_000);
    }
    gps.emit({ kind: 'error', code: 'denied' });
    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED);
    await expectOffered();
  });

  it('accès retiré, stockage local plein : le suivi en mémoire est quand même proposé', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    for (const i of [0, 1, 2]) gps.emit(fix(i));
    gps.emit({ kind: 'error', code: 'denied' });
    await expectOffered();
    expect(screen.getByText('Suivi non gardé sur l’appareil : une fermeture de l’app le perdrait.')).toBeInTheDocument();
  });

  it('GPS indisponible à la reprise : le suivi reste proposé', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    gps.mode.watchFails = true;
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Reprendre le suivi' }));
    await screen.findByRole('list', { name: 'Suivi en cours' });
    gps.failWatch();
    expect(await screen.findByRole('alert')).toHaveTextContent('GPS indisponible');
    await expectOffered();
    // L'attente avant la reprise ratée n'entre pas dans la durée.
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter et reporter' }));
    expect(screen.getByLabelText('Durée (min ou h:mm:ss)')).toHaveValue('1:00');
  });

  it('tracé au plafond de points, repris puis accès retiré : la distance parcourue depuis la reprise est gardée', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    // Un point tous les 11 m environ, toutes les 5 s, jusqu'au plafond : ensuite la distance augmente, plus le nombre de points.
    const startMs = Date.parse(NOW) - TRACK_RULES.maxPoints * 5_000;
    const points = Array.from({ length: TRACK_RULES.maxPoints }, (_, i) => ({ lat: i * 0.0001, lon: 0, accuracyM: 5, at: startMs + i * 5_000 }));
    expect(writeGpsDraft({ startMs, savedMs: Date.parse(NOW), stoppedMs: null, distanceM: 111_000, truncated: false, points })).toBe(true);
    mount();
    fireEvent.click(within(await region()).getByRole('button', { name: 'Reprendre le suivi' }));
    await vi.waitFor(() => expect(gps.calls.watching).toBe(1));
    gps.emit({ kind: 'fix', fix: { lat: TRACK_RULES.maxPoints * 0.0001 + 0.01, lon: 0, accuracyM: 5, at: Date.parse(NOW) + 300_000 } });
    gps.emit({ kind: 'error', code: 'denied' });
    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED);
    expect(readGpsDraft()?.distanceM).toBeGreaterThan(112_000);
    expect(within(await region()).getByText('112,31')).toBeInTheDocument();
  });

  it('reprise ratée, distance recalculée un peu au-dessus de celle gardée (arrondi des points) : aucune attente ajoutée à la durée', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    gps.mode.watchFails = true;
    const at = Date.parse(NOW);
    const points = [0, 1, 2].map((i) => ({ lat: i * 0.001, lon: 0, accuracyM: 5, at: at + i * 30_000 }));
    writeGpsDraft({ startMs: at, savedMs: at + 60_000, stoppedMs: null, distanceM: 222.3, truncated: false, points });
    db.clock.advance(11 * 60_000);
    mount();
    fireEvent.click(within(await region()).getByRole('button', { name: 'Reprendre le suivi' }));
    await screen.findByRole('list', { name: 'Suivi en cours' });
    gps.failWatch();
    expect(await screen.findByRole('alert')).toHaveTextContent('GPS indisponible');
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter et reporter' }));
    expect(screen.getByLabelText('Durée (min ou h:mm:ss)')).toHaveValue('1:00');
  });

  it('aucun suivi gardé : refus dit, « Démarrer le suivi GPS » reste là', async () => {
    setGeolocation({ ...fakeGps().geo, permission: async () => 'denied' });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED);
    expect(screen.getByRole('button', { name: 'Démarrer le suivi GPS' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reprendre le suivi' })).toBeNull();
  });
});
