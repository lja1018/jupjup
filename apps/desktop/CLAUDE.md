# apps/desktop

## 화면 (Vite + React)

- 시스템 테마와 상관없이 모든 탭이 어둡다 (`styles.css` 의 :root 색 한 벌. 밝은 테마 색은 두지 않음)
- Vite + React. dev-rule-store.ts = 개발 서버 전용 규칙 읽기/쓰기 (/__jupjup/rules)
  - `views/AppraiseView.tsx` = 검색창 + 이름표 목록 | 고른 이름표의 카드 (Raycast 와 같은 구성, 데스크톱 전용 정보는 두지 않음)
  - `views/CardView.tsx` = 카드 → HTML (누르면 이름 복사)
  - `ErrorBoundary.tsx` = 그리다 오류가 나면 안내와 다시 시도 (주소의 검색어·탭을 지우고 처음부터)
  - `store/` = 개발은 개발 서버·빌드는 번들된 규칙
  - `update/` = 업데이트 구현·알림 줄
  - `views/GameFilesView.tsx` = 게임 파일 찾기·꺼내기 (앱 창에서만, 웹 버전에는 탭이 없음). `game-files/host.ts` = Rust 명령과 잇기 (압축 풀기만 웹뷰의 DecompressionStream)
  - `keyboard.ts` = 검색창 밖에서도 방향키 이동 (↑↓ 만: 감정 = 이름표·빈 화면 최근 검색, 다른 화면 = useArrowFocus)
  - `Copyable.tsx` = 눌러서 이름 복사 (마우스 클릭, 키보드는 Tab → Enter·Space). Tab 은 고른 이름표 하나만 거쳐 카드로 간다
  - `url-state.ts` = 주소의 ?q=검색어&tab=탭 (replaceState)
  - 테스트는 브라우저 흉내 없이: 순수 함수는 필요한 전역만 `vi.stubGlobal`, 화면은 `react-dom/server`

## src-tauri

- Tauri 셸. 창
  - `update.rs` (Windows 전용: 받기·서명 검증·설치. tauri.windows.conf 에 plugins.updater 공개 키가 있을 때만 켜짐)
  - opener 플러그인 (target=_blank 링크를 브라우저로. 여는 주소를 늘리면 capabilities/default.json 에도 허용)
  - `game_files.rs` = 게임 파일 받기 (블리자드 배포 서버 주소만)·목록 캐시·저장 (내려받기/jupjup 안에만, 여럿은 시스템 tar 로 zip)
  - `shortcut.rs` (전역 단축키 Ctrl+Alt+J = 창 불러오기 + focus-search 이벤트 → 감정 검색창. Rust 에서 등록해 capabilities 불필요)

릴리스·Rust 캐시·PR 검사는 `.claude/rules/release.md`.
