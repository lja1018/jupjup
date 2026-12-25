---
paths:
  - ".github/workflows/**"
  - "scripts/windows-release.mjs"
  - "apps/desktop/src-tauri/**"
---

# 릴리스·CI

- 릴리스: `.github/workflows/release.yml` — `v<버전>` 태그 푸시 = GitHub 릴리스(Windows 설치 파일·latest.json·.rayext) + 웹 버전 배포(GitHub Pages), Actions 에서 직접 실행 = 시험용 빌드(artifact 만). 태그 커밋이 `main` 에 없으면 실패. `scripts/windows-release.mjs` = 설치 파일 영문 이름·latest.json·서명 확인. Windows 전용 설정(nsis·공개 키)은 `tauri.windows.conf.json`
- Rust 캐시: `rust-cache.yml` = `main` 푸시마다 릴리스의 Windows 빌드가 읽을 의존 라이브러리 캐시를 만듦 (맞는 캐시가 있으면 건너뜀). 저장은 서명 키가 없는 이 작업만 하고 `release.yml` 은 읽기만 — 두 파일의 rust-cache 단계는 순서·입력을 같게 유지
- PR 검사: `ci.yml` = 테스트·타입 검사·빌드, `rust.yml` = `src-tauri`·`source.json` 이 바뀐 PR 만 Windows 에서 cargo test (update.rs 는 Windows 에서만 컴파일되어 Mac 의 `pnpm test:rust` 로는 검사되지 않음)
