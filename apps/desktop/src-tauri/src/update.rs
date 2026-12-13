//! 업데이트 받기·서명 검증·설치 (Windows 전용 — Mac 은 릴리스 빌드를 안 해서 대상이 아님).
//! 새 버전이 있는지·알릴지는 프런트의 공통 로직(@jupjup/core update)이 정하고, 여기서는 사용자가 누른 뒤의 설치만 한다.

use tauri::{AppHandle, ipc::Channel};
use tauri_plugin_updater::UpdaterExt;

/// 업데이트 저장소 설정은 프런트와 같은 파일 한 곳
const SOURCE: &str = include_str!("../../../../packages/core/src/update/source.json");

fn repository() -> Option<String> {
  let source: serde_json::Value = serde_json::from_str(SOURCE).ok()?;
  source["repository"].as_str().filter(|r| !r.is_empty()).map(String::from)
}

/// 공개 키(tauri.conf 의 plugins.updater)가 설정된 빌드인지. 없으면 플러그인을 등록하지 않는다 (등록하면 시작할 때 오류)
pub fn configured(config: &tauri::Config) -> bool {
  config.plugins.0.contains_key("updater")
}

pub fn ready(app: &AppHandle) -> bool {
  repository().is_some() && configured(app.config())
}

/// 받은 비율(0~1)을 알리며 받아서 설치한다. 설치가 시작되면 이 프로세스는 끝나고, 설치 프로그램이 앱을 다시 연다
pub async fn install(app: AppHandle, on_progress: Channel<f64>) -> Result<(), String> {
  if !ready(&app) {
    return Err("업데이트가 설정되지 않은 빌드입니다".into());
  }
  let repository = repository().unwrap_or_default();
  let endpoint = format!("https://github.com/{repository}/releases/latest/download/latest.json");
  let endpoint = endpoint.parse().map_err(|e| format!("업데이트 주소 오류: {e}"))?;
  let run = async {
    let updater = app.updater_builder().endpoints(vec![endpoint])?.build()?;
    let Some(update) = updater.check().await? else { return Ok(false) };
    let mut received = 0u64;
    update
      .download_and_install(
        |chunk, total| {
          received += chunk as u64;
          if let Some(total) = total.filter(|t| *t > 0) {
            let _ = on_progress.send(received as f64 / total as f64);
          }
        },
        || {},
      )
      .await?;
    Ok::<_, tauri_plugin_updater::Error>(true)
  };
  match run.await {
    Ok(true) => Ok(()),
    Ok(false) => Err("설치할 새 버전을 찾지 못했습니다".into()),
    Err(e) => Err(e.to_string()),
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn reads_the_shared_repository_setting() {
    let source: serde_json::Value = serde_json::from_str(SOURCE).unwrap();
    let value = source["repository"].as_str().expect("source.json 의 repository 는 글자");
    assert_eq!(repository().is_some(), !value.is_empty());
  }
}
