//! 줍줍 데스크톱 셸. 화면·판정·규칙은 모두 프런트(TS)에 번들되고, 여기서는 창만 띄운다.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
