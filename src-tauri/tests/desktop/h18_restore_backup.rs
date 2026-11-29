//! H18-0305 (§ 23.1 c, H-18) : sauvegarde de test SYNTHÉTIQUE que Ali restaure sur son PC pour promouvoir H-18 (parité base Wasm / plugin
//! natif). Le fichier `tests/fixtures/backup/h18/spartiate-daily-20260101.db` est produit par la base Wasm des tests
//! (`scripts/release/h18TestBackup.test.ts`, schéma 26, routine « Essai H-18 », poids 77,7 kg). Ces tests prouvent, par le code réel de
//! restauration (la commande passe par `restore_with_provisional_marker`) : le fichier est accepté, la liste le montre, la restauration
//! met les valeurs d'essai en place sans file d'envoi ni identité de synchro d'un autre appareil, le marqueur suspend la synchro, et la copie
//! « Avant restauration » ramène exactement les données d'avant (la base d'essai n'a jamais pu être publiée : aucun cycle sans choix).

use rusqlite::Connection;
use spartiate_lib::backup::{
    check_backup_file, list_backups_in, restore_backup_file, RestoreStep, APP_SCHEMA_VERSION,
    BACKUP_DIR, DB_FILE,
};
use spartiate_lib::startup_gate::restore_with_provisional_marker;
use spartiate_lib::sync::folder::{CONFIG_SUBDIR, FOLDER_FILE};
use spartiate_lib::sync::marker;
use std::fs;
use std::path::{Path, PathBuf};

const NAME: &str = "spartiate-daily-20260101.db";
const REAL_DEVICE: &str = "7d0b0a0a-0000-4000-8000-00000000007d";
const NO_FAIL: &dyn Fn(RestoreStep) -> std::io::Result<()> = &|_| Ok(());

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

/// Dossier de données d'un PC : la base « réelle » d'Ali (schéma 26, sans les valeurs d'essai, avec une écriture non publiée et un état de
/// publication), un dossier de synchro configuré, et la sauvegarde de test posée dans `backups/`.
fn pc_with_test_backup() -> tempfile::TempDir {
    let dir = scratch();
    let backups = dir.path().join(BACKUP_DIR);
    fs::create_dir_all(&backups).unwrap();
    fs::copy(fixture(), backups.join(NAME)).expect("sauvegarde de test absente du dépôt");
    let db = dir.path().join(DB_FILE);
    fs::copy(fixture(), &db).unwrap();
    let conn = Connection::open(&db).unwrap();
    conn.execute_batch(&format!(
        "INSERT INTO sync_guard (id) VALUES (1);
         DELETE FROM routine; DELETE FROM body_weight;
         INSERT INTO settings (key, value, updated_at, device_id, hlc) VALUES ('device.id', '\"{REAL_DEVICE}\"', '2026-10-01T08:00:00.000Z', '{REAL_DEVICE}', '001791446400000-0000-{REAL_DEVICE}');
         INSERT INTO sync_state (device_id, is_self, platform, app_version, status) VALUES ('{REAL_DEVICE}', 1, 'windows', '0.30.5', 'active');
         INSERT INTO sync_meta (key, value) VALUES ('epoch', '\"e3-{REAL_DEVICE}\"'), ('stateSeq', '41');
         DELETE FROM sync_guard;
         INSERT INTO routine (id, name, mode, created_at, updated_at, device_id, hlc) VALUES ('11111111-1111-4111-8111-111111111111', 'Vraie routine', 'libre', '2026-11-27T08:00:00.000Z', '2026-11-27T08:00:00.000Z', '{REAL_DEVICE}', '001795000000000-0000-{REAL_DEVICE}');"
    ))
    .unwrap();
    // Dossier de synchro configuré, comme sur le PC d'Ali.
    fs::create_dir_all(dir.path().join(CONFIG_SUBDIR)).unwrap();
    fs::write(dir.path().join(CONFIG_SUBDIR).join(FOLDER_FILE), b"{}").unwrap();
    dir
}

fn one<T: rusqlite::types::FromSql>(db: &Path, sql: &str) -> T {
    Connection::open(db)
        .unwrap()
        .query_row(sql, [], |r| r.get(0))
        .unwrap()
}

#[test]
fn h18_the_test_backup_is_accepted_at_the_current_schema_and_listed() {
    let path = fixture();
    assert_eq!(
        check_backup_file(&path, APP_SCHEMA_VERSION)
            .expect("la sauvegarde de test doit être acceptée"),
        26
    );
    assert_eq!(
        APP_SCHEMA_VERSION, 26,
        "le fichier de test est au schéma courant"
    );
    let dir = pc_with_test_backup();
    let entries = list_backups_in(&dir.path().join(BACKUP_DIR)).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].name, NAME);
    assert_eq!(entries[0].kind, "daily");
    assert_eq!(entries[0].schema_version, Some(26));
    assert_eq!(
        entries[0].device_id, None,
        "aucune identité d'appareil dans le fichier de test"
    );
}

#[test]
fn h18_restoring_the_test_backup_shows_the_test_values_and_never_queues_them() {
    let dir = pc_with_test_backup();
    let db = dir.path().join(DB_FILE);
    let (outcome, _pending) = restore_with_provisional_marker(
        dir.path(),
        NAME,
        "20261129T090000Z",
        1_796_000_000,
        NO_FAIL,
    )
    .unwrap();
    assert_eq!(outcome.schema_version, 26);
    assert_eq!(
        outcome.safety_copy.as_deref(),
        Some("spartiate-pre-restore-20261129T090000Z.db")
    );
    // Valeurs d'essai visibles à l'écran.
    assert_eq!(one::<String>(&db, "SELECT name FROM routine"), "Essai H-18");
    assert_eq!(one::<i64>(&db, "SELECT COUNT(*) FROM routine"), 1);
    assert_eq!(
        one::<f64>(&db, "SELECT kg FROM body_weight ORDER BY date DESC LIMIT 1"),
        77.7
    );
    // Rien à publier : file d'envoi vide, identité de l'appareil gardée, état de publication absent du fichier d'essai.
    assert_eq!(one::<i64>(&db, "SELECT COUNT(*) FROM sync_outbox"), 0);
    assert_eq!(
        one::<String>(&db, "SELECT value FROM settings WHERE key = 'device.id'"),
        format!("\"{REAL_DEVICE}\"")
    );
    assert_eq!(
        one::<String>(&db, "SELECT device_id FROM sync_state WHERE is_self = 1"),
        REAL_DEVICE
    );
    assert_eq!(
        one::<i64>(
            &db,
            "SELECT COUNT(*) FROM sync_meta WHERE key IN ('epoch', 'head', 'stateSeq')"
        ),
        0
    );
    // Synchro suspendue : le marqueur existe (aucun cycle tant qu'aucun choix n'est fait), il vit dans le dossier de configuration local.
    let marker = marker::read(dir.path())
        .unwrap()
        .expect("marqueur de restauration");
    assert_eq!(marker.backup, NAME);
    assert!(!marker.provisional);
}

#[test]
fn h18_the_before_restore_copy_brings_the_real_data_back() {
    let dir = pc_with_test_backup();
    let db = dir.path().join(DB_FILE);
    let backups = dir.path().join(BACKUP_DIR);
    restore_with_provisional_marker(dir.path(), NAME, "20261129T090000Z", 1_796_000_000, NO_FAIL)
        .unwrap();
    // La copie « Avant restauration » porte les vraies données, y compris l'écriture non publiée.
    let safety = backups.join("spartiate-pre-restore-20261129T090000Z.db");
    assert_eq!(
        one::<String>(&safety, "SELECT name FROM routine"),
        "Vraie routine"
    );
    assert!(one::<i64>(&safety, "SELECT COUNT(*) FROM sync_outbox") > 0);
    // Retour aux vraies données.
    restore_with_provisional_marker(
        dir.path(),
        "spartiate-pre-restore-20261129T090000Z.db",
        "20261129T091000Z",
        1_796_000_600,
        NO_FAIL,
    )
    .unwrap();
    assert_eq!(
        one::<String>(&db, "SELECT name FROM routine"),
        "Vraie routine"
    );
    assert_eq!(one::<i64>(&db, "SELECT COUNT(*) FROM body_weight"), 0);
    assert!(one::<i64>(&db, "SELECT COUNT(*) FROM sync_outbox") > 0);
    assert_eq!(
        one::<String>(&db, "SELECT device_id FROM sync_state WHERE is_self = 1"),
        REAL_DEVICE
    );
    assert_eq!(
        one::<String>(&db, "SELECT value FROM sync_meta WHERE key = 'epoch'"),
        format!("\"e3-{REAL_DEVICE}\"")
    );
    assert_eq!(
        one::<String>(&db, "SELECT value FROM sync_meta WHERE key = 'stateSeq'"),
        "41"
    );
    // La base d'essai, elle, est gardée à son tour sous « Avant restauration » (jamais publiée : aucun cycle n'a eu lieu).
    assert!(backups
        .join("spartiate-pre-restore-20261129T091000Z.db")
        .is_file());
    assert!(
        marker::read(dir.path()).unwrap().is_some(),
        "le choix de synchro reste dû après le retour"
    );
}

#[test]
fn h18_the_base_restore_function_gives_the_same_database() {
    // Fonction de base de la commande, sans marqueur : mêmes valeurs d'essai.
    let dir = pc_with_test_backup();
    let db = dir.path().join(DB_FILE);
    restore_backup_file(
        &db,
        &dir.path().join(BACKUP_DIR),
        NAME,
        APP_SCHEMA_VERSION,
        "20261129T090000Z",
        NO_FAIL,
    )
    .unwrap();
    assert_eq!(one::<String>(&db, "SELECT name FROM routine"), "Essai H-18");
}
