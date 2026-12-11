//! 줍줍 데스크톱 셸. 규칙 파싱·검증은 프런트(TS core)가 하고, 여기서는 규칙 폴더의 파일 입출력만 한다.
//! 규칙 폴더 구조: <dir>/<등급>/<부위>.json (최상위 파일 notes.json 등은 규칙이 아님)

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};

#[derive(Serialize, Deserialize)]
struct RuleFile {
  /// 규칙 폴더 기준 상대 경로 (예: "magic/dagger.json")
  path: String,
  content: String,
}

/// 상대 경로가 규칙 폴더 밖으로 나가지 않고, 하위 폴더 안의 .json 인지 확인
fn safe_rel(rel: &str) -> Result<PathBuf, String> {
  let p = Path::new(rel);
  let normal = p.components().all(|c| matches!(c, Component::Normal(_)));
  if !normal || p.components().count() < 2 || p.extension().and_then(|e| e.to_str()) != Some("json") {
    return Err(format!("허용되지 않는 규칙 파일 경로: {rel}"));
  }
  Ok(p.to_path_buf())
}

fn collect(root: &Path, dir: &Path, out: &mut Vec<PathBuf>) -> std::io::Result<()> {
  for e in fs::read_dir(dir)? {
    let p = e?.path();
    if p.is_dir() {
      collect(root, &p, out)?;
    } else if dir != root && p.extension().and_then(|e| e.to_str()) == Some("json") {
      out.push(p);
    }
  }
  Ok(())
}

fn rule_paths(root: &Path) -> Result<Vec<PathBuf>, String> {
  let mut out = Vec::new();
  collect(root, root, &mut out).map_err(|e| format!("규칙 폴더 읽기 실패 ({}): {e}", root.display()))?;
  out.sort();
  Ok(out)
}

#[tauri::command]
fn read_rule_files(dir: String) -> Result<Vec<RuleFile>, String> {
  let root = PathBuf::from(&dir);
  let paths = rule_paths(&root)?;
  #[cfg(debug_assertions)]
  eprintln!("[jupjup] 규칙 파일 {}개 읽음: {dir}", paths.len());
  paths
    .into_iter()
    .map(|p| {
      let content = fs::read_to_string(&p).map_err(|e| format!("{}: {e}", p.display()))?;
      let rel = p.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/");
      Ok(RuleFile { path: rel, content })
    })
    .collect()
}

/// 받은 파일을 모두 쓰고, 목록에 없는 기존 규칙 파일은 지운다 (규칙이 전부 빠진 파일)
#[tauri::command]
fn write_rule_files(dir: String, files: Vec<RuleFile>) -> Result<(), String> {
  let root = PathBuf::from(&dir);
  if !root.is_dir() {
    return Err(format!("규칙 폴더가 없음: {dir}"));
  }
  let mut keep = Vec::new();
  for f in &files {
    let target = root.join(safe_rel(&f.path)?);
    if let Some(parent) = target.parent() {
      fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&target, &f.content).map_err(|e| format!("{}: {e}", target.display()))?;
    keep.push(target);
  }
  for p in rule_paths(&root)? {
    if !keep.contains(&p) {
      fs::remove_file(&p).map_err(|e| format!("{}: {e}", p.display()))?;
    }
  }
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![read_rule_files, write_rule_files])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn rejects_escaping_paths() {
    assert!(safe_rel("magic/dagger.json").is_ok());
    assert!(safe_rel("../x/dagger.json").is_err());
    assert!(safe_rel("/etc/x.json").is_err());
    assert!(safe_rel("notes.json").is_err());
    assert!(safe_rel("magic/dagger.txt").is_err());
  }

  #[test]
  fn round_trip_and_prune() {
    let root = std::env::temp_dir().join(format!("jupjup-test-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    fs::create_dir_all(root.join("magic")).unwrap();
    fs::write(root.join("notes.json"), "[]").unwrap();
    fs::write(root.join("magic/old.json"), "[]").unwrap();
    let dir = root.to_string_lossy().to_string();
    write_rule_files(dir.clone(), vec![RuleFile { path: "rare/ring.json".into(), content: "[1]".into() }]).unwrap();
    let files = read_rule_files(dir).unwrap();
    assert_eq!(files.len(), 1);
    assert_eq!(files[0].path, "rare/ring.json");
    assert!(root.join("notes.json").exists(), "최상위 파일은 건드리지 않음");
    fs::remove_dir_all(&root).unwrap();
  }
}
