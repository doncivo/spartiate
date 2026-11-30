//! SYNC-0315 (constat d'Ali du 30/11 : synchro du PC bloquée depuis le 20/11, dossier iCloud Drive/Spartiate gardé « en ligne
//! seulement ») : dossier dont **tous** les fichiers sont dans le nuage.
//! (1) Les pré-filtres sur l'en-tête en clair téléchargent l'en-tête (plage de l'en-tête seule, même budget que les lectures), au lieu de
//!    tenir le fichier pour illisible ; le reste du fichier n'est pas téléchargé par eux.
//! (2) Le journal technique reçoit, au début du cycle suivant, le nombre de lectures restées dans le nuage par type (état, en-tête, bloc),
//!    jamais un nom de fichier.
//! (3) « iCloud arrêté » (fournisseur arrêté) est distingué de « fichiers en cours de téléchargement » : `cloudStopped` sur le scan et sur
//!    la page de lecture.
//! Dossier simulé en mémoire (`sync_support::MemFs`) ; le téléchargement réel par plage (`CfHydratePlaceholder`) est couvert par le test
//! `#[ignore]` sur un vrai dossier iCloud (`sync_folder.rs`).

use std::sync::atomic::Ordering;

use serde_json::{json, Value};
use spartiate_lib::sync::files::{Availability, FsError};
use spartiate_lib::sync::log;
use spartiate_lib::sync::service::AppendRequest;
use spartiate_lib::sync::store::RecordCursor;

use crate::sync_support::{device, epoch, hlc, Device, DEV_A, DEV_B};

const C0: RecordCursor = RecordCursor {
    segment: 0,
    record: 0,
};

fn append(
    d: &Device,
    ep: &str,
    segment: u64,
    expect: u64,
    ms: u64,
    records: &[&str],
) -> Result<spartiate_lib::sync::store::AppendResult, spartiate_lib::sync::SyncError> {
    d.core.append_journal(&AppendRequest {
        epoch: ep.to_owned(),
        segment,
        expect_records: expect,
        sv: 14,
        max_hlc: hlc(ms, DEV_A),
        records: records.iter().map(|r| (*r).to_owned()).collect(),
    })
}

fn state(
    dev: &str,
    ep: &str,
    seq: u64,
    segment: u64,
    record: u64,
    head_hlc: Option<String>,
) -> Value {
    json!({
        "deviceId": dev, "platform": "windows", "appVersion": "0.1.1", "sm": 1, "sv": 14, "epoch": ep, "stateSeq": seq,
        "head": { "epoch": ep, "segment": segment, "record": record, "hlc": head_hlc, "stateSeq": seq },
        "acks": {}, "snapshot": null, "purgeHorizon": null, "lastSyncHlc": hlc(seq * 1_000, dev), "forgotten": [], "reset": null
    })
}

/// Journal de deux segments (le second écrit, pas encore annoncé), état publié, état d'un autre appareil (en-tête lu au scan pour choisir les
/// candidats), puis tout le dossier « en ligne seulement ».
fn all_cloud() -> (Device, std::sync::Arc<crate::sync_support::MemFs>, String) {
    let (a, fs) = device();
    a.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&a, &ep, 1, 0, 10, &["{}", "{}"]).unwrap();
    a.core
        .write_state(14, state(DEV_A, &ep, 1, 1, 2, Some(hlc(10, DEV_A))))
        .unwrap();
    append(&a, &ep, 2, 0, 20, &["{}"]).unwrap();
    let own_state = fs.get(&["devices", DEV_A, "state.spx"]).unwrap();
    fs.put(&["devices", DEV_B, "state.spx"], &own_state);
    fs.evict_all();
    (a, fs, ep)
}

#[test]
fn sync_0315_all_online_only_folder_is_read_and_headers_are_downloaded_not_the_files() {
    let (a, fs, ep) = all_cloud();
    let seg2 = ["devices", DEV_A, ep.as_str(), "j-00000002.spj"];
    // Scan : son état téléchargé et lisible ; l'en-tête de l'état de l'autre appareil (choix des candidats) téléchargé, plus « en attente ».
    let scan = a.core.scan(&[]).unwrap();
    let own = scan.devices.iter().find(|d| d.device_id == DEV_A).unwrap();
    assert_eq!(own.state_status, "ok");
    assert!(
        fs.head_hydrations.load(Ordering::SeqCst) >= 1,
        "en-tête d'un état dans le nuage téléchargé"
    );
    // Journal annoncé : téléchargé et lu en entier.
    let page = a.core.read_journal(DEV_A, &ep, C0, None).unwrap();
    assert_eq!((page.status, page.records.len()), ("complete", 2));
    // Le segment 2, au-delà de la tête annoncée, n'est jamais téléchargé (Y-01 critère 14 ; une lecture sans téléchargement le laisse dans le nuage), même dossier entièrement dans le nuage.
    assert_eq!(fs.availability(&seg2), Some(Availability::Cloud));
}

#[test]
fn sync_0315_header_download_failure_is_counted_and_never_fatal() {
    let (a, fs, _) = all_cloud();
    let capture = log::capture();
    // Budget épuisé pendant le téléchargement d'un en-tête : pré-filtre sans effet (en-tête inconnu, après les vérifiés), scan réussi.
    *fs.head_error.lock().unwrap() = Some(FsError::CloudPending);
    a.core.scan(&[]).unwrap();
    // Cycle suivant : le compte du cycle précédent est écrit (en-tête), sans nom de fichier.
    a.core.scan(&[]).unwrap();
    let lines = capture.lines();
    assert!(
        lines.iter().any(|l| l == "sync:cloud-pending-head 1"),
        "{lines:?}"
    );
    assert!(
        !lines
            .iter()
            .any(|l| l.contains(".spj") || l.contains(".spx")),
        "{lines:?}"
    );
}

#[test]
fn sync_0315_icloud_stopped_is_told_apart_from_a_download_in_progress() {
    let (a, fs, ep) = all_cloud();
    let capture = log::capture();
    a.core.scan(&[]).unwrap();
    // iCloud arrêté pendant la lecture d'un bloc : page « en attente », marquée `cloudStopped`.
    *fs.hydrate_error.lock().unwrap() = Some(FsError::ProviderStopped);
    let page = a.core.read_journal(DEV_A, &ep, C0, None).unwrap();
    assert_eq!(page.status, "cloud-pending");
    assert!(page.cloud_stopped);
    assert_eq!(serde_json::to_value(&page).unwrap()["cloudStopped"], true);
    // Téléchargement simplement pas fini (délai) : page « en attente », sans `cloudStopped` (champ absent du JSON).
    a.core.scan(&[]).unwrap();
    *fs.hydrate_error.lock().unwrap() = Some(FsError::CloudPending);
    let page = a.core.read_journal(DEV_A, &ep, C0, None).unwrap();
    assert_eq!(page.status, "cloud-pending");
    assert!(!page.cloud_stopped);
    assert!(serde_json::to_value(&page)
        .unwrap()
        .get("cloudStopped")
        .is_none());
    // Le scan du cycle suivant écrit le compte du cycle précédent (un bloc) ; il ne porte `cloudStopped` que pour son propre cycle.
    let scan = a.core.scan(&[]).unwrap();
    assert!(!scan.cloud_stopped);
    let lines = capture.lines();
    assert!(
        lines.iter().any(|l| l == "sync:cloud-pending-block 1"),
        "{lines:?}"
    );
}

#[test]
fn sync_0315_state_read_with_icloud_stopped_marks_the_scan_and_is_counted() {
    let (a, fs, _) = all_cloud();
    let capture = log::capture();
    *fs.hydrate_error.lock().unwrap() = Some(FsError::ProviderStopped);
    let scan = a.core.scan(&[]).unwrap();
    assert!(scan.cloud_stopped);
    assert_eq!(serde_json::to_value(&scan).unwrap()["cloudStopped"], true);
    a.core.scan(&[]).unwrap();
    let lines = capture.lines();
    assert!(
        lines.iter().any(|l| l == "sync:cloud-pending-state 1"),
        "{lines:?}"
    );
}

/// Code exact d'une erreur iCloud de Windows (Win32 ou NTSTATUS) : écrit au journal technique (nombre seul), une fois par session et par
/// code en production.
#[cfg(windows)]
#[test]
fn sync_0315_exact_windows_cloud_codes_are_logged() {
    use spartiate_lib::sync::cloud_windows::{io_error, logged_status_error};

    let capture = log::capture();
    assert_eq!(
        io_error(&std::io::Error::from_raw_os_error(362)),
        FsError::ProviderStopped
    );
    assert_eq!(
        io_error(&std::io::Error::from_raw_os_error(388)),
        FsError::CloudPending
    );
    assert_eq!(
        logged_status_error(0xC000_CF01_u32 as i32),
        Some(FsError::ProviderStopped)
    );
    let lines = capture.lines();
    for line in [
        "sync:cloud-win32 362",
        "sync:cloud-win32 388",
        &format!("sync:cloud-ntstatus {}", 0xC000_CF01_u32),
    ] {
        assert!(lines.iter().any(|l| l == line), "{line} {lines:?}");
    }
}

/// Relecture à froid (point 1) : pré-filtre de la fin authentifiée de son propre journal. Un segment 2 inconnu de l'appareil (déposé,
/// en-tête d'un autre numéro) et dans le nuage : son en-tête est téléchargé (plage seule), jugé non plausible, et le segment n'est jamais lu
/// en entier ni téléchargé.
#[test]
fn sync_0315_segment_prefilter_downloads_only_the_header() {
    let (a, fs) = device();
    a.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&a, &ep, 1, 0, 10, &["{}", "{}"]).unwrap();
    a.core
        .write_state(14, state(DEV_A, &ep, 1, 1, 2, Some(hlc(10, DEV_A))))
        .unwrap();
    let seg1 = fs
        .get(&["devices", DEV_A, ep.as_str(), "j-00000001.spj"])
        .unwrap();
    let seg2 = ["devices", DEV_A, ep.as_str(), "j-00000002.spj"];
    fs.put(&seg2, &seg1);
    fs.evict_all();
    a.core.scan(&[]).unwrap();
    let heads = fs.head_hydrations.load(Ordering::SeqCst);
    let _ = append(&a, &ep, 1, 2, 30, &["{}"]);
    assert!(
        fs.head_hydrations.load(Ordering::SeqCst) > heads,
        "en-tête du segment 2 téléchargé"
    );
    assert_eq!(fs.availability(&seg2), Some(Availability::Cloud));
    assert!(!fs
        .read_log
        .lock()
        .unwrap()
        .iter()
        .any(|p| p.ends_with("j-00000002.spj")));
}
