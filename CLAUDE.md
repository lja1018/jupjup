# 줍줍 (Jupjup)

D2R(디아블로 2 레저렉션) 아이템 감정 도구. 부위/타입/등급 필터를 걸면 그 아이템에서 "팔릴만한(쓸모있는) 옵션"을 보여준다.
사용자는 개발자 본인 1명. 서버/DB 없음 — 모든 데이터는 앱 로컬에 번들.

## 확정된 결정

- **대상**: D2R 공식 데이터만. 모드(PD2 등) 미지원.
- **언어**: UI 는 한글 주. 고유명사(아이템명, 스킬명 등)는 영문 병기/전환 가능 (`DisplayMode`: ko / both / en). 검색은 한글·영문·초성·별칭 모두 매칭.
- **스택**: TypeScript 전체. pnpm 모노레포. UI 는 Vite + React. 데스크톱은 **Tauri (나중에, Rust 미설치 상태)**.
- **가치 규칙은 사용자가 직접 채운다** → 앱 안의 **규칙 편집기**(폼/검색 기반)로 입력하게 만든다. 규칙은 사람이 읽을 수 있는 JSON 파일(`packages/rules/`)이 원본이고 git 으로 관리.
- **게임 데이터(사실) 와 가치 규칙(의견) 을 분리**한다.
- 블리자드 고유명사를 앱 이름 등에 쓰지 않는다. 원본 게임 데이터(raw)는 커밋하지 않는다.

## 구조

```
packages/core   순수 TS. DOM/브라우저/Tauri/Node API 금지 (Raycast·웹·데스크톱에서 재사용)
packages/data   raw/<patch>/{excel,strings} (gitignore) → scripts/build.ts → dist/<patch>/*.json
packages/rules  규칙 원본 JSON (rules.json)
apps/desktop    Vite + React. dev-rule-store.ts = 개발 서버 전용 규칙 읽기/쓰기 (/__jupjup/rules)
```

- 실행 환경 의존 기능은 **인터페이스로 주입**: `RuleStore` (core/src/rules/rule.ts).
  구현: desktop dev → Vite 미들웨어, desktop Tauri → Tauri fs, raycast → Node fs, web → IndexedDB + 가져오기/내보내기.
- 평가 엔진은 UI 가 아닌 데이터(`AppraiseQuery`, `ObservedItem`)를 입력으로 받는다.

## 데이터 소스 (D2R, CascView 로 추출)

- `data/global/excel/*.txt`: Weapons, Armor, Misc, ItemTypes, MagicPrefix, MagicSuffix, ItemStatCost, Properties, UniqueItems, SetItems, Runes
- `data/local/lng/strings/*.json`: koKR/enUS 동시 포함 (item-names, item-runes, item-modifiers, skills …)
- 옵션 문구는 `item-modifiers.json` **템플릿으로 보관** (스크린샷 감정 시 역매칭에 재사용)
- 패치 버전별로 데이터 관리. 룬워드는 래더 전용 여부/추가 패치 필드 보존.

## 단계

- [x] 0. 모노레포 뼈대 (core 타입·i18n·초성검색·RuleStore, data/rules 폴더, desktop 앱 + dev 규칙 저장소)
- [ ] 1. 데이터 추출/빌드 스크립트: 베이스, 타입 계층, 접두/접미사, 다국어 문자열
- [ ] 2. core: 카탈로그 + "붙을 수 있는 옵션" 계산 (+ 테스트)
- [ ] 3. 규칙 스키마(zod) 검증 + 한글 stat 별칭 + 샘플 규칙 (주얼, 스몰참, 서클릿)
- [ ] 4. UI: 감정 화면(필터 → 결과), 규칙 편집기(옵션 검색, 가능 범위 표시, 실시간 미리보기, 결과에서 "이걸로 규칙 만들기"), 한영 전환
- [ ] 5. Tauri 래핑 (Rust 설치 필요)
- 이후 (우선순위 순): **Raycast 확장** → 유니크/세트 변동 범위·퍼펙트 기준 → 베이스 감정(에테/소켓/ED) → 스크린샷 감정(tesseract.js 로컬 OCR → 옵션 템플릿 역매칭 → `ObservedItem` → `evaluate()`)

## 명령

```
pnpm dev         # apps/desktop 개발 서버 (localhost:5173)
pnpm test        # vitest (packages/*/src/**/*.test.ts)
pnpm typecheck
pnpm build
```
