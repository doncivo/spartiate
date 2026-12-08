//! Y-TECH-02, ADR 0011 §21 point 2 : nombre d'enregistrements des segments clos (`closed` de `state.spx`, maître Rust). Table commune avec
//! Vitest (`tests/fixtures/sync/closed-segments.json`), schéma (`state.rs`), écriture (`own.json`, `sync_write_state`).

use serde_json::{json, Value};

use spartiate_lib::sync::files::Availability;
use spartiate_lib::sync::limits::MAX_STATE_CLOSED_SEGMENTS;
use spartiate_lib::sync::service::AppendRequest;
use spartiate_lib::sync::state::PublishedState;
use spartiate_lib::sync::store::{OwnFileRef, RecordCursor};
use spartiate_lib::sync::SyncCode;

use crate::support::fault_plan;
use crate::sync_support::{device, epoch, hlc, Device, MemFs, DEV_A, DEV_B};

const TABLE: &str = include_str!("../../../tests/fixtures/sync/closed-segments.json");

fn code<T>(result: Result<T, spartiate_lib::sync::SyncError>) -> SyncCode {
    match result {
        Ok(_) => panic!("erreur attendue"),
        Err(error) => error.code,
    }
}

fn append(
    d: &Device,
    ep: &str,
    segment: u64,
    ms: u64,
    n: u64,
) -> Result<spartiate_lib::sync::store::AppendResult, spartiate_lib::sync::SyncError> {
    let records = (0..n)
        .map(|i| format!("{{\"k\":\"ops\",\"s\":{segment},\"i\":{i}}}"))
        .collect();
    d.core.append_journal(&AppendRequest {
        epoch: ep.to_owned(),
        segment,
        expect_records: 0,
        sv: 14,
        max_hlc: hlc(ms, DEV_A),
        records,
    })
}

fn state(ep: &str, seq: u64, segment: u64, record: u64, head_hlc: Option<String>) -> Value {
    json!({
        "deviceId": DEV_A, "platform": "windows", "appVersion": "0.1.1", "sm": 1, "sv": 14, "epoch": ep, "stateSeq": seq,
        "head": { "epoch": ep, "segment": segment, "record": record, "hlc": head_hlc, "stateSeq": seq },
        "acks": {}, "snapshot": null, "purgeHorizon": null, "lastSyncHlc": hlc(seq * 1_000, DEV_A), "forgotten": [], "reset": null
    })
}

fn segment_path(ep: &str, n: u64) -> Vec<String> {
    vec![
        "devices".to_owned(),
        DEV_A.to_owned(),
        ep.to_owned(),
        format!("j-{n:08}.spj"),
    ]
}

fn published(d: &Device) -> PublishedState {
    // L'état de soi relu par le scan (déchiffré par Rust) : le champ `closed` tel qu'il est publié.
    let scan = d.core.scan(&[]).unwrap();
    scan.devices
        .into_iter()
        .find(|s| s.device_id == DEV_A)
        .and_then(|s| s.state)
        .expect("état publié")
}

/// `own.json` écrit avant la story : sans la clé `closed` (lu avec une liste vide ; le prochain état est publié sans `closed`).
fn clear_own_closed(d: &mut Device) {
    let path = d.base.path().join("sync").join("own.json");
    let mut own: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    own.as_object_mut().unwrap().remove("closed");
    std::fs::write(&path, serde_json::to_vec(&own).unwrap()).unwrap();
    d.restart();
}

/// Lignes du fichier (en-tête compris) : modifiées selon le cas, puis réécrites.
fn alter(fs: &MemFs, ep: &str, case: &Value) {
    let n = case["segment"].as_u64().unwrap();
    let path = segment_path(ep, n);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    let bytes = fs.get(&parts).unwrap();
    let text = String::from_utf8(bytes).unwrap();
    let mut lines: Vec<String> = text.split_terminator('\n').map(str::to_owned).collect();
    let header = lines.remove(0);
    if let Some(keep) = case["keep"].as_u64() {
        lines.truncate(keep as usize);
    }
    for _ in 0..case["extra"].as_u64().unwrap_or(0) {
        let last = lines.last().unwrap().clone();
        lines.push(last);
    }
    if let Some(i) = case["corrupt"].as_u64() {
        let line = &mut lines[i as usize];
        let middle = line.len() - 8;
        let flipped = if &line[middle..middle + 1] == "A" {
            "B"
        } else {
            "A"
        };
        line.replace_range(middle..middle + 1, flipped);
    }
    let mut out = format!("{header}\n");
    for line in &lines {
        out.push_str(line);
        out.push('\n');
    }
    if case["partial"].as_bool() == Some(true) {
        out.push_str("AAAA");
    }
    fs.put(&parts, out.as_bytes());
    if case["cloud"].as_bool() == Some(true) {
        fs.set_availability(&parts, Availability::Cloud);
    }
}

#[test]
fn y_tech_02_closed_segments_common_table() {
    let table: Value = serde_json::from_str(TABLE).unwrap();
    assert_eq!(
        table["maxEntries"].as_u64().unwrap() as usize,
        MAX_STATE_CLOSED_SEGMENTS,
        "plafond commun à Rust et TypeScript"
    );
    for case in table["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let (mut d, fs) = device();
        d.setup(DEV_A);
        let ep = epoch(1, DEV_A);
        let mut ms = 10;
        let mut last = (0, 0, None);
        for s in case["segments"].as_array().unwrap() {
            ms += 10;
            let n = s["segment"].as_u64().unwrap();
            let written = s["written"].as_u64().unwrap();
            // Y-FIX-05 (§33) : ajout coupé net (`partialLastLine`) : refusé en `io`, jamais enregistré, hors de la tête.
            if s["cut"].as_bool() == Some(true) {
                let file = format!("devices/{DEV_A}/{ep}/j-{n:08}.spj");
                let faults = json!([{ "id": "cut", "op": "write", "file": file, "nth": 1, "effect": "error", "code": "io", "partialLastLine": true }]);
                fs.arm(fault_plan::parse_plan(&json!({ "name": name, "faults": faults })).unwrap())
                    .unwrap();
                assert_eq!(
                    code(append(&d, &ep, n, ms, written)),
                    SyncCode::Io,
                    "{name} : ajout coupé"
                );
                fs.disarm();
                continue;
            }
            append(&d, &ep, n, ms, written).unwrap_or_else(|e| panic!("{name} : ajout {e:?}"));
            last = (n, written, Some(hlc(ms, DEV_A)));
        }
        if case["announce"].as_bool() == Some(false) {
            clear_own_closed(&mut d);
        }
        d.core
            .write_state(14, state(&ep, 1, last.0, last.1, last.2.clone()))
            .unwrap_or_else(|e| panic!("{name} : état {e:?}"));
        for s in case["segments"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|s| s["cut"].as_bool() != Some(true))
        {
            alter(&fs, &ep, s);
        }
        if let Some(faults) = case.get("readFaults") {
            fs.arm(fault_plan::parse_plan(&json!({ "name": name, "faults": faults })).unwrap())
                .unwrap();
        }
        let from = RecordCursor {
            segment: case["from"]["segment"].as_u64().unwrap(),
            record: case["from"]["record"].as_u64().unwrap(),
        };
        let page = d
            .core
            .read_journal(DEV_A, &ep, from, None)
            .unwrap_or_else(|e| panic!("{name} : lecture {e:?}"));
        let expect = &case["expect"];
        assert_eq!(page.status, expect["status"].as_str().unwrap(), "{name}");
        assert_eq!(
            page.next,
            RecordCursor {
                segment: expect["next"]["segment"].as_u64().unwrap(),
                record: expect["next"]["record"].as_u64().unwrap()
            },
            "{name}"
        );
        assert_eq!(
            page.records.len() as u64,
            expect["records"].as_u64().unwrap(),
            "{name}"
        );
    }
}

#[test]
fn y_tech_02_closed_schema() {
    let ep = epoch(1, DEV_A);
    let with = |closed: Value, head_segment: u64| -> Option<PublishedState> {
        let mut s = state(&ep, 4, head_segment, 2, Some(hlc(30, DEV_A)));
        s.as_object_mut()
            .unwrap()
            .insert("closed".to_owned(), closed);
        PublishedState::parse(&s.to_string())
    };
    // Absent et [] : liste vide ; texte canonique sans la clé.
    let absent =
        PublishedState::parse(&state(&ep, 4, 3, 2, Some(hlc(30, DEV_A))).to_string()).unwrap();
    assert!(absent.closed.is_empty());
    let empty = with(json!([]), 3).unwrap();
    assert!(empty.closed.is_empty());
    assert!(!empty.canonical_json().contains("closed"));
    // Valide : gardé, en dernière clé (même texte que publishedStateToJson).
    let valid = with(
        json!([{ "segment": 1, "records": 3 }, { "segment": 2, "records": 5 }]),
        3,
    )
    .unwrap();
    assert!(
        valid
            .canonical_json()
            .ends_with(r#""closed":[{"segment":1,"records":3},{"segment":2,"records":5}]}"#),
        "{}",
        valid.canonical_json()
    );
    // Refusés.
    for bad in [
        json!([{ "segment": 2, "records": 1 }, { "segment": 1, "records": 1 }]),
        json!([{ "segment": 1, "records": 1 }, { "segment": 1, "records": 2 }]),
        json!([{ "segment": 3, "records": 1 }]),
        json!([{ "segment": 0, "records": 1 }]),
        json!([{ "segment": 1, "records": 0 }]),
        json!([{ "segment": 1, "records": 1, "extra": 1 }]),
        json!("x"),
    ] {
        assert!(with(bad.clone(), 3).is_none(), "{bad}");
    }
    let many: Vec<Value> = (1..=MAX_STATE_CLOSED_SEGMENTS as u64 + 1)
        .map(|n| json!({ "segment": n, "records": 1 }))
        .collect();
    assert!(with(
        Value::Array(many.clone()),
        MAX_STATE_CLOSED_SEGMENTS as u64 + 2
    )
    .is_none());
    assert_eq!(
        with(
            Value::Array(many[1..].to_vec()),
            MAX_STATE_CLOSED_SEGMENTS as u64 + 2
        )
        .unwrap()
        .closed
        .len(),
        MAX_STATE_CLOSED_SEGMENTS
    );
}

#[test]
fn y_tech_02_closed_written_by_rust() {
    let (d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 2).unwrap();
    append(&d, &ep, 2, 20, 1).unwrap();
    // Omis par le moteur → complété depuis own.json ; différent → state-mismatch ; égal → accepté.
    d.core
        .write_state(14, state(&ep, 1, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    let closed: Vec<(u64, u64)> = published(&d)
        .closed
        .iter()
        .map(|c| (c.segment, c.records))
        .collect();
    assert_eq!(closed, vec![(1, 2)]);
    let mut wrong = state(&ep, 2, 2, 1, Some(hlc(20, DEV_A)));
    wrong
        .as_object_mut()
        .unwrap()
        .insert("closed".to_owned(), json!([{ "segment": 1, "records": 1 }]));
    assert_eq!(code(d.core.write_state(14, wrong)), SyncCode::StateMismatch);
    let mut same = state(&ep, 3, 2, 1, Some(hlc(20, DEV_A)));
    same.as_object_mut()
        .unwrap()
        .insert("closed".to_owned(), json!([{ "segment": 1, "records": 2 }]));
    d.core.write_state(14, same).unwrap();
    // Suppression d'un segment : entrée retirée ; nouvelle époque : liste vide.
    append(&d, &ep, 3, 30, 1).unwrap();
    d.core
        .delete_own(&[OwnFileRef {
            epoch: ep.clone(),
            kind: "j".to_owned(),
            n: Some(1),
        }])
        .unwrap();
    d.core
        .write_state(14, state(&ep, 4, 3, 1, Some(hlc(30, DEV_A))))
        .unwrap();
    let closed: Vec<(u64, u64)> = published(&d)
        .closed
        .iter()
        .map(|c| (c.segment, c.records))
        .collect();
    assert_eq!(closed, vec![(2, 1)]);
    let ep2 = epoch(2, DEV_A);
    d.core.write_state(14, state(&ep2, 5, 0, 0, None)).unwrap();
    assert!(published(&d).closed.is_empty());
}

#[test]
fn y_tech_02_closed_after_an_interrupted_append_counts_what_the_state_could_announce() {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 2).unwrap();
    // Ligne incomplète laissée par un arrêt : l'ajout suivant au même segment est refusé, le moteur ouvre j-2.
    let path = segment_path(&ep, 1);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    let mut bytes = fs.get(&parts).unwrap();
    bytes.extend_from_slice(b"AAAA");
    fs.put(&parts, &bytes);
    let request = AppendRequest {
        epoch: ep.clone(),
        segment: 1,
        expect_records: 2,
        sv: 14,
        max_hlc: hlc(20, DEV_A),
        records: vec!["{}".to_owned()],
    };
    assert_eq!(
        code(d.core.append_journal(&request)),
        SyncCode::SegmentMismatch
    );
    append(&d, &ep, 2, 20, 1).unwrap();
    d.core
        .write_state(14, state(&ep, 1, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    let closed: Vec<(u64, u64)> = published(&d)
        .closed
        .iter()
        .map(|c| (c.segment, c.records))
        .collect();
    assert_eq!(closed, vec![(1, 2)]);
    let page = d
        .core
        .read_journal(
            DEV_A,
            &ep,
            RecordCursor {
                segment: 0,
                record: 0,
            },
            None,
        )
        .unwrap();
    assert_eq!(
        (page.status, page.records.len()),
        ("complete", 3),
        "aucune attente sans fin sur la ligne incomplète"
    );
}

#[test]
fn y_tech_02_closed_cap_drops_the_oldest() {
    let (d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    let last = MAX_STATE_CLOSED_SEGMENTS as u64 + 2;
    for n in 1..=last {
        append(&d, &ep, n, 10 * n, 1).unwrap();
    }
    d.core
        .write_state(14, state(&ep, 1, last, 1, Some(hlc(10 * last, DEV_A))))
        .unwrap();
    let closed = published(&d).closed;
    assert_eq!(closed.len(), MAX_STATE_CLOSED_SEGMENTS);
    assert_eq!((closed[0].segment, closed[0].records), (2, 1));
}

#[test]
fn y_tech_02_closed_rebuilt_from_its_own_state_only() {
    let (mut d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 2).unwrap();
    append(&d, &ep, 2, 20, 1).unwrap();
    d.core
        .write_state(14, state(&ep, 1, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    // own.json perdu : entrée reprise de son propre état authentifié.
    std::fs::remove_file(d.base.path().join("sync").join("own.json")).unwrap();
    d.restart();
    d.core
        .write_state(14, state(&ep, 2, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    let closed: Vec<(u64, u64)> = published(&d)
        .closed
        .iter()
        .map(|c| (c.segment, c.records))
        .collect();
    assert_eq!(closed, vec![(1, 2)]);
    // Un accusé authentifié sur soi dépasse l'entrée dans ce segment : écartée à la reconstruction.
    let b = Device::new(spartiate_lib_backend(&fs));
    b.core
        .choose_folder(std::path::Path::new(crate::sync_support::FOLDER))
        .unwrap();
    let account = spartiate_lib::sync::service::SYNC_KEY_ACCOUNT;
    use spartiate_lib::vault::SecretVault;
    b.vault
        .set(account, &d.vault.get(account).unwrap().unwrap())
        .unwrap();
    b.core.bind_device(DEV_B).unwrap();
    let mut bs = state(&ep, 1, 0, 0, None);
    bs["deviceId"] = json!(DEV_B);
    bs["head"]["stateSeq"] = json!(1);
    bs["lastSyncHlc"] = json!(hlc(1_000, DEV_B));
    bs["acks"] = json!({ DEV_A: { "epoch": ep, "segment": 1, "record": 3, "hlc": hlc(10, DEV_A), "stateSeq": 2 } });
    b.core.write_state(14, bs).unwrap();
    std::fs::remove_file(d.base.path().join("sync").join("own.json")).unwrap();
    d.restart();
    d.core
        .write_state(14, state(&ep, 3, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    assert!(
        published(&d).closed.is_empty(),
        "entrée dépassée par l'accusé de B : écartée"
    );
    // État absent et own.json perdu : aucune entrée (règle d'avant), jamais inventée ; tête reconstruite des fichiers, sans hlc.
    fs.remove(&["devices", DEV_B, "state.spx"]);
    fs.remove(&["devices", DEV_A, "state.spx"]);
    std::fs::remove_file(d.base.path().join("sync").join("own.json")).unwrap();
    d.restart();
    d.core.write_state(14, state(&ep, 4, 2, 1, None)).unwrap();
    assert!(published(&d).closed.is_empty());
}

fn spartiate_lib_backend(
    fs: &std::sync::Arc<MemFs>,
) -> std::sync::Arc<crate::sync_support::FakeBackend> {
    crate::sync_support::FakeBackend::with(
        crate::sync_support::FOLDER,
        spartiate_lib::sync::folder::FolderKind::Icloud,
        fs.clone(),
    )
}

/// DATA-0295 (réserve 4 de la relecture sync-icloud, C-155) : `writeAtomic` a remplacé `state.spx` (numéro N sur le disque), puis le fsync du
/// dossier échoue et l'appel rend `Io` : Rust ne retient pas N (`own.json` reste à N - 1). Émulé ici par `own.json` remis à N - 1 (même
/// état que Rust après `Io`, le faux dossier en mémoire n'a pas d'écriture « faite puis en échec »). Au cycle suivant, le moteur propose
/// N + 1 (maximum de son numéro local et de l'état relu sur le disque, `engine.ts`) : accepté, publié, relu sans rejet pour rejeu.
#[test]
fn data0295_c155_a_state_written_then_io_is_followed_by_n_plus_1_without_replay_refusal() {
    let (mut d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    d.core.write_state(14, state(&ep, 1, 0, 0, None)).unwrap();
    assert_eq!(published(&d).state_seq, 1);
    let path = d.base.path().join("sync").join("own.json");
    let mut own: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert_eq!(own["stateSeq"], json!(1));
    own["stateSeq"] = json!(0);
    std::fs::write(&path, serde_json::to_vec(&own).unwrap()).unwrap();
    d.restart();
    // L'état N est toujours relu tel quel (accepté, pas « rejoué »).
    assert_eq!(published(&d).state_seq, 1);
    d.core.write_state(14, state(&ep, 2, 0, 0, None)).unwrap();
    let scan = d.core.scan(&[]).unwrap();
    let mine = scan.devices.iter().find(|s| s.device_id == DEV_A).unwrap();
    assert_eq!(mine.state_status, "ok");
    assert_eq!(mine.state.as_ref().unwrap().state_seq, 2);
}

/// SYNC-0321 (ADR 0011 avenant 42, règle 2) : segment de tête relu plus court que son nombre annoncé (lignes perdues après coup).
fn shrink_scenario(tail: &[u8]) -> (Device, std::sync::Arc<MemFs>, String) {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 3).unwrap();
    let path = segment_path(&ep, 1);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    let bytes = fs.get(&parts).unwrap();
    // En-tête et premier enregistrement gardés ; les deux suivants perdus (version plus courte livrée par iCloud).
    let header_end = bytes.iter().position(|&b| b == b'\n').unwrap() + 1;
    let first_end = header_end
        + bytes[header_end..]
            .iter()
            .position(|&b| b == b'\n')
            .unwrap()
        + 1;
    let mut shorter = bytes[..first_end].to_vec();
    shorter.extend_from_slice(tail);
    fs.put(&parts, &shorter);
    (d, fs, ep)
}

fn rotate_after_shrink(d: &Device, ep: &str) -> spartiate_lib::sync::store::AppendResult {
    let request = AppendRequest {
        epoch: ep.to_owned(),
        segment: 1,
        expect_records: 3,
        sv: 14,
        max_hlc: hlc(20, DEV_A),
        records: vec!["{}".to_owned()],
    };
    assert_eq!(
        code(d.core.append_journal(&request)),
        SyncCode::SegmentMismatch
    );
    append(d, ep, 2, 20, 1).unwrap()
}

#[test]
fn append_reports_shrunk_segment_and_keeps_announced_close() {
    let (d, _fs, ep) = shrink_scenario(b"");
    let result = rotate_after_shrink(&d, &ep);
    assert_eq!(
        result.shrunk,
        Some(spartiate_lib::sync::store::ShrunkSegment {
            segment: 1,
            announced: 3,
            lines: 1
        })
    );
    // Forme remise à la WebView (`AppendResult.shrunk`, lue par publisher.ts).
    assert_eq!(
        serde_json::to_value(&result).unwrap()["shrunk"],
        json!({ "segment": 1, "announced": 3, "lines": 1 })
    );
    d.core
        .write_state(14, state(&ep, 1, 2, 1, Some(hlc(20, DEV_A))))
        .unwrap();
    let closed: Vec<(u64, u64)> = published(&d)
        .closed
        .iter()
        .map(|c| (c.segment, c.records))
        .collect();
    // Le nombre annoncé reste la clôture : un lecteur resté sous la perte attend (puis se comble par l'instantané), jamais un saut muet.
    assert_eq!(closed, vec![(1, 3)]);
    let page = d
        .core
        .read_journal(
            DEV_A,
            &ep,
            RecordCursor {
                segment: 0,
                record: 0,
            },
            None,
        )
        .unwrap();
    assert_eq!(
        (page.status, page.wait, page.records.len(), page.next),
        (
            "cloud-pending",
            Some("short"),
            1,
            RecordCursor {
                segment: 1,
                record: 1
            }
        )
    );
}

#[test]
fn append_reports_shrunk_segment_with_a_nul_tail() {
    let (d, _fs, ep) = shrink_scenario(&[0u8; 4096]);
    let result = rotate_after_shrink(&d, &ep);
    assert_eq!(
        result.shrunk.map(|s| (s.segment, s.announced, s.lines)),
        Some((1, 3, 1))
    );
    let json = serde_json::to_value(&result).unwrap();
    assert_eq!(
        json["shrunk"],
        json!({ "segment": 1, "announced": 3, "lines": 1 })
    );
}

/// SYNC-0321 (relecture sync-icloud, point 2) : relecture du segment clos impossible (dans le nuage) : rien de conclu, mais jamais en
/// silence (`segment-reread-failed`, segment et raison, sans contenu) ; la rotation n'est pas bloquée.
#[test]
fn append_logs_an_impossible_reread_of_the_closed_segment_and_still_rotates() {
    let (d, fs, ep) = shrink_scenario(b"");
    let path = segment_path(&ep, 1);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    fs.set_availability(&parts, Availability::Cloud);
    let capture = spartiate_lib::sync::log::capture();
    let result = append(&d, &ep, 2, 20, 1).unwrap();
    assert_eq!(result.shrunk, None);
    assert_eq!(result.head.segment, 2);
    let lines = capture.lines();
    assert!(
        lines
            .iter()
            .any(|l| l == "sync:segment-reread-failed 1:cloud-pending"),
        "{lines:?}"
    );
    assert!(!lines.iter().any(|l| l.contains(".spj")), "{lines:?}");
}

#[test]
fn append_without_loss_reports_nothing_shrunk() {
    let (d, _fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 2).unwrap();
    let result = append(&d, &ep, 2, 20, 1).unwrap();
    assert_eq!(result.shrunk, None);
    assert!(serde_json::to_value(&result)
        .unwrap()
        .get("shrunk")
        .is_none());
}

#[test]
fn read_journal_names_the_reason_of_an_unreadable_line() {
    let (d, fs) = device();
    d.setup(DEV_A);
    let ep = epoch(1, DEV_A);
    append(&d, &ep, 1, 10, 3).unwrap();
    let path = segment_path(&ep, 1);
    let parts: Vec<&str> = path.iter().map(String::as_str).collect();
    let mut bytes = fs.get(&parts).unwrap();
    let header_end = bytes.iter().position(|&b| b == b'\n').unwrap() + 1;
    let second = header_end
        + bytes[header_end..]
            .iter()
            .position(|&b| b == b'\n')
            .unwrap()
        + 1;
    // Un caractère hors de l'alphabet base64url au milieu du deuxième enregistrement : cadrage refusé.
    bytes[second + 40] = b'!';
    fs.put(&parts, &bytes);
    d.core
        .write_state(14, state(&ep, 1, 1, 3, Some(hlc(10, DEV_A))))
        .unwrap();
    let page = d
        .core
        .read_journal(
            DEV_A,
            &ep,
            RecordCursor {
                segment: 0,
                record: 0,
            },
            None,
        )
        .unwrap();
    assert_eq!(
        (page.status, page.wait, page.records.len(), page.next),
        (
            "truncated",
            Some("frame"),
            1,
            RecordCursor {
                segment: 1,
                record: 1
            }
        )
    );
}
