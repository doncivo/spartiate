import { useState } from 'react';
import { confirmLeave } from '../app/navigation';
import { PlusHome } from './PlusHome';
import { PlusNavContext, type PlusScreenId } from './PlusNav';
import { PlusScreenContent } from './PlusSections';
import { tBody } from '../../i18n/bodyText';
import { tExportImport } from '../../i18n/exportImportText';
import { healthFr } from '../../i18n/fr.health';
import { tPlus } from '../../i18n/plusText';
import { tPlusHome } from '../../i18n/plusHomeText';

const LABEL: Readonly<Record<PlusScreenId, () => string>> = {
  profile: () => tBody('row'),
  equipment: () => tPlusHome('rowEquipment'),
  sources: () => tPlusHome('rowSources'),
  settings: () => tPlusHome('rowSettings'),
  data: () => tPlusHome('rowData'),
  about: () => tPlusHome('rowAbout'),
  health: () => healthFr.row,
  sync: () => tPlus('navSync'),
  exportimport: () => tExportImport('row'),
  logs: () => tPlus('navLogs'),
  licenses: () => tPlus('navLicenses'),
  sidestore: () => tPlus('navLicenses'),
  reset: () => tPlus('resetRow'),
};
const ROOT: Readonly<Partial<Record<PlusScreenId, PlusScreenId>>> = { health: 'sources', sync: 'sources', exportimport: 'data', logs: 'about', licenses: 'about', sidestore: 'about' };

/**
 * Plus sur PC (PLUS-0324) : à gauche l'accueil (carte « État de l'app », six lignes, « Avancé »), à droite l'écran ouvert (même contenu que
 * sur iPhone). Aucune navigation : le choix est local. Clavier : flèches haut et bas déplacent le focus dans la liste.
 */
export function SettingsScreenPc() {
  const [selected, setSelected] = useState<PlusScreenId>('profile');
  // Q-205 B : changer de panneau démonte l'écran ouvert ; un travail en cours est demandé d'abord, comme pour une route.
  const open = (id: PlusScreenId): void => {
    if (id !== selected) confirmLeave(() => setSelected(id));
  };
  const active = ROOT[selected] ?? selected;
  return (
    <PlusNavContext.Provider value={open}>
      <div className="ct-settings ct-settings--pc">
        <aside
          className="ct-settings__list"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
            const at = buttons.findIndex((button) => button === document.activeElement);
            const next = buttons[at + (event.key === 'ArrowDown' ? 1 : -1)];
            if (!next) return;
            event.preventDefault();
            next.focus();
          }}
        >
          <PlusHome selected={active} />
        </aside>
        <section className="ct-settings__panel" role="region" aria-label={LABEL[selected]()} data-panel={selected}>
          <PlusScreenContent key={selected} id={selected} />
        </section>
      </div>
    </PlusNavContext.Provider>
  );
}
