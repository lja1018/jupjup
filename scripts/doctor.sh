#!/bin/sh
# 개발환경 점검: 웹(desktop dev) / Tauri / Raycast 별로 필요한 도구가 있는지
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
ok=0
check() { # 이름 명령 안내
  if out=$(sh -c "$2" 2>/dev/null) && [ -n "$out" ]; then printf '  ✅ %-22s %s\n' "$1" "$(echo "$out" | head -1)"
  else printf '  ❌ %-22s %s\n' "$1" "$3"; ok=1; fi
}
echo "공통 (pnpm dev · pnpm test)"
check node 'node -v' 'Node 22+ 설치'
check pnpm 'pnpm -v' 'corepack enable 또는 npm i -g pnpm'
check node_modules 'test -d node_modules && echo 설치됨' 'pnpm install'
echo "Tauri (pnpm dev:tauri · pnpm build:tauri)"
check 'Xcode CLT' 'xcode-select -p' 'xcode-select --install'
check rustc 'rustc --version' 'curl https://sh.rustup.rs -sSf | sh  (이후 새 터미널)'
check cargo 'cargo --version' 'rustup 설치에 포함'
check 'tauri cli' 'pnpm --filter @jupjup/desktop exec tauri --version' 'pnpm install'
echo "Raycast (pnpm dev:raycast)"
check 'Raycast 앱' 'test -d /Applications/Raycast.app && echo /Applications/Raycast.app' 'https://raycast.com 에서 설치'
check 'ray cli' 'pnpm --filter jupjup-raycast exec ray version' 'pnpm install'
exit $ok
