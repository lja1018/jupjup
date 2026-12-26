//! 게임 파일 화면의 받기·저장 (형식 해석과 화면은 프런트의 @jupjup/casc·ui-core).
//! 블리자드 배포 서버가 CORS 를 허용하지 않아 받기를 여기서 한다. 받을 수 있는 주소와 쓸 수 있는 폴더는 여기서 정한다.

use std::{
  fs::{self, OpenOptions},
  io::Write,
  path::{Component, Path, PathBuf},
  process::Command,
  sync::OnceLock,
  time::Duration,
};
use tauri::{
  AppHandle, Manager,
  ipc::{InvokeBody, Request, Response},
};
use tauri_plugin_opener::OpenerExt;

/// casc/src/game-files.ts 의 VERSIONS_URL·CDN_HOSTS 와 같다
const VERSIONS_URL: &str = "https://us.version.battle.net/v2/products/osi/versions";
const CDN_PREFIXES: [&str; 2] = ["https://level3.ssl.blizzard.com/tpr/osi/", "https://us.cdn.blizzard.com/tpr/osi/"];
/// 이만큼 아무것도 오지 않으면 연결이 멈춘 것으로 본다
const STALL: Duration = Duration::from_secs(30);

fn text(e: impl std::fmt::Display) -> String {
  e.to_string()
}

fn allowed(url: &str) -> bool {
  let plain = |rest: &str| !rest.is_empty() && !rest.contains("..") && rest.bytes().all(|c| c.is_ascii_alphanumeric() || b"/.".contains(&c));
  url == VERSIONS_URL || CDN_PREFIXES.iter().any(|p| url.strip_prefix(p).is_some_and(plain))
}

fn client() -> Result<&'static reqwest::Client, String> {
  static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
  if let Some(c) = CLIENT.get() {
    return Ok(c);
  }
  // 허용한 서버 밖으로 넘어가지 않게 리다이렉트는 따르지 않는다
  let built = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(STALL).read_timeout(STALL).build().map_err(text)?;
  Ok(CLIENT.get_or_init(|| built))
}

/// range = [시작, 끝) 바이트
#[tauri::command]
pub async fn game_files_fetch(url: String, range: Option<(u64, u64)>) -> Result<Response, String> {
  if !allowed(&url) {
    return Err("받을 수 없는 주소입니다".into());
  }
  let mut request = client()?.get(&url);
  if let Some((from, to)) = range {
    request = request.header("range", format!("bytes={from}-{}", to.saturating_sub(1)));
  }
  let response = request.send().await.map_err(text)?;
  if response.status().as_u16() != if range.is_some() { 206 } else { 200 } {
    return Err(format!("내려받기 실패 (HTTP {})", response.status().as_u16()));
  }
  Ok(Response::new(response.bytes().await.map_err(text)?.to_vec()))
}

fn cache_file(app: &AppHandle) -> Result<PathBuf, String> {
  Ok(app.path().app_cache_dir().map_err(text)?.join("game-files.bin"))
}

/// 다 받을 때까지 두는 곳
fn work_dir(app: &AppHandle) -> Result<PathBuf, String> {
  Ok(app.path().app_cache_dir().map_err(text)?.join("game-files-extract"))
}

/// 꺼낸 것을 저장하는 곳: 내려받기/jupjup (Raycast 의 기본과 같다)
fn output_dir(app: &AppHandle) -> Result<PathBuf, String> {
  Ok(app.path().download_dir().map_err(text)?.join("jupjup"))
}

/// base 안의 상대 경로만
fn inside(base: &Path, path: &str) -> Result<PathBuf, String> {
  let relative = Path::new(path);
  let ok = !path.is_empty() && !path.contains([':', '\\']) && relative.components().all(|c| matches!(c, Component::Normal(_)));
  if ok { Ok(base.join(relative)) } else { Err(format!("저장할 수 없는 파일 이름입니다: {path}")) }
}

fn create_parent(path: &Path) -> Result<(), String> {
  path.parent().map_or(Ok(()), fs::create_dir_all).map_err(text)
}

fn body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
  match request.body() {
    InvokeBody::Raw(data) => Ok(data),
    InvokeBody::Json(_) => Err("데이터가 아닙니다".into()),
  }
}

/// 없으면 빈 데이터
#[tauri::command(async)]
pub fn game_files_read_cache(app: AppHandle) -> Result<Response, String> {
  Ok(Response::new(fs::read(cache_file(&app)?).unwrap_or_default()))
}

#[tauri::command(async)]
pub fn game_files_write_cache(app: AppHandle, request: Request<'_>) -> Result<(), String> {
  let path = cache_file(&app)?;
  let temp = path.with_extension("part");
  create_parent(&path)?;
  fs::write(&temp, body(&request)?).map_err(text)?;
  fs::rename(temp, path).map_err(text)
}

/// 저장할 폴더 (화면의 확인 문구에 쓴다)
#[tauri::command]
pub fn game_files_output(app: AppHandle) -> Result<String, String> {
  Ok(output_dir(&app)?.display().to_string())
}

/// 받는 폴더 비우기 (시작할 때와 끝났을 때)
#[tauri::command(async)]
pub fn game_files_clear(app: AppHandle) -> Result<(), String> {
  let dir = work_dir(&app)?;
  if dir.exists() { fs::remove_dir_all(dir).map_err(text) } else { Ok(()) }
}

/// 받은 조각을 파일 끝에 이어 쓴다. 경로는 머리말 path
#[tauri::command(async)]
pub fn game_files_append(app: AppHandle, request: Request<'_>) -> Result<(), String> {
  let path = request.headers().get("path").and_then(|v| v.to_str().ok()).ok_or("경로가 없습니다")?;
  let target = inside(&work_dir(&app)?, path)?;
  create_parent(&target)?;
  let mut file = OpenOptions::new().create(true).append(true).open(target).map_err(text)?;
  file.write_all(body(&request)?).map_err(text)
}

/// 다 받은 것을 저장한다. name 이 .zip 이면 전부 묶고, 아니면 받은 파일 하나를 그대로 옮긴다
#[tauri::command(async)]
pub fn game_files_save(app: AppHandle, name: String, zip: bool) -> Result<String, String> {
  let work = work_dir(&app)?;
  let target = inside(&output_dir(&app)?, &name)?;
  create_parent(&target)?;
  let mut part = target.clone().into_os_string();
  part.push(".part");
  let part = PathBuf::from(part);
  let made = if zip { zip_folder(&work, &part) } else { fs::copy(inside(&work, &name)?, &part).map(|_| ()).map_err(text) };
  if let Err(e) = made.and_then(|()| fs::rename(&part, &target).map_err(text)) {
    let _ = fs::remove_file(&part);
    return Err(e);
  }
  Ok(target.display().to_string())
}

#[tauri::command]
pub fn game_files_reveal(app: AppHandle, name: String) -> Result<(), String> {
  app.opener().reveal_item_in_dir(inside(&output_dir(&app)?, &name)?).map_err(text)
}

/// macOS·Windows 기본 tar(bsdtar)로 묶는다 (Raycast 와 같은 방법). Windows 는 PATH 앞의 다른 tar 를 피해 시스템 것을 쓴다
fn zip_folder(folder: &Path, zip: &Path) -> Result<(), String> {
  let names: Vec<_> = fs::read_dir(folder).map_err(text)?.map(|x| x.map(|x| x.file_name())).collect::<Result<_, _>>().map_err(text)?;
  #[cfg(windows)]
  let tar = PathBuf::from(std::env::var_os("SystemRoot").unwrap_or("C:\\Windows".into())).join("System32\\tar.exe");
  #[cfg(not(windows))]
  let tar = PathBuf::from("/usr/bin/tar");
  let mut command = Command::new(tar);
  // COPYFILE_DISABLE: macOS 가 `._` 파일을 끼워 넣지 않게
  command.args(["--format", "zip", "-cf"]).arg(zip).arg("-C").arg(folder).args(names).env("COPYFILE_DISABLE", "1");
  #[cfg(windows)]
  std::os::windows::process::CommandExt::creation_flags(&mut command, 0x0800_0000); // 검은 창을 띄우지 않는다
  let output = command.output().map_err(text)?;
  if output.status.success() { Ok(()) } else { Err(format!("zip 으로 묶지 못했습니다: {}", String::from_utf8_lossy(&output.stderr).trim())) }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn only_the_distribution_servers() {
    assert!(allowed(VERSIONS_URL));
    assert!(allowed("https://us.cdn.blizzard.com/tpr/osi/data/00/54/005402ec.index"));
    for bad in ["https://example.com/", "http://us.cdn.blizzard.com/tpr/osi/a", "https://us.cdn.blizzard.com/tpr/osi/../x", "https://us.cdn.blizzard.com.evil.com/tpr/osi/a", "https://us.cdn.blizzard.com/tpr/osi/a?b"] {
      assert!(!allowed(bad), "{bad}");
    }
  }

  #[test]
  fn stays_inside_the_folder() {
    let base = Path::new("base");
    assert_eq!(inside(base, "raw/3.4/a.txt").unwrap(), base.join("raw/3.4/a.txt"));
    for bad in ["", "../a", "a/../../b", "/a", "c:/a", "a\\b"] {
      assert!(inside(base, bad).is_err(), "{bad}");
    }
  }

  #[test]
  fn zips_the_folder_contents() {
    let dir = std::env::temp_dir().join(format!("jupjup-zip-{}", std::process::id()));
    fs::create_dir_all(dir.join("in/raw/1.0")).unwrap();
    fs::write(dir.join("in/raw/1.0/a.txt"), "hello").unwrap();
    let result = zip_folder(&dir.join("in"), &dir.join("a.zip.part"));
    let data = fs::read(dir.join("a.zip.part")).unwrap_or_default();
    let _ = fs::remove_dir_all(&dir);
    result.unwrap();
    assert!(data.starts_with(b"PK"));
    assert!(data.windows(13).any(|w| w == b"raw/1.0/a.txt"));
  }
}
