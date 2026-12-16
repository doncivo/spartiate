import type { BodyZone } from '../../domain/training/bodyMap';
import { tBodyMap } from '../../i18n/bodyMapText';
import './bodyMap.css';

/**
 * CARTE-0340 (D-1238) : silhouettes avant et arrière de la carte du corps, 11 zones (tracé de la body map de l'onboarding et de la
 * bibliothèque, copié ici pour ne charger ni leur catalogue de textes ni leur bloc). REFLET masqué aux technologies d'assistance : le sens de
 * chaque couleur est dit par la liste de texte que l'appelant place dessous (§ 18.6, jamais la couleur seule). `tier` : palier de la zone
 * (classe de couleur par tokens dans bodyMap.css), `none` sans donnée.
 */
interface Path {
  readonly zone: BodyZone;
  readonly d: string;
}

const FRONT: readonly Path[] = [
  { zone: 'chest', d: 'M31 36h18v14c-6 3-14 3-18-1zM51 36h18v13c-4 4-12 4-18 1z' },
  { zone: 'shoulders', d: 'M24 36c3-3 8-4 12-3l-2 12-10 1z' },
  { zone: 'shoulders', d: 'M76 36c-3-3-8-4-12-3l2 12 10 1z' },
  { zone: 'biceps', d: 'M22 50l9-1-2 22-8-1z' },
  { zone: 'biceps', d: 'M78 50l-9-1 2 22 8-1z' },
  { zone: 'forearms', d: 'M20 73l8 1-3 22-6-1z' },
  { zone: 'forearms', d: 'M80 73l-8 1 3 22 6-1z' },
  { zone: 'abs', d: 'M38 52h24v34c-5 3-19 3-24 0z' },
  { zone: 'quadriceps', d: 'M34 92l14 2v44l-10 6c-4-14-6-32-4-52z' },
  { zone: 'quadriceps', d: 'M66 92l-14 2v44l10 6c4-14 6-32 4-52z' },
  { zone: 'calves', d: 'M38 148l8-2 1 30-7 2z' },
  { zone: 'calves', d: 'M62 148l-8-2-1 30 7 2z' },
];

const BACK: readonly Path[] = [
  { zone: 'shoulders', d: 'M24 36c3-3 8-4 12-3l-2 12-10 1z' },
  { zone: 'shoulders', d: 'M76 36c-3-3-8-4-12-3l2 12 10 1z' },
  { zone: 'back', d: 'M32 46l18 4 18-4v34c-10 6-26 6-36 0z' },
  { zone: 'triceps', d: 'M22 50l9-1-2 22-8-1z' },
  { zone: 'triceps', d: 'M78 50l-9-1 2 22 8-1z' },
  { zone: 'glutes', d: 'M34 94h15v18c-6 2-12 1-16-3zM51 94h15l1 15c-4 4-10 5-16 3z' },
  { zone: 'hamstrings', d: 'M35 115l13-1v30l-9 2c-3-9-5-20-4-31z' },
  { zone: 'hamstrings', d: 'M65 115l-13-1v30l9 2c3-9 5-20 4-31z' },
  { zone: 'calves', d: 'M38 150l8-2 1 28-7 2z' },
  { zone: 'calves', d: 'M62 150l-8-2-1 28 7 2z' },
];

const OUTLINE =
  'M50 6c-6 0-10 5-10 11s4 11 10 11 10-5 10-11-4-11-10-11zM40 30c-6 2-14 6-16 12l-6 34 6 1 5-24-1 22-3 42 6 30 1 40 8 0 3-38 5-30h4l5 30 3 38 8 0 1-40 6-30-3-42-1-22 5 24 6-1-6-34c-2-6-10-10-16-12z';

function Silhouette({ paths, tiers, label }: { readonly paths: readonly Path[]; readonly tiers: Readonly<Partial<Record<BodyZone, string>>>; readonly label: string }) {
  return (
    <div className="ct-bodymap__silhouette">
      <svg viewBox="0 0 100 200" focusable="false">
        <path className="ct-bodymap__outline" d={OUTLINE} />
        {paths.map((p, i) => (
          <path key={`${p.zone}-${String(i)}`} className="ct-bodymap__zone" data-zone={p.zone} data-tier={tiers[p.zone] ?? 'none'} d={p.d} />
        ))}
      </svg>
      <span className="ct-bodymap__label">{label}</span>
    </div>
  );
}

export function BodyMapFigure({ tiers }: { readonly tiers: Readonly<Partial<Record<BodyZone, string>>> }) {
  return (
    <div className="ct-bodymap" aria-hidden="true">
      <Silhouette paths={FRONT} tiers={tiers} label={tBodyMap('front')} />
      <Silhouette paths={BACK} tiers={tiers} label={tBodyMap('back')} />
    </div>
  );
}
