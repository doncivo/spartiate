// FIX-RECUP (lot 0.28.0) : constats C-049, C-050, C-052 de l'audit Claude 0.27.0 (preuve partie6-recuperation.test.ts), vecteurs recalculés à la main.
// Données synthétiques (D-38).
import { describe, expect, it } from 'vitest';
import { buildBaseline } from './baseline';
import { bedtimeProposal } from './bedtimeProposal';
import { recoveryScore } from './recoveryScore';
import { parseShortcutHrv, parseShortcutSteps } from './shortcutFiles';
import type { NightRecord } from './types';

const night = (day: string, hrvMs: number | null, restingHr: number | null = 60, asleepMinutes: number | null = 450, wakeMinutes: number | null = 420): NightRecord => ({
  day, hrvMs, restingHr, asleepMinutes, bedtimeMinutes: null, wakeMinutes,
});
const dd = (m: number, d: number): string => `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

describe('C-049 baseline : une aberrante est jugée contre la moyenne et le σ des autres valeurs', () => {
  const seven = [48, 50, 52, 50, 48, 52, 200];
  it('7 nuits HRV [48, 50, 52, 50, 48, 52, 200] : 200 exclu, moyenne 50, σ √(16/5)', () => {
    const b = buildBaseline(seven.map((v, i) => night(dd(3, i + 1), v)), '2026-03-10', 'hrvMs');
    expect([b.validNights, b.stats.excluded, b.stats.used, b.stats.mean]).toEqual([7, 1, 6, 50]);
    expect(b.stats.sd).toBeCloseTo(Math.sqrt(16 / 5), 6);
  });
  it('nuit suivante HRV 30, FC 60 : score calculé (7 nuits valides, 200 exclu de la baseline et de la moyenne sur 7 jours), z HRV de la nuit ≈ −11,18, score 0 (journée rouge)', () => {
    const nights = [...seven.map((v, i) => night(dd(3, i + 1), v, i % 2 ? 62 : 58)), night('2026-03-10', 30, 60)];
    const r = recoveryScore({ today: '2026-03-10', nights, sleepRatio: 1 });
    expect(r.reason).toBeNull();
    // D-1334 : le z de la nuit seule reste exposé (valeurs inhabituelles). Le score prend la moyenne sur 7 jours du logarithme (nuits du 4 au 10 :
    // 50, 48, 52, 30) ; D-1357 (Q-178 B) : 200, à plus de 2,5 σ au-dessus de la base, en est écarté ; brut borné à −2 (test réécrit).
    expect(r.zHrvNight as number).toBeCloseTo(-20 / Math.sqrt(16 / 5), 6);
    expect(r.zHrv as number).toBeLessThan(-2);
    expect([r.raw, r.score, r.excludedOutliers, r.baselineNights]).toEqual([-2, 0, 1, 7]);
  });
  // D-1334 : fenêtre 45, 55, 45, 55, 45, 55, 55 → moyenne des ln 3,92133 ; base ln des 8 nuits avant la fenêtre (D-1365) μ 3,90699, σ 0,10726 → z 0,134 ;
  // FC (60 − 58) / 2,0755 → z 0,964 ; raw 0,383 → 59,6 (recalculé à la main).
  it('vecteur : 14 nuits HRV 45 / 55, rien d’exclu, moyenne 50, σ √(350/13) ; Recovery 54 (ratio 0,9) et 60 (ratio 1)', () => {
    const base14 = Array.from({ length: 14 }, (_, i) => night(dd(3, i + 1), i % 2 ? 55 : 45, i % 2 ? 62 : 58));
    const b = buildBaseline(base14, '2026-03-15', 'hrvMs');
    expect([b.validNights, b.stats.mean, b.stats.excluded]).toEqual([14, 50, 0]);
    expect(b.stats.sd).toBeCloseTo(Math.sqrt(350 / 13), 6);
    const nights = [...base14, night('2026-03-15', 55, 58)];
    expect(recoveryScore({ today: '2026-03-15', nights, sleepRatio: 0.9 }).score).toBe(54);
    expect(recoveryScore({ today: '2026-03-15', nights, sleepRatio: 1 }).score).toBe(60);
  });
  it('σ des autres valeurs nul (6 × 52 et un 53) : rien n’est exclu, jamais une baseline à σ = 0 fabriquée par l’exclusion', () => {
    const b = buildBaseline([52, 52, 52, 52, 52, 52, 53].map((v, i) => night(dd(3, i + 1), 50, v)), '2026-03-10', 'restingHr');
    expect([b.stats.excluded, b.stats.used]).toEqual([0, 7]);
    expect(b.stats.sd as number).toBeGreaterThan(0);
  });
  it('une aberrante haute et une basse : seule celle qui s’écarte des 6 autres est exclue ; deux aberrantes proches se masquent (limite connue)', () => {
    // 30 et 200, chacune jugée contre les 6 autres (vérifié à la main : 200 contre [30, 48, 50, 52, 50, 48] : σ ≈ 8,14, z ≈ 18,9 ; 30 contre [48, 50, 52, 50, 48, 200] : σ ≈ 61,4, z ≈ −0,73).
    const values = [48, 50, 52, 50, 48, 200, 30];
    const b = buildBaseline(values.map((v, i) => night(dd(3, i + 1), v)), '2026-03-10', 'hrvMs');
    expect(b.stats.excluded).toBe(1);
    const many = [48, 50, 52, 50, 48, 200, 210].map((v, i) => night(dd(3, i + 1), v, i % 2 ? 62 : 58));
    // 200 et 210 se masquent l'une l'autre (210 contre [48, 50, 52, 50, 48, 200] : moyenne 74,67, σ ≈ 61,4, z ≈ 2,21 ; 200 contre [48, 50, 52, 50, 48, 210] : σ ≈ 65,5, z ≈ 1,89) : limite connue, rien n'est exclu.
    expect(buildBaseline(many, '2026-03-10', 'hrvMs').stats.excluded).toBe(0);
  });
});

describe('C-050 proposition d’heure de coucher : seules les nuits valides (≥ 180 min) font la dette', () => {
  it('13 nuits de 450 min, nuit du jour de 120 min sans lever : besoin 450, coucher 23:30', () => {
    const nights = Array.from({ length: 14 }, (_, i) => (i === 13 ? night(dd(3, 20), null, null, 120, null) : night(dd(3, 7 + i), 50)));
    const p = bedtimeProposal({ nights, today: '2026-03-20', exertionToday: 0 });
    expect([p.needMinutes, p.time]).toEqual([450, '23:30']);
  });
  it('nuit du jour VALIDE de 400 min : comptée dans la dette de la nuit à venir (+50) → besoin 500, coucher 22:40', () => {
    const nights = Array.from({ length: 14 }, (_, i) => night(dd(3, 7 + i), 50, 60, i === 13 ? 400 : 450));
    const p = bedtimeProposal({ nights, today: '2026-03-20', exertionToday: 0 });
    expect([p.needMinutes, p.time]).toEqual([500, '22:40']);
  });
  it('nuit de 179 min dans la fenêtre : jamais une dette ; nuit de 180 min : comptée (+270, dette bornée à 180)', () => {
    const at = (m: number) => Array.from({ length: 14 }, (_, i) => night(dd(3, 7 + i), 50, 60, i === 10 ? m : 450));
    expect(bedtimeProposal({ nights: at(179), today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(450);
    expect(bedtimeProposal({ nights: at(180), today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(630);
  });
});

describe('C-052 pas.csv : les jours récents sont gardés, le jour le plus ancien est signalé partiel', () => {
  const minuteLines = (day: string, count: number): string[] =>
    Array.from({ length: count }, (_, i) => {
      const s = i % 60;
      const m = Math.floor(i / 60) % 60;
      const h = Math.floor(i / 3600);
      return `${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}+01:00;1;count`;
    });
  it('10 000 lignes du 01/11 puis une du 02/11 : le 02/11 est présent, le fichier est dit tronqué, le 01/11 est partiel', () => {
    const text = [...minuteLines('2026-11-01', 10_000), '2026-11-02T08:00:00+01:00;500;count'].join('\n');
    const r = parseShortcutSteps(text, '2026-11-02', 'Europe/Paris');
    expect(r.truncated).toBe(true);
    expect(r.days).toEqual([{ day: '2026-11-01', steps: 9_999 }, { day: '2026-11-02', steps: 500 }]);
    expect(r.partialDay).toBe('2026-11-01');
  });
  it('fenêtre de plusieurs jours : le jour le plus ancien est partiel ; un fichier d’un seul jour, non tronqué, n’a pas de jour partiel', () => {
    const multi = parseShortcutSteps('2026-11-06T18:00:00+01:00;1200\n2026-11-07T12:00:00+01:00;8000\n2026-11-08T09:00:00+01:00;900', '2026-11-08', 'Europe/Paris');
    expect(multi.partialDay).toBe('2026-11-06');
    expect(parseShortcutSteps('2026-11-08T09:00:00+01:00;900', '2026-11-08', 'Europe/Paris').partialDay).toBeNull();
    expect(parseShortcutSteps('', '2026-11-08', 'Europe/Paris').partialDay).toBeNull();
  });
  it('en-tête en première ligne d’un fichier tronqué : jamais lu comme une donnée', () => {
    const text = ['date;valeur;unité', ...minuteLines('2026-11-01', 10_000), '2026-11-02T08:00:00+01:00;500;count'].join('\n');
    const r = parseShortcutSteps(text, '2026-11-02', 'Europe/Paris');
    expect(r.rejectedTotal).toBe(0);
    expect(r.days.at(-1)).toEqual({ day: '2026-11-02', steps: 500 });
  });
});

describe('FIX-RECUP passe qa-test : cas limites', () => {
  it('baseline de 1, 2 et 3 valeurs : moins de 2 autres valeurs, rien n’est exclu ; σ indéfini sous 2 valeurs', () => {
    expect(buildBaseline([night(dd(3, 1), 50)], '2026-03-10', 'hrvMs').stats).toEqual({ mean: 50, sd: null, used: 1, excluded: 0 });
    expect(buildBaseline([night(dd(3, 1), 50), night(dd(3, 2), 200)], '2026-03-10', 'hrvMs').stats.excluded).toBe(0);
    // 3 valeurs [50, 50, 200] : 200 contre [50, 50] (σ = 0) gardé ; 50 contre [50, 200] (σ ≈ 106) gardé.
    expect(buildBaseline([50, 50, 200].map((v, i) => night(dd(3, i + 1), v)), '2026-03-10', 'hrvMs').stats.excluded).toBe(0);
  });
  it('6 nuits valides et une aberrante de moins : toujours « baseline_incomplete » (le minimum porte sur les nuits valides)', () => {
    const nights = [...[48, 50, 52, 50, 48, 52].map((v, i) => night(dd(3, i + 1), v)), night('2026-03-10', 30, 60)];
    expect(recoveryScore({ today: '2026-03-10', nights, sleepRatio: 1 }).reason).toBe('baseline_incomplete');
  });
  it('une nuit courte (< 180 min) n’entre pas dans la baseline, même aberrante', () => {
    const nights = [...[48, 50, 52, 50, 48, 52, 50].map((v, i) => night(dd(3, i + 1), v)), night(dd(3, 8), 200, 60, 120)];
    expect(buildBaseline(nights, '2026-03-10', 'hrvMs')).toMatchObject({ validNights: 7, stats: { excluded: 0 } });
  });
  it('proposition de coucher : nuit du jour sans durée (null) ou nuit future : jamais une dette', () => {
    const base = Array.from({ length: 13 }, (_, i) => night(dd(3, 7 + i), 50));
    expect(bedtimeProposal({ nights: [...base, night(dd(3, 20), null, null, null)], today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(450);
    expect(bedtimeProposal({ nights: [...base, night(dd(3, 21), 50, 60, 200)], today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(450);
  });
  it('proposition de coucher : une nuit valide de 8 jours avant n’entre plus dans la dette (fenêtre de 7 jours, aujourd’hui compris)', () => {
    const nights = Array.from({ length: 14 }, (_, i) => night(dd(3, 7 + i), 50, 60, i === 6 ? 300 : 450));
    expect(bedtimeProposal({ nights, today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(450);
    const inWindow = Array.from({ length: 14 }, (_, i) => night(dd(3, 7 + i), 50, 60, i === 7 ? 300 : 450));
    expect(bedtimeProposal({ nights: inWindow, today: '2026-03-20', exertionToday: 0 }).needMinutes).toBe(600);
  });
  it('pas.csv d’un seul jour tronqué : ce jour est partiel ; HRV tronqué : les dernières lignes sont gardées', () => {
    const lines = Array.from({ length: 10_001 }, (_, i) => `2026-11-02T${String(Math.floor(i / 3600)).padStart(2, '0')}:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}+01:00;1`);
    const r = parseShortcutSteps(lines.join('\n'), '2026-11-02', 'Europe/Paris');
    expect([r.truncated, r.partialDay, r.days]).toEqual([true, '2026-11-02', [{ day: '2026-11-02', steps: 10_000 }]]);
  });
});

describe('FIX-RECUP passe qa-test : troncature des autres fichiers Raccourcis', () => {
  it('hrv.csv de 10 001 lignes, plus ancien en premier : la première ligne est écartée, la dernière gardée', () => {
    const lines = Array.from({ length: 10_001 }, (_, i) => `${new Date(Date.UTC(2026, 9, 1) + i * 60_000).toISOString()};${i === 0 ? 77 : 40}`);
    const r = parseShortcutHrv(lines.join('\n'), '2026-11-02', 'Europe/Paris');
    expect([r.truncated, r.samples.length, r.samples.some((s) => s.value === 77), r.samples.at(-1)?.measuredAt]).toEqual([true, 10_000, false, lines.at(-1)?.split(';')[0]]);
  });
});
