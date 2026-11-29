//! `app_settings_open` (SHELL-0311, C-141, D-415) : la commande qui ouvre Réglages iOS, déplacée du module Speech (retiré) vers
//! `src/app_settings.rs`. Faux transport, sous Windows : succès, refus d'iOS, rejet du plugin, délai ; aucun fichier, aucun réseau.

use std::sync::Arc;
use std::time::Duration;

use serde_json::{json, Value};
use spartiate_lib::app_settings::{
    open_settings_with, plugin_args, SettingsTransport, PLUGIN_COMMAND, SETTINGS_DEADLINE,
};

const APP_SETTINGS_RS: &str = include_str!("../../src/app_settings.rs");

struct Fake(Result<Value, String>);

impl SettingsTransport for Fake {
    fn open(&self) -> Result<Value, String> {
        self.0.clone()
    }
}

fn fake(result: Result<Value, String>) -> Arc<dyn SettingsTransport> {
    Arc::new(Fake(result))
}

#[test]
fn open_settings_reports_success_or_a_visible_failure() {
    let ok = open_settings_with(&fake(Ok(json!({ "opened": true }))), SETTINGS_DEADLINE)
        .expect("ouverture");
    assert!(ok.opened);
    let refused = open_settings_with(&fake(Ok(json!({ "opened": false }))), SETTINGS_DEADLINE)
        .expect("réponse");
    assert!(
        !refused.opened,
        "refus d'iOS : `opened: false`, jamais un succès"
    );
    let missing =
        open_settings_with(&fake(Ok(json!({}))), SETTINGS_DEADLINE).expect("réponse vide");
    assert!(!missing.opened, "réponse sans `opened` : pas un succès");
    let rejected =
        open_settings_with(&fake(Err("failed".to_owned())), SETTINGS_DEADLINE).expect_err("rejet");
    assert_eq!(rejected.code, "settings-open-failed");
    assert_eq!(rejected.message, "failed");
}

#[test]
fn a_system_text_never_reaches_the_error_message() {
    let error = open_settings_with(
        &fake(Err("C:\\Users\\ali\\secret : refusé".to_owned())),
        SETTINGS_DEADLINE,
    )
    .expect_err("rejet");
    assert_eq!(error.code, "settings-open-failed");
    assert_eq!(error.message, "failed", "message de forme code seulement");
}

#[test]
fn a_silent_plugin_is_visible_not_frozen() {
    struct Silent;
    impl SettingsTransport for Silent {
        fn open(&self) -> Result<Value, String> {
            std::thread::sleep(Duration::from_millis(300));
            Ok(json!({ "opened": true }))
        }
    }
    let silent: Arc<dyn SettingsTransport> = Arc::new(Silent);
    let error = open_settings_with(&silent, Duration::from_millis(30)).expect_err("délai");
    assert_eq!(error.code, "settings-open-failed");
    assert_eq!(error.message, "timeout");
}

#[test]
fn the_swift_method_name_and_arguments_are_the_contract() {
    assert_eq!(PLUGIN_COMMAND, "openAppSettings");
    assert_eq!(plugin_args(), json!({}));
}

#[test]
fn the_module_has_no_file_or_network_api() {
    let code: String = APP_SETTINGS_RS
        .lines()
        .filter(|l| !l.trim_start().starts_with("//"))
        .collect::<Vec<_>>()
        .join("\n");
    for forbidden in [
        "std::fs",
        "File::",
        "tempfile",
        "OpenOptions",
        "std::net",
        "TcpStream",
        "reqwest",
        "UdpSocket",
        "write_all",
    ] {
        assert!(!code.contains(forbidden), "`{forbidden}` interdit");
    }
}
