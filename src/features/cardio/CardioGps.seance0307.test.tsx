import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { setGeolocation, type GeoEvent, type Geolocation } from '../../platform/geolocation';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { CardioView } from './CardioView';
import { META } from '../../sync/meta';
import { GPS_DRAFT_KEY, RESET_WIPED_AT_META } from './gpsDraft';

/**
 * SEANCE-0307 (C-067, D-222) : le suivi GPS en cours est gardé sur l'appareil (stockage local de la WebView, jamais en base, jamais publié,
 * exporté, journalisé ni envoyé) : une fermeture forcée ou une relance ne le perd plus. À la réouverture : « Reprendre le suivi », « Arrêter et
 * reporter » ou « Abandonner le suivi ». Positions SYNTHÉTIQUES le long d'un méridien depuis 0° / 0°.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003aa' as DeviceId;
const NOW = '2026-11-13T17:00:00.000Z';
let db: TestDb;

interface FakeGps {
  readonly geo: Geolocation;
  readonly calls: { watching: number; stopped: number };
  emit(event: GeoEvent): void;
}
function fakeGps(): FakeGps {
  let listener: ((e: GeoEvent) => void) | null = null;
  const calls = { watching: 0, stopped: 0 };
  return {
    calls,
    emit: (e) => act(() => listener?.(e)),
    geo: {
      available: true,
      permission: async () => 'granted',
      request: async () => 'granted',
      watch: async (cb) => {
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
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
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

describe('C-067 : suivi GPS gardé après une fermeture de l’app', () => {
  it('réouverture : suivi interrompu dit, distance gardée ; « Arrêter et reporter » remplit le formulaire ; l’enregistrement efface le brouillon', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    expect(within(gpsRegion).getByText('Suivi interrompu par la fermeture de l’app : reprends-le ou reporte ce qui a été suivi.')).toBeInTheDocument();
    expect(within(gpsRegion).getByText('0,22')).toBeInTheDocument();
    expect(gps.calls.watching).toBe(1);
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Arrêter et reporter' }));
    expect(await screen.findByText('Durée et distance reportées : vérifie le ressenti, puis enregistre.')).toBeInTheDocument();
    // La durée s'arrête au dernier instant gardé (1 min), pas à la réouverture.
    expect(field('Durée (min ou h:mm:ss)').value).toBe('1:00');
    expect(field('Distance (km, facultative)').value).toBe('0,222');
    expect(field('Heure de début').value).toBe('18:00');
    fireEvent.click(within(screen.getByRole('group', { name: 'Ressenti (1 à 10)' })).getByRole('button', { name: '6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Séance enregistrée.')).toBeInTheDocument();
    const repo = await db.data.repos.cardio();
    const [saved] = await repo.list();
    expect(saved).toMatchObject({ source: 'gps', durationSec: 60, distanceM: 222, hasTrack: true });
    expect(await repo.track(saved?.id ?? '')).toHaveLength(3);
    expect(localStorage.getItem(GPS_DRAFT_KEY)).toBeNull();
  });

  it('reporté mais pas encore enregistré : une nouvelle fermeture le garde encore', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Arrêter et reporter' }));
    await screen.findByText('Durée et distance reportées : vérifie le ressenti, puis enregistre.');
    cleanup();
    mount();
    const again = await region();
    expect(within(again).getByText('Suivi arrêté, pas encore enregistré : reporte-le dans le formulaire.')).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: 'Reprendre le suivi' })).toBeNull();
    fireEvent.click(within(again).getByRole('button', { name: 'Arrêter et reporter' }));
    expect(field('Distance (km, facultative)').value).toBe('0,222');
  });

  it('« Reprendre le suivi » : le tracé continue depuis les points gardés', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Reprendre le suivi' }));
    await vi.waitFor(() => expect(gps.calls.watching).toBe(2));
    gps.emit(fix(3));
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter et reporter' }));
    expect(await screen.findByText('Durée et distance reportées : vérifie le ressenti, puis enregistre.')).toBeInTheDocument();
    expect(field('Distance (km, facultative)').value).toBe('0,334');
    fireEvent.click(within(screen.getByRole('group', { name: 'Ressenti (1 à 10)' })).getByRole('button', { name: '6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Séance enregistrée.');
    const repo = await db.data.repos.cardio();
    const [saved] = await repo.list();
    expect(await repo.track(saved?.id ?? '')).toHaveLength(4);
  });

  it('« Abandonner le suivi » confirmé : le brouillon est effacé, un nouveau suivi peut démarrer', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    fireEvent.click(within(gpsRegion).getByRole('button', { name: 'Abandonner le suivi' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Abandonner' }));
    expect(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' })).toBeInTheDocument();
    expect(localStorage.getItem(GPS_DRAFT_KEY)).toBeNull();
  });

  it('stockage local indisponible : le suivi continue et l’écran dit qu’une fermeture le perdrait', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    expect(await screen.findByText('Suivi non gardé sur l’appareil : une fermeture de l’app le perdrait.')).toBeInTheDocument();
    gps.emit(fix(0));
    expect(screen.getByRole('button', { name: 'Arrêter et reporter' })).toBeInTheDocument();
  });

  it('effacement « Repartir de zéro » reçu de l’autre appareil après le début du suivi : brouillon effacé, rien n’est retrouvé', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    await trackThenRelaunch(gps);
    cleanup();
    expect(RESET_WIPED_AT_META).toBe(META.dataResetWipedAt);
    await db.data.repos.sync.setMeta(META.dataResetWipedAt, String(Date.parse(NOW) + 5 * 60_000));
    mount();
    expect(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reprendre le suivi' })).toBeNull();
    expect(localStorage.getItem(GPS_DRAFT_KEY)).toBeNull();
  });

  it('effacement plus ancien que le suivi : le suivi est retrouvé', async () => {
    await db.data.repos.sync.setMeta(META.dataResetWipedAt, String(Date.parse(NOW) - 60_000));
    const gps = fakeGps();
    setGeolocation(gps.geo);
    const gpsRegion = await trackThenRelaunch(gps);
    expect(within(gpsRegion).getByRole('button', { name: 'Reprendre le suivi' })).toBeInTheDocument();
  });

  it('signal perdu : le brouillon est réécrit au rythme du minuteur, la durée retrouvée reste juste', async () => {
    const gps = fakeGps();
    setGeolocation(gps.geo);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    gps.emit(fix(0));
    gps.emit({ kind: 'error', code: 'unavailable' });
    act(() => db.clock.advance(120_000));
    await vi.waitFor(() => expect((JSON.parse(localStorage.getItem(GPS_DRAFT_KEY) ?? '{}') as { savedMs?: number }).savedMs).toBe(Date.parse(NOW) + 120_000), { timeout: 3_000 });
    cleanup();
    db.clock.advance(10 * 60_000);
    mount();
    fireEvent.click(within(await region()).getByRole('button', { name: 'Arrêter et reporter' }));
    expect(field('Durée (min ou h:mm:ss)').value).toBe('2:00');
  });

  it('brouillon illisible : ignoré et effacé, le bloc revient à « Démarrer le suivi GPS »', async () => {
    localStorage.setItem(GPS_DRAFT_KEY, '{"v":9}');
    setGeolocation(fakeGps().geo);
    mount();
    expect(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' })).toBeInTheDocument();
    expect(localStorage.getItem(GPS_DRAFT_KEY)).toBeNull();
  });
});
