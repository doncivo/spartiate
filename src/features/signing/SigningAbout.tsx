import { useEffect, useState } from 'react';
import { signingNotice } from '../../domain/signingNotice';
import { isValidTimeZone } from '../../domain/timeZone';
import { t } from '../../i18n';
import { formatTime } from '../../i18n/format';
import { localDateTimeAt } from '../../domain/notificationInstant';
import type { SigningStatusV1 } from '../../domain/signingNotice';
import { sideStoreFr } from '../../i18n/fr.sidestore';
import { Button } from '../../ui';
import { useAppContainer, useFeatureStore } from '../app/AppContainerContext';
import { useNavigationStore } from '../app/navigation';
import { signingPermissionStore } from './signingRun';
import { requestPermissionOnGesture } from './requestPermission';
import { signingAlertFailure } from './signingNotice';
import { signingStatusController, signingStatusStore } from './signingStatus';
import { aboutRemaining, wallText } from './signingText';

/**
 * Expiration de la signature SideStore dans « À propos » et dans Réglages > Rappels (I-02, ADR 0013 §3.3, fiche I-02 critères 7 et 8).
 * iPhone installé seulement : la source n'est pas prise en charge sur le PC et dans le navigateur, la ligne est alors absente. Aucun
 * échec silencieux : date illisible ou absente, autorisation refusée et alerte non planifiée sont dits en toutes lettres.
 */

/** La ligne « À propos » se recalcule chaque minute tant qu'elle est affichée. */
export const SIGNING_ABOUT_TICK_MS = 60_000;

const failureCodeText = (code: 'profile-missing' | 'profile-unreadable'): string => t(code === 'profile-missing' ? 'signing.about.codeMissing' : 'signing.about.codeUnreadable');

function useSigningState() {
  const container = useAppContainer();
  const state = useFeatureStore(signingStatusStore, (s) => s);
  useEffect(() => {
    if (container.signing.source.supported) void signingStatusController(container).load();
  }, [container]);
  // Rafraîchi tant que la ligne est affichée : « dans 6 jours » devient « dans 30 h » puis « dans 40 min » sans rouvrir l'écran.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!container.signing.source.supported) return undefined;
    const timer = setInterval(() => setTick((n) => n + 1), SIGNING_ABOUT_TICK_MS);
    return () => clearInterval(timer);
  }, [container]);
  const rawZone = container.notificationClock.zone();
  const zone = rawZone !== null && isValidTimeZone(rawZone) ? rawZone : null;
  return { container, status: state.status, loaded: state.loaded, zone, nowMs: container.notificationClock.nowMs() };
}

/** Ligne « Date d'expiration inconnue » : lecture en échec, avec l'heure et le code (Réglages > Rappels et À propos). */
export function SigningFailureLine({ status, zone }: { readonly status: SigningStatusV1; readonly zone: string | null }) {
  if (status.failure === null) return null;
  return (
    <>
      <span className="ct-settings__hint ct-settings__hint--warning" role="status" data-kind="signing-unknown">
        {t('signing.about.unknown')}
      </span>
      <span className="ct-settings__hint">
        {t('signing.about.unknownAt', { time: formatTime(localDateTimeAt(Date.parse(status.failure.at), zone).slice(11, 16)), code: failureCodeText(status.failure.code) })}
      </span>
    </>
  );
}

/** Ligne de Réglages > Rappels : la lecture de la date a échoué, l'alerte avant expiration est désactivée. */
export function SigningRemindersLine() {
  const { container, status, zone } = useSigningState();
  if (!container.signing.source.supported || status.failure === null) return null;
  return (
    <p className="ct-recap__statusLine" data-kind="problem">
      {t('signing.about.unknown')} · {t('signing.about.unknownAt', { time: formatTime(localDateTimeAt(Date.parse(status.failure.at), zone).slice(11, 16)), code: failureCodeText(status.failure.code) })}
    </p>
  );
}

/** Ligne « Expire le … » de « À propos » (iPhone). */
export function SigningAboutRow() {
  const { container, status, zone, nowMs } = useSigningState();
  const permission = useFeatureStore(signingPermissionStore, (s) => s.permission);
  const navigate = useNavigationStore((s) => s.navigate);
  if (!container.signing.source.supported) return null;

  let main: string;
  let hint: string | null = null;
  let hintWarn = false;
  let mainWarn = false;
  // Action utile quand l'alerte ne peut pas partir : demander l'autorisation (geste), ou ouvrir Réglages > Rappels quand iOS ne redemande plus.
  let action: 'allow' | 'view' | null = null;
  // § 18.3 a : à moins de 24 h de l'expiration (ou expirée), lien vers la procédure d'actualisation par SideStore.
  let procedure = false;
  if (status.failure !== null) {
    return (
      <div className="ct-settings__row" data-kind="signing">
        <span className="ct-settings__stack">
          <SigningFailureLine status={status} zone={zone} />
        </span>
      </div>
    );
  }
  if (status.lastRead === null) {
    // Aucun passage terminé depuis le lancement et rien d'enregistré : la lecture est en cours.
    main = t('signing.about.reading');
  } else {
    const expiresAt = Date.parse(status.lastRead.expiresAt);
    const notice = signingNotice({ expiresAt, now: nowMs, zone });
    const { date, time } = wallText(expiresAt, zone);
    if (notice.state === 'unknown') {
      main = t('signing.about.unknown');
      mainWarn = true;
    } else if (notice.state === 'expired') {
      main = t('signing.about.expired', { date, time });
      mainWarn = true;
      procedure = true;
    } else {
      main = t('signing.about.expires', { date, time, remaining: aboutRemaining(expiresAt - nowMs) });
      procedure = notice.state === 'soon';
      if (permission === 'denied') {
        action = 'view';
        hint = t('signing.about.notificationsDenied');
        hintWarn = true;
      } else if (permission === 'undetermined') {
        action = 'allow';
        hint = t('signing.about.notificationsUndetermined');
        hintWarn = true;
      } else if (signingAlertFailure(container) !== null) {
        hint = t('signing.about.alertFailed');
        hintWarn = true;
      } else if (notice.state === 'soon') {
        hint = t('signing.about.alertSoon');
      } else {
        const alert = wallText(notice.alertInstant, zone);
        hint = t('signing.about.alertAt', { date: alert.date, time: alert.time });
      }
    }
  }
  return (
    <div className="ct-settings__row" data-kind="signing">
      <span className="ct-settings__stack">
        <span>{t('signing.about.title')}</span>
        <span className={mainWarn ? 'ct-settings__hint ct-settings__hint--warning' : 'ct-settings__hint'}>{main}</span>
        {hint !== null && (
          <span className={hintWarn ? 'ct-settings__hint ct-settings__hint--warning' : 'ct-settings__hint'} role="status">
            {hint}
          </span>
        )}
        {action === 'allow' && (
          <Button variant="secondary" ariaLabel={t('signing.about.allowLabel')} onClick={() => void requestPermissionOnGesture(container)} className="ct-settings__link">
            {t('signing.about.allow')}
          </Button>
        )}
        {procedure && (
          <Button variant="secondary" onClick={() => navigate({ tab: 'more', screen: 'sidestore' })} className="ct-settings__link">
            {sideStoreFr.link}
          </Button>
        )}
      </span>
    </div>
  );
}
