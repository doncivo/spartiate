//! Commande `app_settings_open` : ouvre la page de l'app dans Réglages iOS (caméra du scan, notifications, plus tard Rappels).
//!
//! SHELL-0311 (C-141, D-415) : la commande vivait dans `speech/ios.rs` ; le plugin Speech est retiré (dictée sans usage), la commande est ici,
//! module neutre. La méthode Swift `openAppSettings` est portée par le plugin `vision` (appelé par Rust seul, aucune permission de plugin dans une
//! capability). Compilé partout : la logique (délai, code d'erreur) est testée sous Windows avec un faux transport (`tests/desktop/app_settings.rs`) ;
//! seule la commande est iOS.
//!
//! Confidentialité : aucun message du système dans l'erreur, seulement le code `settings-open-failed` et un détail court (`timeout` ou le code
//! rejeté par Swift).

use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};

use crate::mobile_call::{call_with_deadline, shaped_code, CallError};

/// Délai de l'appel Swift (l'ouverture de Réglages est immédiate ; au-delà, l'échec est visible).
pub const SETTINGS_DEADLINE: Duration = Duration::from_secs(5);

/// Transport de la commande Swift `openAppSettings` : réponse JSON, ou le code rejeté (`unavailable` si le plugin est absent).
pub trait SettingsTransport: Send + Sync {
    fn open(&self) -> Result<Value, String>;
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SettingsOutcome {
    pub opened: bool,
}

/// Erreur d'une commande : code stable pour la WebView, détail court pour le journal (jamais un message du système).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SettingsCommandError {
    pub code: &'static str,
    pub message: String,
}

impl SettingsCommandError {
    fn new(code: &'static str, detail: &str) -> Self {
        Self {
            code,
            message: shaped_code(detail).to_owned(),
        }
    }
}

/// `app_settings_open` (bloquant) : la page de l'app dans Réglages iOS. Erreur : `settings-open-failed` (délai compris).
pub fn open_settings_with(
    transport: &Arc<dyn SettingsTransport>,
    deadline: Duration,
) -> Result<SettingsOutcome, SettingsCommandError> {
    let plugin = transport.clone();
    let response = call_with_deadline(move || plugin.open(), deadline).map_err(|error| {
        let detail = match &error {
            CallError::Timeout => "timeout".to_owned(),
            CallError::Rejected(code) => code.clone(),
        };
        SettingsCommandError::new("settings-open-failed", &detail)
    })?;
    Ok(SettingsOutcome {
        opened: response
            .get("opened")
            .and_then(Value::as_bool)
            .unwrap_or(false),
    })
}

/// Nom exact de la méthode Swift (lowerCamelCase), contrat `tests/fixtures/capture/vision-contract.json`.
pub const PLUGIN_COMMAND: &str = "openAppSettings";

/// Arguments de l'appel Swift (aucun).
pub fn plugin_args() -> Value {
    json!({})
}

#[cfg(target_os = "ios")]
struct PluginTransport<R: tauri::Runtime>(tauri_plugin_vision::Vision<R>);

#[cfg(target_os = "ios")]
impl<R: tauri::Runtime> SettingsTransport for PluginTransport<R> {
    fn open(&self) -> Result<Value, String> {
        self.0.call(PLUGIN_COMMAND, plugin_args())
    }
}

/// Plugin absent (non enregistré) : l'appel rend `unavailable`, jamais un silence.
#[cfg(target_os = "ios")]
struct AbsentTransport;

#[cfg(target_os = "ios")]
impl SettingsTransport for AbsentTransport {
    fn open(&self) -> Result<Value, String> {
        Err("unavailable".to_owned())
    }
}

/// Ouvre la page de l'app dans Réglages iOS. Erreur : `settings-open-failed`.
#[cfg(target_os = "ios")]
#[tauri::command]
pub async fn app_settings_open<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<SettingsOutcome, SettingsCommandError> {
    use tauri::Manager;
    let transport: Arc<dyn SettingsTransport> =
        match app.try_state::<tauri_plugin_vision::Vision<R>>() {
            Some(plugin) => Arc::new(PluginTransport(plugin.inner().clone())),
            None => Arc::new(AbsentTransport),
        };
    tauri::async_runtime::spawn_blocking(move || open_settings_with(&transport, SETTINGS_DEADLINE))
        .await
        .map_err(|_| SettingsCommandError::new("settings-open-failed", "failed"))?
}
