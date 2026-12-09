import { useLayout } from '../../ui';
import { useNavigationStore } from '../app/navigation';
import { PlusHome } from './PlusHome';
import { plusScreenOfRoute } from './PlusNav';
import { PlusScreenContent } from './PlusSections';
import { SettingsScreenPc } from './SettingsScreenPc';
import './SettingsScreen.css';

/**
 * Onglet « Plus » refondu (PLUS-0324, lot 0.32 LOT 6) : accueil identique sur iPhone et PC (`PlusHome` : carte « État de l'app », six lignes,
 * zone « Avancé »). iPhone : chaque ligne ouvre son écran par une route `more` ; PC : liste à gauche et écran ouvert à droite
 * (`SettingsScreenPc`). Les écrans sont chargés à la demande avec leurs textes.
 */
export function SettingsScreen() {
  const layout = useLayout();
  const screen = useNavigationStore((s) => (s.route.tab === 'more' ? s.route.screen : 'home'));
  const id = plusScreenOfRoute(screen);
  if (layout === 'pc') return <SettingsScreenPc />;
  if (id !== null) return <PlusScreenContent id={id} />;
  return <SettingsScreenMobile />;
}

function SettingsScreenMobile() {
  return (
    <div className="ct-settings ct-settings--phone">
      <PlusHome />
    </div>
  );
}
