//! DATA-0311b (C-148) : classement des erreurs d'E/S de la synchro en événements de nom fixe (0.2.4 point 2, 0.2.5), jamais un chemin
//! ni un message. Ces tests vivaient dans des modules `#[cfg(test)]` de la bibliothèque, jamais compilés (`test = false`, Cargo.toml) ;
//! les voici exécutés.

use spartiate_lib::sync::files::{io_event_for_error, io_event_for_status};

#[test]
fn statuts_nt_connus() {
    assert_eq!(
        io_event_for_status(0xC000_0043_u32 as i32),
        "io-sharing-violation"
    );
    assert_eq!(
        io_event_for_status(0xC000_0022_u32 as i32),
        "io-access-denied"
    );
    assert_eq!(
        io_event_for_status(0xC000_0056_u32 as i32),
        "io-delete-pending"
    );
    assert_eq!(io_event_for_status(0xC000_0001_u32 as i32), "io-other");
    assert_eq!(io_event_for_status(0), "io-other");
}

#[test]
fn erreurs_std_par_genre() {
    let denied = std::io::Error::from(std::io::ErrorKind::PermissionDenied);
    assert_eq!(io_event_for_error(&denied), "io-access-denied");
    let other = std::io::Error::from(std::io::ErrorKind::InvalidData);
    assert_eq!(io_event_for_error(&other), "io-other");
}

#[cfg(windows)]
#[test]
fn codes_windows_bruts() {
    assert_eq!(
        io_event_for_error(&std::io::Error::from_raw_os_error(32)),
        "io-sharing-violation"
    );
    assert_eq!(
        io_event_for_error(&std::io::Error::from_raw_os_error(5)),
        "io-access-denied"
    );
    assert_eq!(
        io_event_for_error(&std::io::Error::from_raw_os_error(303)),
        "io-delete-pending"
    );
}

/// Erreurs converties par `cloud_windows` : une E/S ordinaire porte un événement selon sa cause, une erreur cloud reconnue garde sa
/// catégorie sans événement d'E/S. La capture reçoit les événements de tous les fils : un seul test pour les trois cas.
#[cfg(windows)]
#[test]
fn cloud_windows_signale_la_cause_des_erreurs_d_e_s() {
    use spartiate_lib::sync::cloud_windows::{io_error, win_io};
    use spartiate_lib::sync::files::FsError;
    use spartiate_lib::sync::log;

    let capture = log::capture();
    assert_eq!(
        io_error(&std::io::Error::from_raw_os_error(32)),
        FsError::Io
    );
    assert_eq!(io_error(&std::io::Error::from_raw_os_error(5)), FsError::Io);
    let locked = windows::core::Error::from_hresult(windows::core::HRESULT(0x8007_0020_u32 as i32));
    assert_eq!(win_io(&locked), FsError::Io);
    let other = windows::core::Error::from_hresult(windows::core::HRESULT(0x8000_4005_u32 as i32));
    assert_eq!(win_io(&other), FsError::Io);
    assert_eq!(
        io_error(&std::io::Error::from_raw_os_error(121)),
        FsError::CloudPending
    );
    let lines = capture.lines();
    for event in [
        "sync:io-sharing-violation",
        "sync:io-access-denied",
        "sync:io-other",
    ] {
        assert!(
            lines.iter().any(|l| l.starts_with(event)),
            "{event} {lines:?}"
        );
    }
}
