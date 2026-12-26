# 줍줍 (Jupjup)

D2R(디아블로 2 레저렉션) 아이템 감정 도구. 부위/타입/등급 필터를 걸면 그 아이템에서 "팔릴만한(쓸모있는) 옵션"을 보여준다.
사용자는 개발자 본인 1명. 서버/DB 없음 — 모든 데이터는 앱 로컬에 번들.

## 확정된 결정

- **대상**: D2R 공식 데이터만. 모드(PD2 등) 미지원.
- **언어**: UI 는 한글 주. 고유명사(아이템명, 스킬명 등)는 영문 병기/전환 가능 (`DisplayMode`: ko / both / en). 영어(en)에서는 옵션 문구도 공식 enUS 템플릿으로 — 직접 번역하지 않고, 공식 문구가 없는 덧붙임·화면 틀 글자·사용자 메모(note·use)는 한글 유지. 검색은 한글·영문·초성·별칭 모두 매칭.
- **스택**: TypeScript 전체. pnpm 모노레포. UI 는 Vite + React. 데스크톱은 **Tauri**.
- **가치 규칙은 사용자가 직접 채운다** → 사용자가 대화로 말하면 JSON 에 넣는다. 앱 안의 규칙 편집기(`views/RuleEditor.tsx`)는 화면에 노출하지 않는다 (사용자 2026-12-13, 코드는 보존). 규칙은 사람이 읽을 수 있는 JSON 파일(`packages/rules/`)이 원본이고 git 으로 관리.
- **게임 데이터(사실) 와 가치 규칙(의견) 을 분리**한다.
- 블리자드 고유명사를 앱 이름 등에 쓰지 않는다. 원본 게임 데이터(raw)는 커밋하지 않는다.

## 구조

폴더별 자세한 설명은 그 폴더의 `CLAUDE.md` 에 있다 (그 폴더의 파일을 다룰 때 읽힘). 구조가 바뀌면 루트가 아니라 그 파일을 고친다.

- `packages/core` — 카탈로그·감정·검색·규칙 검증·업데이트·전리품 필터 로직 → `packages/core/CLAUDE.md`
- `packages/ui-core` — 화면 구성 데이터와 표시 문구 (실제 렌더링은 각 플러그인) → `packages/ui-core/CLAUDE.md`
- `packages/casc` — D2R 게임 파일(CASC) 목록·검색·꺼내기 → `packages/casc/CLAUDE.md`
- `packages/data` — 게임 데이터 추출·변환, 데이터 소스, 아이템 그림 → `packages/data/CLAUDE.md`
- `packages/rules` — 가치 규칙 원본 JSON → `packages/rules/CLAUDE.md`
- `apps/desktop` — Vite + React 앱과 Tauri 셸(`src-tauri`) → `apps/desktop/CLAUDE.md`
- `apps/raycast` — Raycast 확장 → `apps/raycast/CLAUDE.md`
- 거래 은어(용어집) → `packages/core/src/rules/CLAUDE.md`
- 릴리스·Rust 캐시·PR 검사 → `.claude/rules/release.md`

여러 폴더에 걸친 금지 사항:

- `core`·`ui-core`·`casc` 는 순수 TS — DOM·Node·Tauri·React·Raycast API 금지
- 글꼴(`packages/ui-core/fonts/`)은 원본 그대로만 — 수정·서브셋·변환 금지
- 원본 게임 데이터(`packages/data/raw/`)는 커밋 금지
- 은어·줄임말은 `packages/core/src/rules/terms.json` 한 곳에만

공통 원칙:

- 실행 환경 의존 기능은 **인터페이스로 주입**: `RuleStore` (core/src/rules/rule.ts).
  구현: 개발 = 저장소의 규칙 읽기·쓰기 (desktop → Vite 미들웨어, Tauri 개발 창도 같음 / raycast → Node fs), 릴리스 = 번들된 규칙 읽기 전용.
  업데이트도 같은 방식: `UpdateHost` (core/src/update/update.ts). 최근 검색·즐겨찾기: `SearchHistoryStorage` (core/src/history/store.ts, 구현은 각 앱 `history.tsx`). 게임 파일: `CascHost`·`FileWriter` (casc/src/host.ts).
- 앱 버전은 루트 `package.json` 의 `version` 한 곳 (tauri.conf.json 이 가리키고, 앱 화면은 import).
- 평가 엔진은 UI 가 아닌 데이터(`AppraiseQuery`, `ObservedItem`)를 입력으로 받는다.

## 이후 단계

- 이후 (우선순위 순, 2026-12-11): 전리품 필터 내보내기 (로컬 `TODO.md`) → … → 앱 업데이트(GitHub Releases 기준, 모든 플러그인) → 새 게임 버전 감지 → D2R 폴더 지정 데이터 추출 → 스크린샷 감정(최후순위·할지 미정: tesseract.js 로컬 OCR → 옵션 템플릿 역매칭 → `ObservedItem` → `evaluate()`)
- 베이스 감정(에테/소켓/ED 판정)은 하지 않음 (2026-12-10 사용자 결정)

## 검증 TODO

게임 규칙(alvl 공식, 접사 개수 제한 등)처럼 데이터 파일이 아닌 근거로 구현한 것과 미뤄 둔 기능은 로컬 `TODO.md` 에 모은다. 새로 생기면 거기에 추가.
`TODO.md` 는 저장소 밖 `jupjup-local/` 폴더에만 둔다 (사용자 2026-12-18) — 저장소에 다시 만들거나 커밋하지 않는다. 코드 주석의 `TODO.md` 도 이 파일을 가리킨다.

## 브랜치·커밋

- 주요 브랜치는 `main`(배포용), `develop`(개발용) 두 개. GitHub: `lja1018/jupjup`.
- **작업 흐름** (사용자 2026-12-13 — 정식 릴리스 전에 쓰던 '로컬에서 바로 develop 에 머지'는 더 이상 하지 않는다):
  1. `develop` 에서 브랜치를 따서(`feat/…`, `fix/…`, `rules/…`, `docs/…`) 작업한다.
  2. 작업이 끝나면 **PR 로** `develop` 에 머지한다.
  3. `develop` 에 작업이 쌓이면(1개만 있어도 됨) `develop` → `main` 도 **PR 로** 머지한다.
  4. 3 을 한 뒤에 버전만 올리는 커밋을 따로 만들어, 이것도 **PR 로** `main` 에 머지한다.
  5. `main` 에 버전 태그(`v<버전>`)를 푸시해 새 버전을 릴리스한다 (태그는 이름을 적어 푸시, `--tags` 금지).
  6. `main` 을 `develop` 에 반영한다 (PR) — 개발 빌드에 보이는 번호가 마지막 릴리스와 맞게.
- `main`·`develop` 에 직접 커밋하지 않는다. 버전 커밋도 예외가 아니다.
- 커밋은 작업 단위로 끊는다. 여러 작업을 한 커밋에 뭉개지 않고, 코드·규칙 데이터(`packages/rules`)·문서도 섞지 않는다.
- **버전을 올리는(릴리스하는) 커밋은 작업과 따로** 진행한다 (사용자 2026-12-13). 작업 브랜치에서는 루트 `package.json` 의 `version` 을 건드리지 않는다 — 릴리스할 때 버전만 바꾸는 커밋을 별도로 만든다. 그때까지 개발 빌드는 '버전 1.0.0 (개발 중)' 처럼 마지막 릴리스 번호로 보인다.
- 2026-12-11 이전 이력(stage-1/stage-2, 166 커밋)은 이 방식으로 재정리했다. 원본은 태그 `backup/pre-reorg-2026-12-11` 로 보존.

## 명령

```
pnpm env:check   # 개발환경 점검 (Node·pnpm / Xcode CLT·Rust·tauri / Raycast·ray)
pnpm dev         # apps/desktop 개발 서버 (localhost:5173, 브라우저)
pnpm dev:tauri   # 데스크톱 창 (Rust ~/.cargo 자동 인식, scripts/tauri.sh)
pnpm dev:raycast # Raycast 에 개발 확장 등록 (규칙 = dev 를 띄운 워크트리. core·ui-core·casc·게임 데이터가 바뀌면 자동 재빌드)
pnpm build:tauri # 줍줍.app (src-tauri/target/release/bundle/macos)
pnpm build:web   # 웹 버전 (apps/desktop/dist-web, 주소가 /jupjup/ 아래). Tauri 가 쓰는 dist 와 따로
pnpm build:raycast # apps/raycast/dist (설치된 개발용 확장은 건드리지 않음). 릴리스용 .rayext 는 pnpm --filter jupjup-raycast bundle
pnpm test:rust   # src-tauri 단위 테스트
pnpm test        # vitest (packages/*/src, apps/raycast·desktop/src 의 *.test.ts)
pnpm typecheck
pnpm build
pnpm --filter @jupjup/data build:data   # raw → game (패치 지정: -- 3.4.95032)
pnpm --filter @jupjup/data build:images -- 3.4.95032   # raw 의 아이템 그림 → images (build:data 다음에)
```
