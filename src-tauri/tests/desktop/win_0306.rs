//! WIN-0306 : C-143 (marqueur définitif sans jeton vérifié), C-145 (export : lecteur réseau, temporaire trop long), C-146 (WM_ENDSESSION).

use rusqlite::Connection;
use spartiate_lib::backup::{RestoreStep, BACKUP_DIR, DB_FILE};
use spartiate_lib::desktop::QuitGate;
use spartiate_lib::export::{is_local_drive_type, temp_file_name, write_atomically, MAX_NAME_LEN};
use spartiate_lib::session_end::{
    classify, plan, SessionAction, SessionFlush, SessionMessage, SESSION_END_GRACE, WM_ENDSESSION,
    WM_QUERYENDSESSION,
};
use spartiate_lib::startup_gate::restore_with_provisional_marker;
use spartiate_lib::sync::folder::{CONFIG_SUBDIR, FOLDER_FILE};
use spartiate_lib::sync::marker;
use std::cell::Cell;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const NAME: &str = "spartiate-daily-20260101.db";

fn scratch() -> tempfile::TempDir {
    tempfile::tempdir_in(env!("CARGO_TARGET_TMPDIR")).unwrap()
}

fn fixture() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("tests")
        .join("fixtures")
        .join("backup")
        .join("h18")
        .join(NAME)
}

/// Dossier de données synthétique : une base, une sauvegarde de test, un dossier de synchro configuré.
fn pc() -> tempfile::TempDir {
    let dir = scratch();
    let backups = dir.path().join(BACKUP_DIR);
    fs::create_dir_all(&backups).unwrap();
    fs::copy(fixture(), backups.join(NAME)).unwrap();
    fs::copy(fixture(), dir.path().join(DB_FILE)).unwrap();
    fs::create_dir_all(dir.path().join(CONFIG_SUBDIR)).unwrap();
    fs::write(dir.path().join(CONFIG_SUBDIR).join(FOLDER_FILE), b"{}").unwrap();
    dir
}

// --- C-143 ---

#[test]
fn c143_a_restored_database_that_does_not_carry_the_token_is_not_confirmed() {
    let dir = pc();
    let staged = dir.path().join(format!("{DB_FILE}.restoring"));
    // Entre l'écriture du marqueur provisoire et l'échange, le fichier préparé change de jeton (autre écrivain, copie remplacée).
    let hook = |step: RestoreStep| -> std::io::Result<()> {
        if step == RestoreStep::Staged {
            let conn = Connection::open(&staged).map_err(std::io::Error::other)?;
            conn.pragma_update(None, "application_id", 0x1234_5678_i32)
                .map_err(std::io::Error::other)?;
        }
        Ok(())
    };
    let (outcome, pending) =
        restore_with_provisional_marker(dir.path(), NAME, "20261129T090000Z", 1_796_000_000, &hook)
            .expect("restauration");
    assert_eq!(outcome.marker, "failed", "aucun marqueur définitif");
    assert_eq!(outcome.marker_code, Some("restore-unconfirmed"));
    assert!(pending.is_none(), "rien à réécrire en définitif");
    assert!(
        marker::is_provisional(dir.path()),
        "le marqueur reste provisoire : le démarrage tranche d'après la base"
    );
}

#[test]
fn c143_a_restored_database_that_carries_the_token_is_confirmed() {
    let dir = pc();
    let (outcome, _) = restore_with_provisional_marker(
        dir.path(),
        NAME,
        "20261129T090000Z",
        1_796_000_000,
        &|_| Ok(()),
    )
    .expect("restauration");
    assert_eq!(outcome.marker, "written");
    assert!(!marker::is_provisional(dir.path()));
}

// --- C-145 ---

#[test]
fn c145_only_fixed_removable_and_ram_drives_are_local() {
    // GetDriveTypeW : 0 inconnu, 1 racine absente, 2 amovible, 3 fixe, 4 réseau, 5 CD-ROM, 6 disque RAM.
    assert!(!is_local_drive_type(0));
    assert!(!is_local_drive_type(1));
    assert!(is_local_drive_type(2));
    assert!(is_local_drive_type(3));
    assert!(!is_local_drive_type(4));
    assert!(!is_local_drive_type(5));
    assert!(is_local_drive_type(6));
}

#[test]
fn c145_the_temporary_name_stays_a_valid_component_for_the_longest_chosen_name() {
    assert_eq!(temp_file_name("rapport.csv"), ".rapport.csv.ct-partial");
    for len in [MAX_NAME_LEN, 240, 250, 255] {
        let name = format!("{}.csv", "é".repeat(len - 4));
        let temp = temp_file_name(&name);
        assert!(temp.encode_utf16().count() <= 255, "{len}");
        assert!(temp.starts_with('.') && temp != name);
    }
}

#[test]
fn c145_a_file_named_with_255_characters_is_written_atomically() {
    let dir = scratch();
    let name = format!("{}.csv", "a".repeat(251));
    let target = dir.path().join(&name);
    write_atomically(&target, b"x;y\r\n").expect("écriture");
    assert_eq!(fs::read(&target).unwrap(), b"x;y\r\n");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1, "aucun reste");
}

#[cfg(windows)]
#[test]
fn c145_a_local_test_folder_is_a_local_volume() {
    let dir = scratch();
    assert!(spartiate_lib::export::is_local_volume(dir.path()));
}

// --- C-146 ---

#[test]
fn c146_the_session_messages_are_recognised() {
    assert_eq!(classify(WM_QUERYENDSESSION, 0), SessionMessage::Query);
    assert_eq!(classify(WM_ENDSESSION, 1), SessionMessage::End);
    assert_eq!(classify(WM_ENDSESSION, 0), SessionMessage::Cancel);
    assert_eq!(classify(0x0010, 1), SessionMessage::Ignore);
}

#[test]
fn c146_the_grace_is_shorter_than_the_five_seconds_windows_allows() {
    assert!(SESSION_END_GRACE <= Duration::from_secs(4));
}

#[test]
fn c146_the_query_asks_the_front_to_flush_once() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    let emitted = Cell::new(0);
    let emit = || {
        emitted.set(emitted.get() + 1);
        true
    };
    assert!(flush.begin(&gate, &emit));
    assert!(
        flush.begin(&gate, &emit),
        "une seconde requête est inoffensive"
    );
    assert_eq!(emitted.get(), 1);
}

#[test]
fn c146_the_end_waits_for_the_front_and_returns_as_soon_as_it_confirms() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    let emit = || true;
    flush.begin(&gate, &emit);
    let pump = || gate.confirm();
    let started = Instant::now();
    assert!(flush.finish(&gate, &emit, Duration::from_secs(3), &pump));
    assert!(started.elapsed() < Duration::from_secs(2));
}

#[test]
fn c146_the_end_without_a_query_starts_the_flush_itself() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    let emitted = Cell::new(0);
    let emit = || {
        emitted.set(emitted.get() + 1);
        true
    };
    let pump = || gate.confirm();
    assert!(flush.finish(&gate, &emit, Duration::from_secs(3), &pump));
    assert_eq!(emitted.get(), 1);
}

#[test]
fn c146_a_silent_front_does_not_block_the_end_beyond_the_grace() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    let emit = || true;
    let started = Instant::now();
    assert!(!flush.finish(&gate, &emit, Duration::from_millis(150), &|| {}));
    assert!(started.elapsed() < Duration::from_secs(2));
}

#[test]
fn c146_a_cancelled_session_frees_the_exit_gate() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    flush.begin(&gate, &|| true);
    assert!(gate.begin_once().is_none(), "sortie en cours");
    flush.cancel(&gate);
    assert!(gate.begin_once().is_some(), "la porte est libre");
}

// Revue : tao sort sur le WM_ENDSESSION de SA fenêtre cachée, dans un ordre non garanti : toutes les requêtes précèdent le premier
// WM_ENDSESSION, donc l'attente bornée se fait à la requête ; `End` ne sert qu'au journal.
#[test]
fn c146_the_wait_happens_at_the_query_not_at_the_end() {
    assert_eq!(plan(WM_QUERYENDSESSION, 0), SessionAction::FlushAndWait);
    assert_eq!(plan(WM_ENDSESSION, 1), SessionAction::Log);
    assert_eq!(plan(WM_ENDSESSION, 0), SessionAction::Release);
    assert_eq!(plan(0x0010, 1), SessionAction::Nothing);
}

#[test]
fn c146_a_cancel_never_frees_an_exit_started_by_something_else() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    let _quit = gate.begin_once().expect("« Quitter » en cours");
    flush.cancel(&gate);
    assert!(
        gate.begin_once().is_none(),
        "la sortie de « Quitter » reste en cours"
    );
}

#[test]
fn c146_a_cancel_after_a_timed_out_wait_frees_the_gate() {
    let (gate, flush) = (QuitGate::default(), SessionFlush::default());
    assert!(!flush.finish(&gate, &|| true, Duration::from_millis(100), &|| {}));
    flush.cancel(&gate);
    assert!(gate.begin_once().is_some());
}
