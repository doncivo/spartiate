//! SYNC-0321b (BL-218, durcissement 3b) : au scan, Rust relit sans hydratation son segment de tête et son dernier segment clos ; moins de
//! lignes complètes que le nombre annoncé (`own.record`, `closed`) : `ownShrunk` rendu au moteur (qui journalise `segment-shrunk` et force
//! un instantané). Rien de conclu pour un fichier dans le nuage ; aucune clé `ownShrunk` sans perte.

use std::sync::atomic::Ordering;

use serde_json::{json, Value};

use spartiate_lib::sync::files::Availability;
use spartiate_lib::sync::service::AppendRequest;

use crate::sync_support::{device, epoch, hlc, Device, MemFs, DEV_A};

fn append(d: &Device, ep: &str, segment: u64, expect: u64, ms: u64, n: u64) {
    let records = (0..n)
        .map(|i| format!("{{\"k\":\"ops\",\"s\":{segment},\"i\":{i}}}"))
        .collect();
    d.core
        .append_journal(&AppendRequest {
            epoch: ep.to_owned(),
            segment,
            expect_records: expect,
            sv: 14,
            max_hlc: hlc(ms, DEV_A),
            records,
        })
        .unwrap();
}

fn segment_parts(ep: &str, n: u64) -> Vec<String> {
    vec![
        "devices".to_owned(),
        DEV_A.to_owned(),
        ep.to_owned(),
        format!("j-{n:08}.spj"),
    ]
}

/// Garde l'en-tête et `keep` lignes complètes du segment `n` (lignes suivantes perdues, comme une version plus courte livrée par iCloud).
fn shrink(fs: &MemFs, ep: &str, n: u64, keep: usize) {
    let path = segment_parts(ep, n);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    let bytes = fs.get(&parts).unwrap();
    let mut end = 0;
    for _ in 0..=keep {
        end += bytes[end..].iter().position(|&b| b == b'\n').unwrap() + 1;
    }
    fs.put(&parts, &bytes[..end]);
}

fn own_shrunk(d: &Device) -> Option<Value> {
    serde_json::to_value(d.core.scan(&[]).unwrap())
        .unwrap()
        .get("ownShrunk")
        .cloned()
}

#[test]
fn scan_reports_a_shrunk_head_segment() {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 0, 10, 3);
    shrink(&fs, &ep, 1, 1);
    assert_eq!(
        own_shrunk(&d),
        Some(json!({ "epoch": ep, "segments": [{ "segment": 1, "announced": 3, "lines": 1 }] }))
    );
}

#[test]
fn scan_reports_a_shrunk_last_closed_segment() {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 0, 10, 3);
    append(&d, &ep, 2, 0, 20, 1);
    shrink(&fs, &ep, 1, 2);
    assert_eq!(
        own_shrunk(&d),
        Some(json!({ "epoch": ep, "segments": [{ "segment": 1, "announced": 3, "lines": 2 }] }))
    );
}

#[test]
fn scan_concludes_nothing_for_a_segment_in_the_cloud() {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 0, 10, 3);
    shrink(&fs, &ep, 1, 1);
    let path = segment_parts(&ep, 1);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    fs.set_availability(&parts, Availability::Cloud);
    let hydrations = fs.hydrations.load(Ordering::SeqCst);
    let capture = spartiate_lib::sync::log::capture();
    assert_eq!(own_shrunk(&d), None);
    assert_eq!(own_shrunk(&d), None);
    // Y-IOS-07 : aucune hydratation ; trace sans conclusion, une seule fois pour la session, sans nom de fichier.
    assert_eq!(fs.hydrations.load(Ordering::SeqCst), hydrations);
    let lines = capture.lines();
    // log::capture() reçoit les lignes de tous les fils (tests parallèles) : seule la trace propre à ce test est comptée, une fois.
    let own_traces = lines
        .iter()
        .filter(|l| l.as_str() == "sync:segment-shrunk-unchecked 1:cloud")
        .count();
    assert_eq!(own_traces, 1, "{lines:?}");
    assert!(!lines.iter().any(|l| l.contains(".spj")), "{lines:?}");
    // Le relevé des fichiers attendus (`cloud-pending-block`) ne compte pas cette relecture.
    assert!(
        !lines
            .iter()
            .any(|l| l.starts_with("sync:cloud-pending-block")),
        "{lines:?}"
    );
}

#[test]
fn scan_without_loss_has_no_own_shrunk_key() {
    let (d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 0, 10, 2);
    append(&d, &ep, 2, 0, 20, 1);
    // Fichier plus long que le nombre annoncé (réponse tardive d'un ajout abandonné) : jamais une perte.
    append(&d, &ep, 2, 1, 30, 1);
    assert_eq!(own_shrunk(&d), None);
}

#[test]
fn scan_traces_an_unreadable_own_json_once() {
    let (mut d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 0, 10, 2);
    // Premier scan : registre des oubliés écrit (sinon sa reconstruction relit et reconstruit `own.json` avant la relecture).
    assert_eq!(own_shrunk(&d), None);
    // own.json illisible et absent de la mémoire (redémarrage) : relecture impossible, trace sans contenu, une fois par session.
    std::fs::write(d.base.path().join("sync").join("own.json"), b"{").unwrap();
    d.restart();
    let capture = spartiate_lib::sync::log::capture();
    assert_eq!(own_shrunk(&d), None);
    assert_eq!(own_shrunk(&d), None);
    let lines = capture.lines();
    // Même raison : seule la trace propre à ce test est comptée, une fois par session.
    let own_traces = lines
        .iter()
        .filter(|l| l.as_str() == "sync:segment-shrunk-unchecked own:unreadable")
        .count();
    assert_eq!(own_traces, 1, "{lines:?}");
    assert!(!lines.iter().any(|l| l.contains("own.json")), "{lines:?}");
}
