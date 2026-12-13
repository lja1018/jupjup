#!/bin/sh
# rustup 기본 설치(~/.cargo)를 셸 설정 없이도 찾게 한 뒤 tauri CLI 실행
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
if ! command -v cargo >/dev/null 2>&1; then
  echo "cargo 가 없습니다. Rust 설치: https://rustup.rs  (또는 pnpm env:check 로 확인)" >&2
  exit 1
fi
exec pnpm --filter @jupjup/desktop exec tauri "$@"
