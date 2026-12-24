//! 전역 단축키: 게임 중에 줍줍 창을 앞으로 가져오고 검색창에 포커스 (화면에는 EVENT 로 알림).
//! 키는 D2R 이 쓰지 않는 두 수식키 조합. 다른 프로그램이 먼저 쓰고 있으면 단축키 없이 실행된다.

use std::sync::OnceLock;
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// 단축키 (화면 표시도 이 글자)
pub const KEYS: &str = "Ctrl+Alt+J";
/// 단축키를 누르면 창에 보내는 이벤트 (화면은 감정 탭 + 검색창 포커스)
pub const EVENT: &str = "focus-search";

/// 등록에 성공했을 때만 Some — 화면은 이 값이 있을 때만 단축키를 안내한다
static REGISTERED: OnceLock<Option<&'static str>> = OnceLock::new();

fn shortcut() -> Shortcut {
  KEYS.parse().expect("단축키 글자")
}

/// 앱 시작 때 등록. 실패해도 앱은 그대로 (단축키만 없음)
pub fn register<R: Runtime>(app: &AppHandle<R>) {
  let result = app.global_shortcut().on_shortcut(shortcut(), |app, _, event| {
    if event.state() == ShortcutState::Pressed {
      summon(app);
    }
  });
  if let Err(e) = &result {
    eprintln!("전역 단축키 {KEYS} 등록 실패: {e}");
  }
  let _ = REGISTERED.set(result.is_ok().then_some(KEYS));
}

/// 등록된 단축키 (없으면 None)
pub fn registered() -> Option<&'static str> {
  REGISTERED.get().copied().flatten()
}

fn summon<R: Runtime>(app: &AppHandle<R>) {
  let Some(window) = app.get_webview_window("main") else { return };
  let _ = window.unminimize();
  let _ = window.show();
  let _ = window.set_focus();
  let _ = window.emit(EVENT, ());
}

#[cfg(test)]
mod tests {
  use super::*;
  use tauri_plugin_global_shortcut::{Code, Modifiers};

  #[test]
  fn keys_parse_to_ctrl_alt_j() {
    assert_eq!(shortcut(), Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyJ));
  }
}
