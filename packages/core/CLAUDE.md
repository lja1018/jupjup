# packages/core

순수 TS. DOM/브라우저/Tauri/Node API 금지 (Raycast·웹·데스크톱에서 재사용)

파일 경로는 `src/` 기준.

## 구조

- `catalog/` = createCatalog(게임 데이터) → possibleAffixes(), resolveMod(), affixLevel(), staffModsFor()
  - appraise()(규칙 판정)·checkConditions()(조건 동시 만족)·searchItems()/typeLabel()(타입 한글명)
  - `defense.ts` = runewordDefense()(룬워드 방어력: 룬 자체 옵션·에테·상급 방상)·runewordArmorBases(). 세트·유니크는 uniques.ts 의 uniqueDefense()
  - `appraise-search.ts` = searchAppraise()(감정 화면의 검색 전부: 아이템·룬워드·조합법. 0건일 때만 앞뒤 문장 부호, 그다음 `업` 을 떼고, 끝으로 직업 이름을 풀어 다시)
    - `class-item.ts` = expandClassItem()(직업 이름 + 아이템 → 알아듣는 이름: `팔라 방패` → 팔라딘 방패, `소서 오브` → 오브. 직업 줄임말은 fcr.json)
    - `suggest.ts` = suggestQueries()(0건일 때 비슷한 이름 제안: 오타·영문 자판. 글자 도구는 i18n/typo.ts)
  - `rune-search.ts` = searchRunes() 룬 이름·초성·코드 → 룬 + 그 룬이 (모두) 들어가는 룬워드. 정식 이름 전체 일치만
  - `item-images.ts` = uniqueImages()·baseImages()·typeImages() 카드에 넣을 아이템 그림 (세트·유니크 = 전용, 베이스 = 베이스 그림, 반지·목걸이·부적·주얼 = 무작위로 나오는 모습 전부 나란히, 전용 그림이 없는 세트·유니크도. 그 밖의 종류·룬워드는 없음)
    - `image-tint.ts` = tintPng() 유니크·접사 색을 보여 줄 때 입힘 (게임 HD 셰이더와 같은 계산, 색표 PNG 의 색표만 바꿈). 매직의 색은 satisfy.ts requiredAffixColor() (접미사 색 먼저)
- `rules/` = (규칙 use = 용도·별칭, note = 조건 외 참고만) parseRules()(zod 형태 검증)
  - validateRules()(카탈로그 대조)
  - statLabel()/searchStats()(한글 이름·별칭)
  - `bundle.ts` = 릴리스에 넣는 규칙 묶음 (bundledRuleStore() = 읽기 전용)
- `update/` = 앱 업데이트 공통 로직: checkForUpdate(UpdateHost) (하루 한 번·건너뛰기·실패하면 조용히)
  - checkForUpdateNow() ('업데이트 확인' 버튼 — 바로 묻고 결과를 항상 알림)
  - 저장소 주소는 source.json 한 곳 (비면 확인 안 함, Rust 도 같은 파일을 읽음)
- `history/` = 최근 검색·즐겨찾기: history.ts(목록 다루기 — 이어서 친 앞부분 합치기·개수 제한·깨진 값)
  - `store.ts` = createSearchHistoryStore(SearchHistoryStorage) (들고 있다가 바뀌면 저장, 실패해도 던지지 않음)
- `drop/` = 드롭 시뮬레이터 (보스·슈퍼유니크, 이름·등급까지만. 공포의 영역·전령·부하 제외)
  - `table.ts` = 드롭 규칙 (NoDrop·등급 판정·유니크 고르기·자동 드롭 표). 파일에 없는 규칙의 근거는 주석에
  - `odds.ts` = dropOdds() 한 마리당 평균 개수를 표에서 직접 계산 · `roll.ts` = rollDrops() 굴리기 (난수는 인자로, seededRandom()). 규칙은 둘 다 table.ts 를 쓴다 — 테스트가 둘을 대조
- `filter/` = 전리품 필터: lootFilterBases()(규칙 → 베이스×등급 기본값, 규칙 없는 유형은 보임)
  - buildLootFilter()(기본값 + 사용자가 고른 제외·추가)
  - mergeLootFilter()(쓰던 필터의 장비 외 규칙 유지)
  - parse/formatLootFilter()(게임 클립보드 JSON)

## 가져오기 (import)

- Vite 설정 등 Node 가 직접 읽는 곳에서는 `@jupjup/core/rules/schema` 만 import (index 는 확장자 없는 import 라 Node 로 못 읽음)
- `@jupjup/core/bundled` = bundledCatalog() (번들된 게임 데이터로 만든 카탈로그 — 앱·실데이터 테스트 공용, index 에는 없음)

거래 은어(용어집)와 검색 별칭 규칙은 `src/rules/CLAUDE.md`.
