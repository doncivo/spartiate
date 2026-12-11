import { useEffect, useState } from 'react';
import { summarizeBackups } from '../../domain/backupSchedule';
import { t } from '../../i18n';
import { tBody } from '../../i18n/bodyText';
import { formatBackupSummary } from '../../i18n/formatBackup';
import { tPlus } from '../../i18n/plusText';
import { SEP, upperFirst } from '../../i18n/units';
import { tPlusHome } from '../../i18n/plusHomeText';
import { useLayout } from '../../ui';
import { useAppContainer, useFeatureStore } from '../app/AppContainerContext';
import { SigningAboutRow } from '../signing/SigningAbout';
import { useSyncAvailable } from '../sync/SyncSettingsSection';
import { formatAppearanceParts } from './AppearanceScreen';
import { backupStore } from './backupStore';
import { LinkRow } from './LinkRow';
import { PlusAdvanced } from './PlusAdvanced';
import { type PlusScreenId, usePlusOpen } from './PlusNav';
import { useProfileSummary } from './ProfileCard';
import { settingsStore } from './settingsStore';
import { useSyncValue } from './useSyncValue';

interface Line {
  readonly id: PlusScreenId;
  readonly label: string;
  readonly value: string;
}

/** Nom du profil de matériel actif de cet appareil (résumé de la ligne Matériel), `null` tant que la lecture n'a pas abouti ou qu'aucun n'est actif. */
function useActiveEquipmentName(): string | null {
  const container = useAppContainer();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void container.data.repos
      .equipmentProfiles()
      .then((repo) => repo.getActive())
      .then((active) => {
        if (live) setName(active?.name ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [container]);
  return name;
}

/**
 * PLUS-0324 (lot 0.32, LOT 6) : accueil de Plus, identique sur iPhone et PC. Titre, erreur de lecture, carte « État de l'app » (synchro,
 * signature SideStore sur iPhone, dernière sauvegarde, version : chaque ligne ouvre l'écran concerné), six lignes avec leur résumé à droite,
 * puis la zone « Avancé ». Aucune consigne de l'autre plateforme : tout dépend de `container.platform.os` et des services du conteneur.
 * `selected` : ligne active (PC, panneau de droite).
 */
export function PlusHome({ selected }: { readonly selected?: PlusScreenId | null }) {
  const container = useAppContainer();
  const open = usePlusOpen();
  const load = useFeatureStore(settingsStore, (s) => s.load);
  const errorKey = useFeatureStore(settingsStore, (s) => s.errorKey);
  const theme = useFeatureStore(settingsStore, (s) => s.theme);
  const firstWeekday = useFeatureStore(settingsStore, (s) => s.firstWeekday);
  const timeFormat = useFeatureStore(settingsStore, (s) => s.timeFormat);
  const versions = useFeatureStore(backupStore, (s) => s.versions);
  const backupFailed = useFeatureStore(backupStore, (s) => s.failed);
  const loadBackups = useFeatureStore(backupStore, (s) => s.load);
  const syncAvailable = useSyncAvailable();
  const syncValue = useSyncValue();
  const layout = useLayout();
  const profileParts = useProfileSummary();
  const equipmentName = useActiveEquipmentName();
  const backupsAvailable = container.backups.available();
  const version = container.appVersion.version;

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (backupsAvailable) void loadBackups();
  }, [backupsAvailable, loadBackups]);

  const [themeText = '', weekdayText = '', formatText = ''] = formatAppearanceParts(theme, firstWeekday, timeFormat);
  const lines: readonly Line[] = [
    { id: 'profile', label: tBody('row'), value: profileParts.length > 0 ? profileParts.join(tPlus('profileSummarySeparator')) : tPlus(layout === 'pc' ? 'valueMissing' : 'profileSummaryEmpty') },
    { id: 'equipment', label: tPlusHome('rowEquipment'), value: equipmentName ?? tPlusHome('equipmentSummaryNone') },
    { id: 'sources', label: tPlusHome('rowSources'), value: syncAvailable ? (syncValue ?? '') : '' },
    { id: 'settings', label: tPlusHome('rowSettings'), value: [themeText, upperFirst(weekdayText), formatText].filter((x) => x !== '').join(SEP) },
    { id: 'data', label: tPlusHome('rowData'), value: '' },
    { id: 'about', label: tPlusHome('rowAbout'), value: version ?? t('app.versionUnknown') },
  ];

  return (
    <div className="ct-plus-home">
      <h1 className="ct-settings__title">{t('settings.title')}</h1>
      {/* PC : l'écran Réglages ouvert à droite dit déjà cette erreur. */}
      {errorKey && selected !== 'settings' && (
        <p className="ct-settings__error" role="alert">
          {t(errorKey)}
        </p>
      )}
      <section className="ct-settings__card ct-flat" role="region" aria-label={tPlusHome('stateTitle')}>
        <h2 className="ct-settings__section ct-section-title">{tPlusHome('stateTitle')}</h2>
        {syncValue !== null && <LinkRow label={tPlusHome('stateSync')} value={syncValue} onClick={() => open('sync')} />}
        {/* Iphone seulement : la ligne n'existe que sur une installation signée par SideStore. */}
        <SigningAboutRow />
        {backupsAvailable && <LinkRow label={tPlusHome('stateBackup')} value={formatBackupSummary(summarizeBackups(versions, container.clock), backupFailed)} onClick={() => open('data')} />}
        <LinkRow label={tPlusHome('stateVersion')} value={version ?? t('app.versionUnknown')} onClick={() => open('about')} />
      </section>
      <div className="ct-settings__card ct-flat" role="group" aria-label={tPlus('listLabel')}>
        {lines.map((line) => (
          <LinkRow key={line.id} label={line.label} value={line.value} current={selected === line.id} onClick={() => open(line.id)} />
        ))}
      </div>
      <PlusAdvanced />
    </div>
  );
}
