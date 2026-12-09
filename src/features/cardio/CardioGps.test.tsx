import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { setGeolocation, type GeoEvent, type GeoPermission, type Geolocation } from '../../platform/geolocation';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { CardioGps } from './CardioGps';
import { CardioView } from './CardioView';
import { GPS_DRAFT_KEY } from './gpsDraft';

/**
 * I6-06 (D-222, H-35) : suivi GPS sur l'iPhone, premier plan seulement, par la façade (faux GPS injecté, positions SYNTHÉTIQUES le long d'un méridien
 * depuis 0° / 0°). Permission demandée au premier usage ; refus ou panne dits à l'écran, saisie manuelle intacte ; « Arrêter et reporter » remplit le
 * formulaire ; le tracé est gardé sur l'appareil ; aucune position dans la console.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000cc' as DeviceId;
const NOW = '2026-11-13T17:00:00.000Z';
let db: TestDb;

interface FakeGps {
  readonly geo: Geolocation;
  readonly calls: { requested: number; watching: number; stopped: number };
  emit(event: GeoEvent): void;
}
function fakeGps(permission: GeoPermission, onRequest: GeoPermission = 'granted'): FakeGps {
  let state = permission;
  let listener: ((e: GeoEvent) => void) | null = null;
  const calls = { requested: 0, watching: 0, stopped: 0 };
  return {
    calls,
    emit: (e) => act(() => listener?.(e)),
    geo: {
      available: true,
      permission: async () => state,
      request: async () => {
        calls.requested += 1;
        state = onRequest;
        return state;
      },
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

const mount = (os: 'ios' | 'other') =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os } })}>
      <CardioView timeZone="Europe/Paris" />
    </AppContainerProvider>,
  );
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
let spies: ReturnType<typeof vi.spyOn>[] = [];

beforeEach(async () => {
  db = await openBaseDb(DEVICE, NOW);
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('aucune requête réseau attendue'))));
  spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
});
afterEach(async () => {
  cleanup();
  // SEANCE-0307 (C-067) : un suivi laissé en cours garde un brouillon local ; chaque cas repart sans brouillon.
  localStorage.removeItem(GPS_DRAFT_KEY);
  setGeolocation(null);
  vi.unstubAllGlobals();
  for (const spy of spies) {
    // Aucune position (ni latitude ni longitude synthétiques) n'est jamais écrite dans la console.
    for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toMatch(/0\.00[12]|latitude|longitude/);
    spy.mockRestore();
  }
  await db.close();
});

describe('suivi GPS (iPhone, premier plan)', () => {
  it('permission demandée au premier usage ; durée et distance suivies ; reportées dans le formulaire ; enregistrée « GPS » avec le tracé local', async () => {
    const gps = fakeGps('prompt');
    setGeolocation(gps.geo);
    mount('ios');
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    expect(await screen.findByText('En attente du signal GPS…')).toBeInTheDocument();
    expect(gps.calls).toEqual({ requested: 1, watching: 1, stopped: 0 });
    gps.emit(fix(0));
    db.clock.advance(30_000);
    gps.emit(fix(1));
    db.clock.advance(30_000);
    gps.emit(fix(2));
    // SEANCE-0292 (C-083) : distance annoncée aux 100 m (attente changée : 0,22 → 0,2 km).
    expect(await screen.findByText('Suivi en cours : 1 min · 0,2 km')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter et reporter' }));
    expect(await screen.findByText('Durée et distance reportées : vérifie le ressenti, puis enregistre.')).toBeInTheDocument();
    expect(gps.calls.stopped).toBe(1);
    expect(field('Durée (min ou h:mm:ss)').value).toBe('1:00');
    expect(field('Distance (km, facultative)').value).toBe('0,222');
    expect(field('Heure de début').value).toBe('18:00');
    fireEvent.click(within(screen.getByRole('group', { name: 'Ressenti (1 à 10)' })).getByRole('button', { name: '6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Séance enregistrée.')).toBeInTheDocument();
    const repo = await db.data.repos.cardio();
    const [saved] = await repo.list();
    expect(saved).toMatchObject({ source: 'gps', durationSec: 60, distanceM: 222, startedAt: NOW, hasTrack: true });
    expect(await repo.track(saved?.id ?? '')).toHaveLength(3);
    expect(await screen.findByText('allure 4:30 /km · Suivi GPS · Tracé gardé sur cet appareil')).toBeInTheDocument();
  });

  it('région masquée (role status) : son texte ne change qu’à la minute, jamais à chaque seconde', async () => {
    const gps = fakeGps('granted');
    setGeolocation(gps.geo);
    mount('ios');
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    gps.emit(fix(0));
    const status = (): string => screen.getAllByRole('status').map((s) => s.textContent ?? '').find((t) => t.startsWith('Suivi en cours')) ?? '';
    const chrono = (): string => (document.querySelector('.ct-cardio__gps-stat-value')?.textContent ?? '');
    gps.emit({ kind: 'error', code: 'unavailable' });
    let last = status();
    const changes: string[] = [];
    for (let s = 1; s <= 130; s += 1) {
      db.clock.advance(1_000);
      gps.emit({ kind: 'error', code: 'unavailable' });
      const now = status();
      if (now !== last) changes.push(chrono());
      last = now;
    }
    // Le texte ne change qu’au passage d’une minute entière du chrono (m:00), jamais à mi-minute ni chaque seconde.
    expect(changes.length).toBeGreaterThan(0);
    for (const at of changes) expect(at).toMatch(/:00$/);
  });

  it('permission refusée : dit à l’écran, aucun suivi ; la saisie manuelle reste possible', async () => {
    const gps = fakeGps('denied');
    setGeolocation(gps.geo);
    mount('ios');
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Localisation refusée : saisis la séance à la main');
    expect(gps.calls.watching).toBe(0);
    expect(field('Durée (min ou h:mm:ss)')).toBeInTheDocument();
  });

  it('signal perdu : dit, le suivi continue ; permission retirée en cours : suivi arrêté, dit', async () => {
    const gps = fakeGps('granted');
    setGeolocation(gps.geo);
    mount('ios');
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    expect(gps.calls.requested).toBe(0);
    gps.emit(fix(0));
    gps.emit({ kind: 'error', code: 'unavailable' });
    expect(await screen.findByText('Signal GPS perdu : le suivi continue, la distance reprendra avec le signal.')).toBeInTheDocument();
    gps.emit({ kind: 'error', code: 'denied' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Localisation refusée');
    expect(gps.calls.stopped).toBe(1);
  });

  it('abandonner : suivi arrêté, formulaire intact', async () => {
    const gps = fakeGps('granted');
    setGeolocation(gps.geo);
    mount('ios');
    fireEvent.click(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner le suivi' }));
    // C-067 : confirmation ; « Continuer le suivi » ne coupe rien.
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Continuer le suivi' }));
    expect(gps.calls.stopped).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner le suivi' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Abandonner' }));
    expect(await screen.findByRole('button', { name: 'Démarrer le suivi GPS' })).toBeInTheDocument();
    expect(gps.calls.stopped).toBe(1);
    expect(field('Durée (min ou h:mm:ss)').value).toBe('');
  });

  it('PC : aucun bloc GPS (stub sans GPS), saisie manuelle seule', async () => {
    mount('other');
    expect(await screen.findByText('Aucune séance de cardio pour l’instant.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Démarrer le suivi GPS' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Suivi GPS' })).toBeNull();
  });
});

/** FIX-0242 : promesse résolue à la main (étapes asynchrones de `start()`). */
function deferred<T>(): { readonly promise: Promise<T>; resolve(value: T): void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

describe('FIX-0242 : démontage et double appui (aucun suivi orphelin)', () => {
  const clock = { nowMs: () => Date.parse(NOW) };

  it('démonté pendant la demande d’autorisation : `watch` jamais appelé', async () => {
    const asked = deferred<GeoPermission>();
    const calls = { requested: 0, watching: 0 };
    const geo: Geolocation = {
      available: true,
      permission: async () => 'prompt',
      request: () => {
        calls.requested += 1;
        return asked.promise;
      },
      watch: async () => {
        calls.watching += 1;
        return async () => undefined;
      },
    };
    const onReport = vi.fn();
    const view = render(<CardioGps load={async () => geo} clock={clock} onReport={onReport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await flush();
    expect(calls.requested).toBe(1);
    view.unmount();
    asked.resolve('granted');
    await flush();
    expect(calls.watching).toBe(0);
    expect(onReport).not.toHaveBeenCalled();
  });

  it('démonté pendant le chargement de la façade : rien n’est demandé ni suivi', async () => {
    const loaded = deferred<Geolocation>();
    const gps = fakeGps('prompt');
    const view = render(<CardioGps load={() => loaded.promise} clock={clock} onReport={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    view.unmount();
    loaded.resolve(gps.geo);
    await flush();
    expect(gps.calls).toEqual({ requested: 0, watching: 0, stopped: 0 });
  });

  it('démonté alors que `watch` est en attente : arrêté dès sa résolution, une fois', async () => {
    const watching = deferred<() => Promise<void>>();
    let stopped = 0;
    let listener: ((e: GeoEvent) => void) | null = null;
    const geo: Geolocation = {
      available: true,
      permission: async () => 'granted',
      request: async () => 'granted',
      watch: (cb) => {
        listener = cb;
        return watching.promise;
      },
    };
    const onReport = vi.fn();
    const view = render(<CardioGps load={async () => geo} clock={clock} onReport={onReport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await flush();
    expect(listener).not.toBeNull();
    view.unmount();
    watching.resolve(async () => {
      stopped += 1;
    });
    await flush();
    expect(stopped).toBe(1);
    // Une position reçue après le démontage n'a aucun effet (ni état ni report).
    const late = listener as ((e: GeoEvent) => void) | null;
    act(() => late?.(fix(0)));
    expect(onReport).not.toHaveBeenCalled();
  });

  it('démonté pendant le suivi : arrêté une fois, aucun report', async () => {
    const gps = fakeGps('granted');
    const onReport = vi.fn();
    const view = render(<CardioGps load={async () => gps.geo} clock={clock} onReport={onReport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    view.unmount();
    await flush();
    expect(gps.calls.stopped).toBe(1);
    gps.emit(fix(0));
    await flush();
    expect(gps.calls.stopped).toBe(1);
    expect(onReport).not.toHaveBeenCalled();
  });

  it('deux appuis rapides sur Démarrer : un seul suivi', async () => {
    const gps = fakeGps('granted');
    render(<CardioGps load={async () => gps.geo} clock={clock} onReport={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Démarrer le suivi GPS' });
    // Deux appuis dans le même tour (avant tout rendu) : le second ne doit rien lancer.
    act(() => {
      button.click();
      button.click();
    });
    await screen.findByText('En attente du signal GPS…');
    await flush();
    expect(gps.calls.watching).toBe(1);
  });

  it('revue : `denied` reçu pendant que `watch` est en attente → suivi arrêté dès sa résolution, une fois ; nouvel appui possible', async () => {
    const first = deferred<() => Promise<void>>();
    let stopped = 0;
    let watching = 0;
    let listener: ((e: GeoEvent) => void) | null = null;
    const stop = async (): Promise<void> => {
      stopped += 1;
    };
    const geo: Geolocation = {
      available: true,
      permission: async () => 'granted',
      request: async () => 'granted',
      watch: (cb) => {
        watching += 1;
        listener = cb;
        return watching === 1 ? first.promise : Promise.resolve(stop);
      },
    };
    render(<CardioGps load={async () => geo} clock={clock} onReport={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await flush();
    const early = listener as ((e: GeoEvent) => void) | null;
    act(() => early?.({ kind: 'error', code: 'denied' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Localisation refusée');
    first.resolve(stop);
    await flush();
    expect(stopped).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    expect(watching).toBe(2);
  });

  it('revue : arrêt en échec au démontage → aucun rejet non géré, rien dans la console ni le journal (D-222 : aucun journal depuis un module de position)', async () => {
    const geo: Geolocation = {
      available: true,
      permission: async () => 'granted',
      request: async () => 'granted',
      watch: async () => async () => {
        throw new Error('arret-injecte');
      },
    };
    const view = render(<CardioGps load={async () => geo} clock={clock} onReport={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer le suivi GPS' }));
    await screen.findByText('En attente du signal GPS…');
    view.unmount();
    await flush();
    const warned = spies.flatMap((spy) => spy.mock.calls).map((c) => String(c[0]));
    expect(warned.some((line) => line.includes('arret-injecte'))).toBe(false);
  });
});
