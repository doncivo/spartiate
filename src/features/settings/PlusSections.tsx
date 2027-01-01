import { ArrowLeft } from 'lucide-react';
import { lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react';
import { onLocalImport } from '../../db/localWrite';
import { utcToLocal } from '../../domain/timeZone';
import { t } from '../../i18n';
import { formatDayLabel } from '../../i18n/format';
import { healthFr } from '../../i18n/fr.health';
import { tExportImport } from '../../i18n/exportImportText';
import { tPlus } from '../../i18n/plusText';
import { tPlusHome } from '../../i18n/plusHomeText';
import { tSettingsRefonte } from '../../i18n/settingsRefonteText';
import { Icon, Switch, useLayout } from '../../ui';
import { InfoTip } from '../../ui/InfoTip';
import { useAppContainer, useFeatureStore } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { useNavigationStore } from '../app/navigation';
import { ShortcutsSettingsSection } from '../shortcuts';
import { SyncSettingsSection } from '../sync/SyncSettingsSection';
import { AboutSection } from './AboutSection';
import { BackupRow } from './BackupRow';
import { LinkRow } from './LinkRow';
import { PLUS_PARENT, PlusNavContext, type PlusScreenId, usePlusOpen } from './PlusNav';
import { SecuritySection } from './SecuritySection';
import { settingsStore } from './settingsStore';
import { useSyncValue } from './useSyncValue';

// Sous-écrans chargés à la demande avec leurs textes (aucun module ajouté au départ).
const BodyScreen = lazy(() => import('./BodyScreen').then((m) => ({ default: m.BodyScreen })));
const AppearanceScreen = lazy(() => import('./AppearanceScreen').then((m) => ({ default: m.AppearanceScreen })));
const AppleHealthScreen = lazy(() => import('./AppleHealthScreen').then((m) => ({ default: m.AppleHealthScreen })));
const ExportImportScreen = lazy(() => import('./ExportImportScreen').then((m) => ({ default: m.ExportImportScreen })));
const LogsScreen = lazy(() => import('./logs/LogsScreen').then((m) => ({ default: m.LogsScreen })));
const LicensesScreen = lazy(() => import('./LicensesScreen').then((m) => ({ default: m.LicensesScreen })));
const ResetDataScreen = lazy(() => import('./ResetDataScreen').then((m) => ({ default: m.ResetDataScreen })));
const SyncDetailsScreen = lazy(() => import('../sync/SyncDetailsScreen').then((m) => ({ default: m.SyncDetailsScreen })));
const PlusEquipment = lazy(() => import('./PlusEquipment').then((m) => ({ default: m.PlusEquipment })));

/** Fuseau horaire (ⓘ sur PC) et démarrage avec Windows (PC) : réglages sans écran à eux. */
function GeneralRows() {
  const container = useAppContainer();
  const timeZone = useAppStore((s) => s.timeZone);
  const launchAtStartup = useFeatureStore(settingsStore, (s) => s.launchAtStartup);
  const setLaunchAtStartup = useFeatureStore(settingsStore, (s) => s.setLaunchAtStartup);
  const pc = container.platform.os !== 'ios';
  return (
    <div className="ct-settings__card ct-flat">
      <div className="ct-settings__row">
        <span>{t('settings.timeZone')}</span>
        {pc && <InfoTip subject={t('settings.timeZone')} text={tSettingsRefonte('timeZoneHint')} />}
        <span className="ct-settings__value">{timeZone ? (pc ? timeZone : t('settings.timeZoneAuto', { zone: timeZone })) : t('settings.timeZoneUnknown')}</span>
      </div>
      {launchAtStartup !== null && (
        <div className="ct-settings__row">
          <span>{t('settings.launchAtStartup')}</span>
          <InfoTip subject={t('settings.launchAtStartup')} text={tSettingsRefonte('launchHint')} />
          <Switch checked={launchAtStartup} onChange={(value) => void setLaunchAtStartup(value)} label={t('settings.launchAtStartup')} />
        </div>
      )}
    </div>
  );
}

function SettingsSection() {
  const container = useAppContainer();
  return (
    <>
      <AppearanceScreen embedded />
      <GeneralRows />
      {container.desktop === null && container.authenticator.supported && (
        <div className="ct-settings__card ct-flat">
          <SecuritySection />
        </div>
      )}
      {container.platform.os !== 'ios' && (
        <div className="ct-settings__card ct-flat">
          <h2 className="ct-settings__section ct-section-title">{tPlus('navKeyboard')}</h2>
          <ShortcutsSettingsSection heading={false} />
        </div>
      )}
    </>
  );
}

/** « via Raccourcis · dernier import 08:15 », 24 h, fuseau de l'app (celui de l'appareil tant qu'il n'est pas connu) ; un autre jour qu'aujourd'hui est dit (SF-5). */
function lastImportValue(isoUtc: string, nowMs: number, timeZone: string | null): string {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { date, time } = utcToLocal(isoUtc, zone);
  const today = utcToLocal(new Date(nowMs).toISOString(), zone).date;
  return (date === today ? healthFr.rowValueViaShortcutsAt : healthFr.rowValueViaShortcutsOn.replace('{day}', formatDayLabel(date))).replace('{time}', time.slice(0, 5));
}

/** Valeur de la ligne Apple Santé : dernier import Raccourcis s'il y en a un, accès bloqué ou non (D-1437) ; sinon « via Raccourcis » (bloqué) ou la valeur d'accès. */
function useHealthValue(enabled: boolean): string {
  const container = useAppContainer();
  const timeZone = useAppStore((s) => s.timeZone);
  const [blocked, setBlocked] = useState(false);
  const [lastImport, setLastImport] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    void container.data.repos.settings.get('healthkit.entitlementMissing').then(
      (value) => {
        if (live) setBlocked(value === true);
      },
      () => undefined,
    );
    const readLastImport = (): void =>
      void container.data.repos
        .recoverySamples()
        .then((samples) => samples.listImportStates())
        .then(
          (states) => {
            const latest = states.reduce<string | null>((max, state) => (max === null || state.importedAt > max ? state.importedAt : max), null);
            if (live) setLastImport(latest);
          },
          () => undefined,
        );
    readLastImport();
    // FIX-0173 : un import consigné pendant que Plus est affiché rafraîchit la ligne.
    const stop = onLocalImport(readLastImport);
    return () => {
      live = false;
      stop();
    };
  }, [container, enabled]);
  if (lastImport !== null) return lastImportValue(lastImport, container.clock.nowMs(), timeZone);
  return blocked ? healthFr.rowValueViaShortcuts : healthFr.rowValue;
}

function SourcesSection() {
  const container = useAppContainer();
  const open = usePlusOpen();
  const syncValue = useSyncValue();
  const health = container.platform.runtime === 'tauri' && container.platform.os === 'ios';
  const healthValue = useHealthValue(health);
  return (
    <div className="ct-settings__card ct-flat">
      {health && <LinkRow label={healthFr.row} value={healthValue} onClick={() => open('health')} />}
      {syncValue !== null && <LinkRow label={tPlus('navSync')} value={syncValue} onClick={() => open('sync')} />}
      <SyncSettingsSection heading={false} showStatus={false} showPairing={false} forget="hidden" />
    </div>
  );
}

function DataSection() {
  const open = usePlusOpen();
  return (
    <div className="ct-settings__card ct-flat">
      <LinkRow label={tExportImport('row')} onClick={() => open('exportimport')} />
      <BackupRow />
    </div>
  );
}

function AboutSectionScreen() {
  const open = usePlusOpen();
  return (
    <div className="ct-settings__card ct-flat">
      <AboutSection heading={false} />
      <LinkRow label={tPlus('navLicenses')} onClick={() => open('licenses')} />
    </div>
  );
}

const TITLE: Readonly<Partial<Record<PlusScreenId, () => string>>> = {
  equipment: () => tPlusHome('rowEquipment'),
  sources: () => tPlusHome('rowSources'),
  settings: () => tPlusHome('rowSettings'),
  data: () => tPlusHome('rowData'),
  about: () => tPlusHome('rowAbout'),
};
/** Écrans qui portent leur propre en-tête et leur retour (les autres reçoivent celui de `Frame`). */
const OWN_HEADER = new Set<PlusScreenId>(['profile', 'health', 'sync', 'exportimport', 'logs', 'licenses', 'sidestore', 'reset']);

function content(id: PlusScreenId): ReactNode {
  switch (id) {
    case 'profile':
      return <BodyScreen />;
    case 'equipment':
      return <PlusEquipment />;
    case 'sources':
      return <SourcesSection />;
    case 'settings':
      return <SettingsSection />;
    case 'data':
      return <DataSection />;
    case 'about':
      return <AboutSectionScreen />;
    case 'health':
      return <AppleHealthScreen />;
    case 'sync':
      return <SyncDetailsScreen />;
    case 'exportimport':
      return <ExportImportScreen />;
    case 'logs':
      return <LogsScreen />;
    case 'licenses':
    case 'sidestore':
      return <LicensesScreen />;
    case 'reset':
      return <ResetDataScreen />;
  }
}

/** En-tête commun des écrans sans en-tête propre : retour (accueil de Plus, ou écran parent sur PC) et titre. */
function Frame({ id, children }: { readonly id: PlusScreenId; readonly children: ReactNode }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const local = useContext(PlusNavContext);
  const layout = useLayout();
  const title = TITLE[id]?.() ?? '';
  const parent = PLUS_PARENT[id];
  // Sur PC la liste reste affichée : seul un écran enfant a un retour ; sur iPhone, le retour ramène à l'accueil de Plus.
  const back = local ? (parent ? () => local(parent) : null) : () => navigate({ tab: 'more', screen: 'home' });
  return (
    <div className="ct-plus-frame" data-layout={layout}>
      {back && (
        <button type="button" className="ct-body__back" aria-label={tPlusHome('backHome')} onClick={back}>
          <Icon icon={ArrowLeft} size="lg" />
        </button>
      )}
      {title !== '' && <h1 className="ct-settings__title">{title}</h1>}
      {children}
    </div>
  );
}

/** Contenu d'un écran de Plus (route sur iPhone, panneau sur PC), chargé à la demande. */
export function PlusScreenContent({ id }: { readonly id: PlusScreenId }) {
  const local = useContext(PlusNavContext);
  const parent = PLUS_PARENT[id];
  const body = <Suspense fallback={null}>{content(id)}</Suspense>;
  if (OWN_HEADER.has(id)) {
    // PC : un écran enfant d'une ligne (Appareils et synchro, Export et import…) garde un retour vers son parent.
    return local && parent ? (
      <>
        <button type="button" className="ct-settings__rowButton ct-plus-frame__parent" onClick={() => local(parent)}>
          {tPlusHome('back', { parent: TITLE[parent]?.() ?? '' })}
        </button>
        {body}
      </>
    ) : (
      body
    );
  }
  return <Frame id={id}>{body}</Frame>;
}
