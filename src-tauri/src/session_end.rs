//! C-146 (stub rouge).

use crate::desktop::QuitGate;
use std::sync::Mutex;
use std::time::Duration;

pub const WM_QUERYENDSESSION: u32 = 0x0011;
pub const WM_ENDSESSION: u32 = 0x0016;
pub const SESSION_END_GRACE: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionMessage {
    Query,
    End,
    Cancel,
    Ignore,
}

pub fn classify(_msg: u32, _wparam: usize) -> SessionMessage {
    SessionMessage::Ignore
}

#[derive(Default)]
pub struct SessionFlush {
    pending: Mutex<Option<std::sync::mpsc::Receiver<()>>>,
}

impl SessionFlush {
    pub fn begin(&self, _gate: &QuitGate, _emit: &dyn Fn() -> bool) -> bool {
        false
    }
    pub fn finish(
        &self,
        _gate: &QuitGate,
        _emit: &dyn Fn() -> bool,
        _grace: Duration,
        _pump: &dyn Fn(),
    ) -> bool {
        false
    }
    pub fn cancel(&self, _gate: &QuitGate) {}
}
