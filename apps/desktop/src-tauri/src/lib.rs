//! 줍줍 데스크톱 셸. 화면·판정·규칙은 모두 프런트(TS)에 번들되고, 여기서는 창과 업데이트 설치, 바깥 링크 열기(opener), 창 불러오는 전역 단축키, 게임 파일 받기·저장만 맡는다.

use tauri::{AppHandle, ipc::Channel};

mod game_files;
mod shortcut;
#[cfg(windows)]
mod update;

/// 창을 불러오는 전역 단축키 (등록하지 못했으면 null)
#[tauri::command]
fn summon_shortcut() -> Option<&'static str> {
  shortcut::registered()
}

/// 이 빌드가 스스로 업데이트할 수 있는지
#[tauri::command]
fn update_ready(app: AppHandle) -> bool {
  #[cfg(windows)]
  return update::ready(&app);
  #[cfg(not(windows))]
  {
    let _ = app;
    false
  }
}

#[tauri::command]
async fn install_update(app: AppHandle, on_progress: Channel<f64>) -> Result<(), String> {
  #[cfg(windows)]
  return update::install(app, on_progress).await;
  #[cfg(not(windows))]
  {
    let _ = (app, on_progress);
    Err("이 운영체제에서는 업데이트를 지원하지 않습니다".into())
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let context = tauri::generate_context!();
  let builder = tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_global_shortcut::Builder::new().build())
    .setup(|app| {
      shortcut::register(app.handle());
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      update_ready,
      install_update,
      summon_shortcut,
      game_files::game_files_fetch,
      game_files::game_files_read_cache,
      game_files::game_files_write_cache,
      game_files::game_files_output,
      game_files::game_files_clear,
      game_files::game_files_append,
      game_files::game_files_save,
      game_files::game_files_reveal,
    ]);
  #[cfg(windows)]
  let builder = if update::configured(context.config()) {
    builder.plugin(tauri_plugin_updater::Builder::new().build())
  } else {
    builder
  };
  builder.run(context).expect("error while building tauri application");
}
