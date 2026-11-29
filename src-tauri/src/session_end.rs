//! C-146 : fermeture de session Windows (arrêt, redémarrage, déconnexion).
//!
//! `tao` répond à `WM_ENDSESSION` par `loop_destroyed()` puis `std::process::exit(0)` immédiat : ni dernier cycle de synchro, ni écritures en
//! cours terminées par le front. Ce `exit` est dans la procédure de la fenêtre cachée « Tao Thread Event Target », pas dans celle de la
//! fenêtre principale ; Windows envoie `WM_ENDSESSION` à chaque fenêtre de premier niveau dans un ordre non garanti. Un crochet sur la
//! fenêtre principale ne peut donc pas compter passer avant ce `exit` à `WM_ENDSESSION`. En revanche **toutes** les `WM_QUERYENDSESSION`
//! précèdent le premier `WM_ENDSESSION` : le crochet demande donc la vidange ET l'attend (au plus `SESSION_END_GRACE`, messages pompés, la
//! confirmation de la WebView arrive par la boucle de messages) dès `WM_QUERYENDSESSION`. `WM_ENDSESSION` ne sert qu'au journal ; faux, il
//! libère la porte de sortie si cette vidange la tenait. Windows ne laisse que quelques secondes : durée bornée, jamais d'attente sans fin.
//!
//! La logique (messages, attente bornée, porte libérée) est pure et testée ; le crochet natif (`native`) ne se prouve que sur un vrai Windows
//! (constat d'Ali, `docs/constats-ali.md` § 0.30.6).

use crate::desktop::QuitGate;
use std::sync::mpsc::{Receiver, TryRecvError};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// `WM_QUERYENDSESSION` : la session va peut-être se fermer.
pub const WM_QUERYENDSESSION: u32 = 0x0011;
/// `WM_ENDSESSION` : `wParam` vrai = la session se ferme, faux = fermeture annulée.
pub const WM_ENDSESSION: u32 = 0x0016;
/// Attente maximale de la vidange du front (Windows ne laisse que quelques secondes).
pub const SESSION_END_GRACE: Duration = Duration::from_secs(3);

/// Message de session reconnu.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionMessage {
    /// Requête de fermeture de session.
    Query,
    /// La session se ferme.
    End,
    /// La fermeture est annulée.
    Cancel,
    /// Autre message : rien à faire.
    Ignore,
}

/// Classe un message de fenêtre.
pub fn classify(msg: u32, wparam: usize) -> SessionMessage {
    match msg {
        WM_QUERYENDSESSION => SessionMessage::Query,
        WM_ENDSESSION if wparam != 0 => SessionMessage::End,
        WM_ENDSESSION => SessionMessage::Cancel,
        _ => SessionMessage::Ignore,
    }
}

/// Ce que fait le crochet d'un message.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionAction {
    /// Vidange demandée ET attendue (bornée) tout de suite.
    FlushAndWait,
    /// Journal seulement.
    Log,
    /// Libérer la porte de sortie si cette vidange la tient.
    Release,
    /// Rien.
    Nothing,
}

/// Action du crochet pour un message : l'attente a lieu à la requête (toutes précèdent le premier `WM_ENDSESSION`, où `tao` sort).
pub fn plan(msg: u32, wparam: usize) -> SessionAction {
    match classify(msg, wparam) {
        SessionMessage::Query => SessionAction::FlushAndWait,
        SessionMessage::End => SessionAction::Log,
        SessionMessage::Cancel => SessionAction::Release,
        SessionMessage::Ignore => SessionAction::Nothing,
    }
}

/// Vidange du front demandée par une fermeture de session.
#[derive(Default)]
pub struct SessionFlush {
    state: Mutex<FlushState>,
}

#[derive(Default)]
struct FlushState {
    /// Récepteur de la confirmation tant que la vidange est attendue.
    pending: Option<Receiver<()>>,
    /// Cette vidange a pris la porte de sortie (elle seule peut la libérer).
    owns_gate: bool,
}

impl SessionFlush {
    fn lock(&self) -> std::sync::MutexGuard<'_, FlushState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Demande la vidange une seule fois. Vrai si elle est en cours (demandée ici, ou déjà demandée) ; faux si l'événement n'a pas pu partir.
    pub fn begin(&self, gate: &QuitGate, emit: &dyn Fn() -> bool) -> bool {
        let mut state = self.lock();
        if state.pending.is_some() {
            return true;
        }
        // Une sortie par « Quitter » est déjà en cours : sa vidange est celle du front, rien à redemander.
        let Some(receiver) = gate.begin_once() else {
            return true;
        };
        if !emit() {
            gate.confirm();
            return false;
        }
        state.pending = Some(receiver);
        state.owns_gate = true;
        true
    }

    /// Attend la confirmation du front au plus `grace`, en appelant `pump` entre deux essais (messages de la fenêtre). Vrai si la vidange
    /// est confirmée à temps.
    pub fn finish(
        &self,
        gate: &QuitGate,
        emit: &dyn Fn() -> bool,
        grace: Duration,
        pump: &dyn Fn(),
    ) -> bool {
        let started = self.begin(gate, emit);
        let deadline = Instant::now() + grace;
        let mut confirmed = false;
        while started && Instant::now() < deadline {
            let received = self.lock().pending.as_ref().map(Receiver::try_recv);
            if matches!(received, Some(Ok(()) | Err(TryRecvError::Disconnected))) {
                confirmed = true;
                break;
            }
            pump();
            std::thread::sleep(Duration::from_millis(10));
        }
        self.lock().pending = None;
        confirmed
    }

    /// La fermeture de session est annulée : la porte de sortie n'est libérée QUE si cette vidange la tenait (une sortie par « Quitter » en
    /// cours n'est jamais coupée).
    pub fn cancel(&self, gate: &QuitGate) {
        let mut state = self.lock();
        state.pending = None;
        if std::mem::take(&mut state.owns_gate) {
            gate.confirm();
        }
    }

    /// La session se ferme pour de bon : la porte reste prise (le processus s'arrête), seul l'état local est remis à zéro.
    pub fn ended(&self) {
        let mut state = self.lock();
        state.pending = None;
        state.owns_gate = false;
    }
}

/// Crochet de la fenêtre principale (Windows seulement).
#[cfg(windows)]
pub mod native {
    use super::{plan, SessionAction, SessionFlush, SESSION_END_GRACE};
    use crate::desktop::{QuitGate, MAIN_WINDOW, QUITTING_EVENT};
    use std::sync::atomic::{AtomicIsize, Ordering};
    use std::sync::{LazyLock, OnceLock};
    use tauri::{AppHandle, Emitter, Manager};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, DispatchMessageW, GetWindowLongPtrW, PeekMessageW, SetWindowLongPtrW,
        TranslateMessage, GWLP_WNDPROC, MSG, PM_REMOVE, WNDPROC,
    };

    static APP: OnceLock<AppHandle> = OnceLock::new();
    static ORIGINAL: AtomicIsize = AtomicIsize::new(0);
    static FLUSH: LazyLock<SessionFlush> = LazyLock::new(SessionFlush::default);

    fn pump_messages() {
        let mut msg = MSG::default();
        // SAFETY : file de messages du fil courant (celui de la fenêtre) ; `msg` vit pendant l'appel.
        unsafe {
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
    }

    unsafe extern "system" fn session_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if let Some(app) = APP.get() {
            if let Some(gate) = app.try_state::<QuitGate>() {
                let emit = || app.emit_to(MAIN_WINDOW, QUITTING_EVENT, ()).is_ok();
                match plan(msg, wparam.0) {
                    SessionAction::FlushAndWait => {
                        // Avant le premier `WM_ENDSESSION` (où `tao` sort) : l'attente est ici.
                        let done = FLUSH.finish(&gate, &emit, SESSION_END_GRACE, &pump_messages);
                        crate::applog::write(
                            "window",
                            if done {
                                "session-end-flushed"
                            } else {
                                "session-end-timeout"
                            },
                        );
                    }
                    SessionAction::Log => {
                        FLUSH.ended();
                        crate::applog::write("window", "session-end");
                    }
                    SessionAction::Release => FLUSH.cancel(&gate),
                    SessionAction::Nothing => {}
                }
            }
        }
        // SAFETY : `ORIGINAL` est la procédure de `tao`, enregistrée avant la pose du crochet.
        let original: WNDPROC = unsafe { std::mem::transmute(ORIGINAL.load(Ordering::SeqCst)) };
        unsafe { CallWindowProcW(original, hwnd, msg, wparam, lparam) }
    }

    /// Pose le crochet sur la fenêtre principale ; faux (journalisé `session-hook-failed`) s'il n'a pas pu l'être.
    pub fn install(app: &AppHandle) -> bool {
        let installed = (|| {
            let hwnd = app.get_webview_window(MAIN_WINDOW)?.hwnd().ok()?;
            APP.set(app.clone()).ok()?;
            let hwnd = HWND(hwnd.0);
            // SAFETY : fenêtre du processus ; l'ancienne procédure est lue et enregistrée AVANT la pose du crochet (aucun message ne peut
            // arriver au crochet avec `ORIGINAL` vide), puis rappelée par lui.
            let previous = unsafe { GetWindowLongPtrW(hwnd, GWLP_WNDPROC) };
            if previous == 0 {
                return None;
            }
            ORIGINAL.store(previous, Ordering::SeqCst);
            // SAFETY : procédure `extern "system"` de durée 'static.
            let set = unsafe {
                SetWindowLongPtrW(
                    hwnd,
                    GWLP_WNDPROC,
                    session_proc as *const () as usize as isize,
                )
            };
            (set != 0).then_some(())
        })();
        if installed.is_none() {
            crate::applog::write("window", "session-hook-failed");
        }
        installed.is_some()
    }
}
