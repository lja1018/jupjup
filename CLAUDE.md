# 줍줍 (Jupjup)

D2R(디아블로 2 레저렉션) 아이템 감정 도구. 부위/타입/등급 필터를 걸면 그 아이템에서 "팔릴만한(쓸모있는) 옵션"을 보여준다.
사용자는 개발자 본인 1명. 서버/DB 없음 — 모든 데이터는 앱 로컬에 번들.

## 확정된 결정

- **대상**: D2R 공식 데이터만. 모드(PD2 등) 미지원.
- **언어**: UI 는 한글 주. 고유명사(아이템명, 스킬명 등)는 영문 병기/전환 가능 (`DisplayMode`: ko / both / en). 영어(en)에서는 옵션 문구도 공식 enUS 템플릿으로 — 직접 번역하지 않고, 공식 문구가 없는 덧붙임·화면 틀 글자·사용자 메모(note·use)는 한글 유지. 검색은 한글·영문·초성·별칭 모두 매칭.
- **스택**: TypeScript 전체. pnpm 모노레포. UI 는 Vite + React. 데스크톱은 **Tauri (나중에, Rust 미설치 상태)**.
- **가치 규칙은 사용자가 직접 채운다** → 사용자가 대화로 말하면 JSON 에 넣는다. 앱 안의 규칙 편집기(`views/RuleEditor.tsx`)는 화면에 노출하지 않는다 (사용자 2026-12-13, 코드는 보존). 규칙은 사람이 읽을 수 있는 JSON 파일(`packages/rules/`)이 원본이고 git 으로 관리.
- **게임 데이터(사실) 와 가치 규칙(의견) 을 분리**한다.
- 블리자드 고유명사를 앱 이름 등에 쓰지 않는다. 원본 게임 데이터(raw)는 커밋하지 않는다.

## 구조

```
packages/core   순수 TS. DOM/브라우저/Tauri/Node API 금지 (Raycast·웹·데스크톱에서 재사용)
                catalog/ = createCatalog(게임 데이터) → possibleAffixes(), resolveMod(), affixLevel(), staffModsFor()
                           appraise()(규칙 판정)·checkConditions()(조건 동시 만족)·searchItems()/typeLabel()(타입 한글명)
                           defense.ts = runewordDefense()(룬워드 방어력: 룬 자체 옵션·에테·상급 방상)·runewordArmorBases(). 세트·유니크는 uniques.ts 의 uniqueDefense()
                           appraise-search.ts = searchAppraise()(감정 화면의 검색 전부: 아이템·룬워드·조합법. 0건일 때만 앞뒤 문장 부호를 떼고 다시) · suggest.ts = suggestQueries()(0건일 때 비슷한 이름 제안: 오타·영문 자판. 글자 도구는 i18n/typo.ts)
                           rune-search.ts = searchRunes() 룬 이름·초성·코드 → 룬 + 그 룬이 (모두) 들어가는 룬워드. 정식 이름 전체 일치만
                           item-images.ts = uniqueImages()·baseImages()·typeImages() 카드에 넣을 아이템 그림 (세트·유니크 = 전용, 베이스 = 베이스 그림, 반지·목걸이·부적·주얼 = 무작위로 나오는 모습 전부 나란히, 전용 그림이 없는 세트·유니크도. 그 밖의 종류·룬워드는 없음) · image-tint.ts = tintPng() 유니크·접사 색을 보여 줄 때 입힘 (게임 HD 셰이더와 같은 계산, 색표 PNG 의 색표만 바꿈). 매직의 색은 satisfy.ts requiredAffixColor() (접미사 색 먼저)
                rules/   = (규칙 use = 용도·별칭, note = 조건 외 참고만) parseRules()(zod 형태 검증) · validateRules()(카탈로그 대조) · statLabel()/searchStats()(한글 이름·별칭)
                           bundle.ts = 릴리스에 넣는 규칙 묶음 (bundledRuleStore() = 읽기 전용)
                update/  = 앱 업데이트 공통 로직: checkForUpdate(UpdateHost) (하루 한 번·건너뛰기·실패하면 조용히) · checkForUpdateNow() ('업데이트 확인' 버튼 — 바로 묻고 결과를 항상 알림) · 저장소 주소는 source.json 한 곳 (비면 확인 안 함, Rust 도 같은 파일을 읽음)
                history/ = 최근 검색·즐겨찾기: history.ts(목록 다루기 — 이어서 친 앞부분 합치기·개수 제한·깨진 값) · store.ts = createSearchHistoryStore(SearchHistoryStorage) (들고 있다가 바뀌면 저장, 실패해도 던지지 않음)
                filter/  = 전리품 필터: lootFilterBases()(규칙 → 베이스×등급 기본값, 규칙 없는 유형은 보임) · buildLootFilter()(기본값 + 사용자가 고른 제외·추가) · mergeLootFilter()(쓰던 필터의 장비 외 규칙 유지) · parse/formatLootFilter()(게임 클립보드 JSON)
                Vite 설정 등 Node 가 직접 읽는 곳에서는 `@jupjup/core/rules/schema` 만 import (index 는 확장자 없는 import 라 Node 로 못 읽음)
                `@jupjup/core/bundled` = bundledCatalog() (번들된 게임 데이터로 만든 카탈로그 — 앱·실데이터 테스트 공용, index 에는 없음)
packages/ui-core 화면 구성 데이터만 (순수 TS, core 와 같은 금지 원칙 + React·Raycast API 금지). 실제 렌더링은 각 플러그인
                format.ts = 표시 문구 (createFormatter: 조건 문구·은어·슬롯 줄 제목·룬워드/유니크 표시)
                language.ts = 기본 언어 선택지·언어 전환 문구 (데스크톱 = 누르는 동안, Raycast = ⌘L 토글)
                copy.ts = 아이템 이름·옵션을 누르면 복사 (Tag.copy·Row.copy = 은어·수치가 아닌 게임의 정식 이름, 화면 언어 하나. 옵션명은 core officialStatLabel()). 플러그인은 클립보드·알림만
                layout.ts = 레이아웃 타입 (AppraiseScreen → ResultGroup → ResultItem → Section/Row/Tag). 색은 의미(Tone), 동작은 의도(Action)
                tooltip.ts = 고정 옵션 아이템(세트·유니크·룬워드) 옵션 → 게임 툴팁 문구 (템플릿 + 묶음·정렬, 굴림 범위는 Tone 'variable' 조각)
                appraise-screen.ts = appraiseScreen() 감정 화면 생성 (룬워드 + 아이템×등급별 규칙 묶음. 룬워드 카드의 뼈대 = 조건이 같은 베이스끼리 묶어 등급별 필수만 (sameBases()), 선호·메모는 아이템 카드에서). 규칙 편집기는 데스크톱 전용이라 추상화 안 함
                item-card.ts = 감정 결과의 카드 (ResultItem.card·EmptyState.card: 그림 + 그 오른쪽에 이름·정보 한 줄(베이스 · 방어 · Lv, 베이스로 찾은 방어구 = 베이스 방어력) → 필수 → 선호 → 고정 옵션 → 세트 보너스(작은 글자) → 참고 메모, 게임 문구로 한 줄씩. '다음 중 하나' 후보만은 은어로 이어 씀 — 파괴참·무작위 옵션 유니크의 묶음도) · compareCard() 용도가 여럿일 때의 '전체 비교' 표 (매직에서 접두를 여러 용도가 함께 쓰면 접두별 묶음: 접두 제목 → 나머지 조건 | 용도). 조건 하나만 다르고 용도·선호·메모가 같은 규칙 묶음은 appraise-screen 의 mergeFamilies() 가 'A 또는 B' 한 묶음으로 (목록·카드·비교표 공통). '이상' 표기는 3↑ (tooltip.ts AT_LEAST). 규칙이 없는 아이템은 안내 문장 없이 '기준 없음' 표시만 (EmptyState.mark). 세트·유니크 하나의 카드는 필수·선호를 따로 쓰지 않고 같은 옵션 줄·방어력에 '(45↑)'·'(선호 70↑)' 로 표시 (format.ts markedOptions(), 합칠 수 없는 기준만 옵션 뒤에), 룬워드 + 베이스 검색은 완성 방어력 (룬워드 카드 = 표, 베이스 카드 = 한 줄), 업글할 수 있는 방어구(노멀·익셉셔널의 세트·유니크·레어)는 그림 옆에 원래·업글마다 방어력 한 줄 ("방어 24~25 · 에테 31~33", appraise-screen 의 defenseHead())
                card-style.ts = 카드 글자 색 CARD_COLOR · 아이템 그림 크기 imageSize()·에테리얼 투명도 ETHEREAL_OPACITY·저작권 안내 IMAGE_NOTICE · 글꼴 저작권 안내 FONT_NOTICE. 글꼴은 ui-core/fonts/ 의 메이플스토리 OTF Light — 원본 그대로만 쓴다 (서브셋·변환·수정 금지, 그 폴더 README 참고)
                history-screen.ts = historySections() 빈 검색 화면의 즐겨찾기·최근 검색, favoriteToggle() 지금 검색어를 넣기·빼기
                rune-groups.ts = withRuneGroups() 룬으로 찾은 묶음(룬의 무기·방어구 옵션 + 룬워드 목록)을 감정 결과에 더함. 한 글자·초성은 룬 줄만 앞, 룬워드 목록은 맨 뒤
                craft-recipes.ts = craftRecipeGroup() 크래프트 조합법 (재료·가능한 베이스·고정 옵션, 가치 표시 없음). 검색은 core 의 searchCraftRecipes()
                loot-filter-screen.ts = lootFilterScreen() 전리품 필터 설문 (시작 → 그대로 쓸지 → 유형별 질문). 선택지마다 다음 상태·복사할 글자를 담고, 플러그인은 그리기·복사·저장만
                gamble-screen.ts = gambleScreen() 도박 정보 (등급 확률 + 사용자가 정한 도박할 아이템 10종). 규칙을 안 쓰는 정보 전용 — 감정 결과에 섞지 않음
                fcr-screen.ts = fcrScreen() 광패(직업별 필요 패캐) 정보 화면. 데이터는 core/rules/fcr.json (설명은 사용자 글 그대로)
                defense-screen.ts = defenseScreen() 방어력 계산기 (아이템 하나: 룬워드, 세트·유니크만). 전리품 필터처럼 선택지마다 다음 상태를 담음. 입력 칸 하나 = 검색어 → 베이스 검색 → 베이스 방어력 ("인내 세크" 처럼 룬워드 + 베이스를 한 번에 쓰면 값이 바로). 세트·유니크 검색은 감정과 공용(core quickUniques()). 규칙을 안 씀
                sunder-charms.ts = sunderCharmGroup() 파괴참 (새로워진 것 = 재료 + 옵션, 잠복하는 것 = 옵션을 따로 한 항목씩, 가치 표시 없음). 검색은 core 의 searchSunderCharms()
                traderie.ts = 트레더리 판매 목록 주소 (세트·유니크·룬워드만. 영문 이름 → 주소 + 래더·모드 조건, 이름대로가 아닌 페이지는 PAGES) · 설정 문구. 앱에서 요청하지 않고 브라우저로 여는 동작(Action 'open')만
                update-notice.ts = updateNotice() 새 버전 알림 문구·버튼·진행률, versionText() 앱·데이터 버전 표시
packages/data   raw/<patch>/{excel,strings} (gitignore) → scripts/build.ts → game/<patch>/*.json (커밋)
                raw/<patch>/hd → scripts/build-images.ts → images/*.png (커밋. 원래 색 하나씩만 — 색 입힌 그림은 저장하지 않는다. 아이템 그림은 이 폴더에만 두고, 파일이 없어도 앱은 글자만으로 동작해야 한다). 아이템 → 그림 연결과 색 값은 game/<patch>/item-images.json
                src/ = 순수 파서·변환 (fs 없음), src/schema.ts = 게임 데이터 JSON 계약 (core 가 import type)
packages/rules  규칙 원본 JSON — <등급>/<부위>.json (예: magic/dagger.json). 배치는 core/rules/files.ts 의 ruleFilePath()
                규칙 = 필수(wanted) + 순위별 추가 옵션 묶음(extras: [{tier, any:[…]}]) — 조합마다 규칙을 따로 쓰지 않는다. 판정 때 expandRules() 가 펼침, 숨긴 규칙(hidden)은 여기서 빠짐 (README 참고)
apps/desktop    Vite + React. dev-rule-store.ts = 개발 서버 전용 규칙 읽기/쓰기 (/__jupjup/rules), views/AppraiseView.tsx = 검색창 + 이름표 목록 | 고른 이름표의 카드 (Raycast 와 같은 구성, 데스크톱 전용 정보는 두지 않음. 테마와 상관없이 어두운 화면), views/CardView.tsx = 카드 → HTML (누르면 이름 복사), store/ = 개발은 개발 서버·빌드는 번들된 규칙, update/ = 업데이트 구현·알림 줄, keyboard.ts = 검색창 밖에서도 방향키 이동 (↑↓ 만: 감정 = 이름표·빈 화면 최근 검색, 다른 화면 = useArrowFocus), url-state.ts = 주소의 ?q=검색어&tab=탭 (replaceState)
apps/desktop/src-tauri  Tauri 셸. 창 + update.rs (Windows 전용: 받기·서명 검증·설치. tauri.windows.conf 에 plugins.updater 공개 키가 있을 때만 켜짐) + opener 플러그인 (target=_blank 링크를 브라우저로. 여는 주소를 늘리면 capabilities/default.json 에도 허용) + shortcut.rs (전역 단축키 Ctrl+Alt+J = 창 불러오기 + focus-search 이벤트 → 감정 검색창. Rust 에서 등록해 capabilities 불필요)
apps/raycast    Raycast 확장 (ray develop). 명령은 "줍줍" 하나 — menu.tsx 드롭다운으로 감정(기본)·전리품 필터(loot-filter.tsx)·도박(gamble.tsx)·광패(fcr.tsx)·방어력(defense.tsx) 전환, 단축키 ⌘(Windows Ctrl)+번호 = 메뉴 순서 (새 항목·빈 화면의 ActionPanel 에는 menuActions 를 넣어야 단축키가 걸림. 데스크톱은 App.tsx TABS 순서). appraise.tsx = 명령 진입점 + 감정 레이아웃 → List, card-svg.ts = 카드 → SVG 그림 (스크롤 없이 보이는 높이가 약 370 이라 글자 18·줄 24. 글꼴 윤곽선을 opentype.js 로 읽어 그림. Raycast 는 글꼴·색을 못 바꿔서), card.tsx = 카드 그림 마크다운·이름 복사 메뉴, commit-hangul.ts = 입력이 멈추면 한글 조합을 끝내 첫 클릭이 먹히지 않게 (macOS), render.ts = 광패 상세 마크다운 조립, rule-store.ts = 개발은 Node fs·빌드는 번들된 규칙 (scripts/gen-build.mjs dev|release 가 build.generated.ts 로 정함), update-host.ts·unpack.ts·update.tsx = 업데이트 (받아서 풀고 Import Extension 으로 폴더 선택)
```

- 실행 환경 의존 기능은 **인터페이스로 주입**: `RuleStore` (core/src/rules/rule.ts).
  구현: 개발 = 저장소의 규칙 읽기·쓰기 (desktop → Vite 미들웨어, Tauri 개발 창도 같음 / raycast → Node fs), 릴리스 = 번들된 규칙 읽기 전용.
  업데이트도 같은 방식: `UpdateHost` (core/src/update/update.ts). 최근 검색·즐겨찾기: `SearchHistoryStorage` (core/src/history/store.ts, 구현은 각 앱 `history.tsx`).
- 릴리스: `.github/workflows/release.yml` — `v<버전>` 태그 푸시 = GitHub 릴리스(Windows 설치 파일·latest.json·.rayext) + 웹 버전 배포(GitHub Pages), Actions 에서 직접 실행 = 시험용 빌드(artifact 만). 태그 커밋이 `main` 에 없으면 실패. `scripts/windows-release.mjs` = 설치 파일 영문 이름·latest.json·서명 확인. Windows 전용 설정(nsis·공개 키)은 `tauri.windows.conf.json`
- Rust 캐시: `rust-cache.yml` = `main` 푸시마다 릴리스의 Windows 빌드가 읽을 의존 라이브러리 캐시를 만듦 (맞는 캐시가 있으면 건너뜀). 저장은 서명 키가 없는 이 작업만 하고 `release.yml` 은 읽기만 — 두 파일의 rust-cache 단계는 순서·입력을 같게 유지
- PR 검사: `ci.yml` = 테스트·타입 검사·빌드, `rust.yml` = `src-tauri`·`source.json` 이 바뀐 PR 만 Windows 에서 cargo test (update.rs 는 Windows 에서만 컴파일되어 Mac 의 `pnpm test:rust` 로는 검사되지 않음)
- 앱 버전은 루트 `package.json` 의 `version` 한 곳 (tauri.conf.json 이 가리키고, 앱 화면은 import).
- 평가 엔진은 UI 가 아닌 데이터(`AppraiseQuery`, `ObservedItem`)를 입력으로 받는다.

## 데이터 소스 (D2R, CascView 로 추출)

- `data/global/excel/*.txt`: Weapons, Armor, Misc, ItemTypes, MagicPrefix, MagicSuffix, ItemStatCost, Properties, PropertyGroups(3.x~), UniqueItems, SetItems, Sets(→ sets.json, 세트 전체 보너스), Runes(→ game/runewords.json, 룬 자체 옵션은 빠져 있음), Gems(룬을 무기·방어구에 박았을 때의 옵션만 → runes.json), Skills·SkillDesc(→ skills.json, 트리에 없는 아이템용 스킬은 item-skills.json), CubeMain(크래프트 → crafts.json, 파괴참 조합법 → sunder-charms.json), Gamble·DifficultyLevels(→ gamble.json)
  - `excel/base/` 는 이전 버전 사본 — 최상위 `excel/` 만 사용
- 패치 폴더 이름은 Battle.net 표기 버전 그대로 (예: `3.4.95032`). 변환한 게임 데이터(`packages/data/game/`)는 git 에 커밋한다 (clone 만으로 앱 실행 가능하게). 원본 raw 는 커밋하지 않는다
- `data/hd/items/{items,uniques,sets}.json` + `data/hd/global/ui/items/**/*.sprite`: 아이템 그림 (→ item-images.json, images/)
- `data/global/ui/layouts/globaldatahd.json`: 유니크·접사가 그림에 입히는 색 값, 에테리얼 투명도 (→ item-images.json 의 coloring)
- `data/local/lng/strings/*.json`: koKR/enUS 동시 포함 (item-names, item-runes, item-modifiers, skills …)
- 옵션 문구는 `item-modifiers.json` **템플릿으로 보관** (스크린샷 감정 시 역매칭에 재사용)
- 패치 버전별로 데이터 관리. 룬워드는 래더 전용 여부/추가 패치 필드 보존.

## 단계

- [x] 0. 모노레포 뼈대 (core 타입·i18n·초성검색·RuleStore, data/rules 폴더, desktop 앱 + dev 규칙 저장소)
- [x] 1. 데이터 추출/빌드 스크립트: 베이스, 타입 계층, 접두/접미사, 스탯/속성(+속성 묶음), 다국어 문자열 — 현재 데이터 `3.4.95032` (워록 확장 포함)
- [x] 2. core: 카탈로그 + "붙을 수 있는 옵션" 계산 (+ 테스트) — 게임 규칙 검증은 로컬 `TODO.md`
- [x] 3. 규칙 스키마(zod) 검증 + 한글 stat 별칭 + 사용자 규칙 (매직 단검 3개) — rules/{schema,validate,stat-labels}.ts
- [x] 4. UI: 감정 화면(필터 → 결과), 규칙 편집기(옵션 검색, 가능 범위 표시, 실시간 미리보기, 결과에서 "이걸로 규칙 만들기"), 한영 전환
- [x] 5. Tauri 래핑 (apps/desktop/src-tauri — Rust 는 창과 업데이트 설치만, 릴리스는 크기 우선 프로필 ≈3.5MB)
- [x] 세트/유니크: game/uniques.json + 고정 옵션 범위·방어력(업글·에테) 판정 (core/catalog/uniques.ts)
- [x] 크래프트 레시피·도박 목록/확률: 데이터 + core (core/catalog/{crafts,gamble}.ts). 도박 화면 있음 (ui-core/gamble-screen.ts), 크래프트 조합법은 감정 화면 검색("블러드 벨트")으로 표시. 도박은 감정과 별개인 정보 전용 기능
- [x] Raycast 확장 (apps/raycast) · 키워드 감정 `quickAppraise()` ("매직 모너크" → 등급·에테 단어 분리 → 성립 규칙만) — 데스크톱 감정 화면도 같은 방식
- 이후 (우선순위 순, 2026-12-11): 전리품 필터 내보내기 (로컬 `TODO.md`) → … → 앱 업데이트(GitHub Releases 기준, 모든 플러그인) → 새 게임 버전 감지 → D2R 폴더 지정 데이터 추출 → 스크린샷 감정(최후순위·할지 미정: tesseract.js 로컬 OCR → 옵션 템플릿 역매칭 → `ObservedItem` → `evaluate()`)
- 베이스 감정(에테/소켓/ED 판정)은 하지 않음 (2026-12-10 사용자 결정)

## 거래 은어 (용어집)

은어·줄임말 ↔ 정식 명칭 변환 데이터는 **`packages/core/src/rules/terms.json`** 한 곳에 모은다 (새 용어가 나오면 여기에 추가):
- `stats` 옵션 검색 용어집 (쌍패·올레·패캐·중감 … → 스탯) — 규칙 편집기 옵션 검색
  - 항목에 `types` 를 적으면 그 종류와 함께 쓸 때만 그 뜻 (`스킬참`·`본참`·`소환참`). 거대 부적 규칙은 기술 트리를 정하지 않으므로, 종류를 함께 쓴 검색에서만 찾은 트리로 좁혀 보여 준다 (`alias-search.ts` `termMatcher()`)
- `builds` 빌드 이름 (질딘·조폭넥) — 규칙의 `use` 뿐 아니라 `note` 에 적힌 규칙도 찾는다. 빌드별 아이템 목록은 따로 없음
- `display`·`combos` 화면에 보일 짧은 이름 (파레·패캐·앰플 / 올레·쌍패·풀스옵) — 정확한 명칭은 툴팁(데스크톱)·태그 클릭 알림(Raycast)
- `types`·`bases` 아이템 검색 별칭 (뚜껑·클러 / 아칸·세크갑). 단어 첫 글자 줄임말(콜블·페블)은 자동
- `uniques`·`sets` 세트·유니크 이름 검색 별칭 (메피장·트랑장 / 트랑 → 세트 전체). 세트 이름·별칭 + 부위(트랑방패·트랑 벨트)는 자동이라 등록하지 않는다. 이름으로 찾으면 그 아이템의 고정 옵션 + 그 아이템 대상 규칙
- `sunders` 파괴참 검색 별칭 (냉파참·콜드 파괴참). `파괴참` = 6종 전체
- `runewords` 룬워드 검색 별칭 (죽숨·고뇌). 줄임말(명굴·정손) 자동. 룬워드 검색 결과의 **뼈대** = 규칙 `use` 에 룬워드 이름·별칭이 적힌 규칙
- 규칙 `use` 에 적힌 이름(상악 벨트·강타장·넉백장)은 등록하지 않아도 검색된다 — `catalog/alias-search.ts` (이름 → 그 규칙만, 없으면 `stats` 의 옵션 은어로)
- 조건(옵션 은어·`N솟`) + 종류·베이스를 띄어 쓴 검색어(`쌍패 모너크`·`콜블 6솟`·`링 올레`)는 순서와 상관없이 `catalog/combined-search.ts` 가 나눈다 — 다른 검색이 0건일 때만
- 룬워드 + 베이스(`수수 아칸`·`콜블 죽숨`)도 순서와 상관없이 `catalog/runeword-base-search.ts` 가 나눈다 — 룬워드 + 그 베이스에서 그 룬워드에 쓰는 규칙(`use`), 만들 수 없으면 이유(종류·소켓·등급). 역시 다른 검색이 0건일 때만. 띄어 쓴 대로 못 나누면 붙여 쓴 낱말도 나눠 보고(`수수아칸`, 이름이 정확할 때만), 소켓 수·옵션 은어를 섞으면 그 조건으로 거른다(`콜블 5솟 슬픔`)
- 초성 한 글자(`ㅁ`)는 검색하지 않고 빈 검색 화면 (core `isBlankQuery()`, 사용자 2026-12-24). 완성된 한 글자(`마`·룬 `엘`)는 검색
속성 색 분류는 `packages/core/src/rules/short-labels.ts` 의 `statElement()`.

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
pnpm dev:raycast # Raycast 에 개발 확장 등록 (규칙 = dev 를 띄운 워크트리. core·ui-core·게임 데이터가 바뀌면 자동 재빌드)
pnpm build:tauri # 줍줍.app (src-tauri/target/release/bundle/macos)
pnpm build:web   # 웹 버전 (apps/desktop/dist-web, 주소가 /jupjup/ 아래). Tauri 가 쓰는 dist 와 따로
pnpm build:raycast # apps/raycast/dist (설치된 개발용 확장은 건드리지 않음). 릴리스용 .rayext 는 pnpm --filter jupjup-raycast bundle
pnpm test:rust   # src-tauri 단위 테스트
pnpm test        # vitest (packages/*/src/**/*.test.ts)
pnpm typecheck
pnpm build
pnpm --filter @jupjup/data build:data   # raw → game (패치 지정: -- 3.4.95032)
pnpm --filter @jupjup/data build:images -- 3.4.95032   # raw 의 아이템 그림 → images (build:data 다음에)
```
