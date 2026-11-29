//! DATA-0311b (C-150) : la liste des sauvegardes ne compte plus la table `task` (absente de Spartiate), le dossier des sauvegardes est
//! synchronisé après le renommage (D-976) et la vérification d'une sauvegarde l'ouvre `immutable=1` quand aucun journal ne l'accompagne
//! (D-977).

use rusqlite::Connection;
use spartiate_lib::backup::{
    check_backup_file, list_backups_in, sync_dir, APP_SCHEMA_VERSION, BACKUP_DIR,
};
use std::fs;
use std::path::Path;

fn scratch() -> tempfile::TempDir {
    tempfile::tempdir_in(env!("CARGO_TARGET_TMPDIR")).unwrap()
}

/// Sauvegarde au schéma courant ; `old_task` ajoute la table `task` de l’ancien projet (la liste doit l’ignorer).
fn make_backup(path: &Path, old_task: bool) {
    let conn = Connection::open(path).unwrap();
    conn.query_row("PRAGMA journal_mode = DELETE", [], |r| {
        r.get::<_, String>(0)
    })
    .unwrap();
    conn.execute_batch(&format!(
        "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY);
         INSERT INTO schema_migrations (version) VALUES ({APP_SCHEMA_VERSION});"
    ))
    .unwrap();
    if old_task {
        conn.execute_batch("CREATE TABLE task (id INTEGER PRIMARY KEY, deleted_at TEXT); INSERT INTO task (deleted_at) VALUES (NULL);")
            .unwrap();
    }
}

fn journals(dir: &Path) -> Vec<String> {
    fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .filter(|n| n.ends_with("-wal") || n.ends_with("-shm") || n.ends_with("-journal"))
        .collect()
}

#[test]
fn c150_the_listing_carries_no_task_count_even_when_a_task_table_exists() {
    let dir = scratch();
    let backups = dir.path().join(BACKUP_DIR);
    fs::create_dir_all(&backups).unwrap();
    make_backup(&backups.join("spartiate-daily-20261016.db"), true);
    let entry = list_backups_in(&backups).unwrap().remove(0);
    let json = serde_json::to_value(&entry).unwrap();
    assert!(json.get("tasks").is_none(), "{json}");
    assert_eq!(entry.schema_version, Some(APP_SCHEMA_VERSION));
}

#[test]
fn c150_the_backup_folder_can_be_synchronised_on_every_platform() {
    let dir = scratch();
    sync_dir(dir.path()).expect("fsync du dossier des sauvegardes");
    // Un chemin qui n'est pas un dossier est une erreur, jamais un succès muet.
    assert!(sync_dir(&dir.path().join("absent")).is_err());
}

#[test]
fn c150_checking_a_wal_header_backup_leaves_no_journal_and_no_byte_changed() {
    let dir = scratch();
    let backups = dir.path().join(BACKUP_DIR);
    fs::create_dir_all(&backups).unwrap();
    let path = backups.join("spartiate-daily-20261016.db");
    make_backup(&path, false);
    {
        let conn = Connection::open(&path).unwrap();
        conn.query_row("PRAGMA journal_mode = WAL", [], |r| r.get::<_, String>(0))
            .unwrap();
    }
    for suffix in ["-wal", "-shm"] {
        let _ = fs::remove_file(format!("{}{suffix}", path.display()));
    }
    let before = fs::read(&path).unwrap();
    assert_eq!(
        check_backup_file(&path, APP_SCHEMA_VERSION).unwrap(),
        APP_SCHEMA_VERSION
    );
    assert_eq!(fs::read(&path).unwrap(), before);
    assert!(journals(&backups).is_empty(), "{:?}", journals(&backups));
}
