# packages/ui-core

화면 구성 데이터만 (순수 TS, core 와 같은 금지 원칙 + React·Raycast API 금지). 실제 렌더링은 각 플러그인

파일 경로는 `src/` 기준.

## 구조

- `format.ts` = 표시 문구 createFormatter(). 아래 파일을 이어 붙이고, 이름·줄 모양을 다시 내보낸다 (다른 파일은 `./format` 에서 가져오면 됨)
  - `labels.ts` = 등급·크래프트·색·베이스 등급 이름, t()·copyName()
  - `condition-line.ts` = 조건 한 줄의 모양 ConditionLine, 출처 종류별 줄 slotRows(), 수치만 높은 조합 isStricter()
  - `format-stats.ts` = 옵션 수치·독 피해·정식 옵션명
  - `format-condition.ts` = 규칙 조건 하나의 문구 (은어·정확한 명칭·게임 문구, 에테·소켓·방어)
  - `rule-lines.ts` = 규칙·규칙 묶음 → 조건 줄 (ruleConditions()·familyLines())
  - `runeword-view.ts` = 룬워드 표시 데이터와 뼈대
  - `unique-options.ts` = 세트·유니크 옵션 줄(markedOptions())·세트 보너스
- `language.ts` = 기본 언어 선택지·언어 전환 문구 (데스크톱 = 누르는 동안, Raycast = ⌘L 토글)
- `copy.ts` = 아이템 이름·옵션을 누르면 복사 (Tag.copy·Row.copy = 은어·수치가 아닌 게임의 정식 이름, 화면 언어 하나. 옵션명은 core officialStatLabel()). 플러그인은 클립보드·알림만
- `layout.ts` = 레이아웃 타입 (AppraiseScreen → ResultGroup → ResultItem → Section/Row/Tag). 색은 의미(Tone), 동작은 의도(Action)
- `tooltip.ts` = 고정 옵션 아이템(세트·유니크·룬워드) 옵션 → 게임 툴팁 문구 (템플릿 + 묶음·정렬, 굴림 범위는 Tone 'variable' 조각)
- `appraise-screen.ts` = appraiseScreen() 감정 화면 생성 (룬워드 + 아이템×등급별 규칙 묶음). 묶음 순서만 정하고 내용은 아래 파일에서. 함께 쓰는 값은 `screen-context.ts` 의 ScreenContext 하나로 넘긴다
  - `item-group.ts` = 아이템×등급 묶음 하나
  - `rule-groups.ts` = 규칙 묶음끼리 합치기 (mergeFamilies()·combineUses())
  - `rule-cards.ts` = 규칙 묶음 → 결과 한 줄 (familyItem()·comboItem())
  - `item-parts.ts` = 그림·에테 여부·대상 베이스(targetBases())·세트·유니크 이름 줄과 옵션 섹션
  - `defense-lines.ts` = 방어력: 카드 머리(defenseHead())·룬워드 완성 방어력·최종 방어표
  - `runeword-item.ts` = 룬워드 한 줄. 뼈대 = 조건이 같은 베이스끼리 묶어 등급별 필수만 (sameBases()), 선호·메모는 아이템 카드에서
  - `screen-empty.ts` = 결과가 없을 때의 안내
  - `note-lines.ts` = 메모를 문장·항목으로 나누기. `- ` 로 시작하는 문장은 앞 문장에 딸린 설명 — 카드에서 한 단 들여 쓴다 (subNote())
  - 규칙 편집기는 데스크톱 전용이라 추상화 안 함
- `slot-table.ts` = 규칙 카드의 필수·선호 표 (사용자 2026-12-28). **표기 규칙은 이 파일 한 곳에만** (검사: slot-table.real.test.ts 가 모든 규칙을 훑는다)
  - 열 = 필수 / 선호, 줄 = 붙는 자리(고정·접두·접미·스태프·오토·상급·소켓·기타, 합이면 '접두+접미'. 매직의 접두 + 오토 합은 두 줄로 나눔, splitAutoSums()). 있는 줄만, 선호가 하나도 없으면 선호 칸도 없음
  - 옵션 사이는 기호 없이 간격으로만. 필수는 모두, 선호는 하나만 있어도 좋음, '1개' 줄은 적힌 것 중 하나, '최대 3개' 는 그 자리에 붙는 수(스태프는 모든 등급). 함께 있어야 하는 것만 ' · ', '1개' 가 아닌 필수 줄에서 하나면 되는 것만 ' / '
  - 한 접사에 함께 붙는 짝은 한 이름으로 ('맥어레 (3/20)', '라뎀 (2-99)', '증어레 65/121'. rule-lines 의 describeGroup()), 접두 + 접미를 더한 짝도 한 줄 ('맥어레 (8/48)', comboPartner()). 이름이 없는 짝·영어는 ' · '
  - 파레·라레·콜레·포레가 같은 수치로 모두 있으면 '단일레지 30' 하나로 — 모든 아이템의 후보·선호·공통 선호 (joinChoices(), 카드에 그릴 때만. 셋만 있으면 그대로, 영어도 그대로)
  - 아이템 색이 바뀌는 옵션(함성검): 색 견본(SlotLine.swatch) + 색 이름을 왼쪽 열에 한 번, 같은 색의 옵션을 오른쪽 열에 한 줄씩. 접두도 같게. 접사 이름은 '~' 로 줄이지 않고 모두, 넘치면 이름 자리에 맞춰 잇는다. 목록 글자에는 색 이름을 안 쓴다
  - 접사 이름이 있는 옵션은 10개까지 한 줄에 하나씩 (STACK_MAX), 더 많으면(써클릿·검) 이어서
  - 함께 있어야 하는 후보·조합은 '조합 1개' 줄에 하나씩, 자리가 다른 선호 묶음은 '함께' 줄
  - 기술은 짧게 ('독과 뼈 3', '맹독 확산 3'), 선호 스킬은 이름만. 병기 모드도 표는 한글만. 검색 목록의 제목·부제도 기술은 같은 이름으로 (listText(), 복사하는 글자는 그대로)
  - 매직의 접두·접미는 옆에 접사 이름 (item-parts 의 affixNames(): 으뜸이 나오는 접사, 수치가 상관없으면 범위). withoutAffixNames() = 숨긴 카드 (Raycast ⌘N)
- '다른 용도' = 필수가 포함 관계인 용도를 한 카드로 (rule-groups 의 nestUses() → item-card 의 ruleCard()). 이름 → 필요한 옵션 전부 → 선호. 비교표에는 합치기 전 순서대로 모두 나온다
- `item-card.ts` = 감정 결과의 카드 (ResultItem.card·EmptyState.card: 그림 + 그 오른쪽에 이름 Lv · 정보 한 줄(베이스 · 방어, 베이스로 찾은 방어구 = 베이스 방어력) → 필수·선호 표 → 다른 용도 → 참고 메모. 가중 합계(전투링)는 점수 풀이를 줄로). 세트·유니크는 고정 옵션 → 세트 보너스(작은 글자) → 참고 메모, 게임 문구로 한 줄씩. '다음 중 하나' 상자는 파괴참·무작위 옵션 유니크·룬워드 뼈대만
  - compareCard() 용도가 여럿일 때의 '전체 비교' 표 (매직에서 접두를 여러 용도가 함께 쓰면 접두별 묶음: 접두 제목 → 나머지 조건 | 용도). 표기는 slot-table 과 같음(cellText()), 한 칸 안의 옵션 사이는 SPACED. 용도를 적은 규칙이 하나도 없으면 용도 칸·칸 제목 없이 한 줄에 하나씩
  - 조건 하나만 다르고 용도·선호·메모가 같은 규칙 묶음은 rule-groups 의 mergeFamilies() 가 'A 또는 B' 한 묶음으로 (목록·카드·비교표 공통). 필수가 하나뿐이면 용도와 '다음 중 하나' 까지 같을 때만 (써클릿)
  - 같은 메모 문장은 카드·상세에 한 번만 (띄어쓰기·끝 마침표만 다른 것도 같은 문장, noteKey()). 종류 공통 메모(notes.json)에 있으면 규칙·옵션·조합 메모에서 뺀다. 카드에서는 앞의 이름만 다르고 내용이 같은 문장도 한 줄로 ('파뎀·콜뎀: …', joinLabels()). '다음 중 하나' 후보 중 몇 개만 빼고 모두 해당하는 메모는 빠지는 쪽을 뒤에 ('아이템 색깔이 바뀌어 룩용 (내회 제외)', noteTexts())
  - 메모 앞에 옵션·용도 이름을 붙일 때 메모에 이미 ':' 가 있으면 줄표로 ('체라링 — 연쇄 번개 8%: 레벨 무관', ownedNote())
  - 종류로 묶인 규칙이 정해진 베이스만 되면 이름 옆에 '(2종)', 참고 맨 앞에 '베이스: …' 나열 (item-parts 의 targetBases()). 규칙마다 베이스가 다르면 쓰지 않음
  - '이상' 표기는 3↑ (tooltip.ts AT_LEAST).
  - 기술 레벨은 한글에서 '레벨'·+ 없이 이름 뒤에 수치만 ('암살자 기술 2', '순간이동 1'. tooltip.ts skillLevelLine()). 영어와 기술이 아닌 옵션은 게임 문구의 + 그대로
  - 규칙이 없는 아이템은 안내 문장 없이 '기준 없음' 표시만 (EmptyState.mark).
  - 세트·유니크 하나의 카드는 필수·선호를 따로 쓰지 않고 같은 옵션 줄·방어력에 '(45↑)'·'(선호 70↑)' 로 표시 (unique-options.ts markedOptions(), 합칠 수 없는 기준만 옵션 뒤에), 룬워드 + 베이스 검색은 완성 방어력 (룬워드 카드 = 표, 베이스 카드 = 한 줄)
  - 업글할 수 있는 방어구(노멀·익셉셔널의 세트·유니크·레어)는 그림 옆에 원래·업글마다 방어력 한 줄 ("방어 24~25 · 에테 31~33", defense-lines 의 defenseHead())
- `pair-card.ts` = 부적(매직으로만 나오는 종류)과 매직 주얼·매직 반지(PAIR_TYPES)는 아이템 하나 = 카드 한 장, 목록도 한 줄 (사용자 2026-12-28 — 접미마다 카드가 따로면 찾던 옵션을 찾기 힘들다. 접두×접미 조합표는 더 보기 힘들다고 거절됨)
  - 왼쪽 = 접미, 오른쪽 = 함께 붙으면 되는 접두(이 중 하나, 순서는 모든 줄에서 같게). 오른쪽이 같은 접미는 한 칸에(CardSlot.heads), 짝이 없는 것은 맨 아래 '단독'. 칸 제목(필수)·접사 이름은 없음. 인기 조합의 ★ 는 오른쪽 옵션에 — ★ 가 다르면 같은 칸에 모으지 않는다
  - 옵션을 함께 검색하면 해당하는 줄만. 메모는 카드 아래에 한 번씩. 용도·선호가 있는 규칙이 섞이면 보통 카드로 (pairsOnly())
- `term-empty.ts` = termEmpty() 결과가 0건인 옵션 은어의 뜻 안내 ('매흡 = …'). 아이템과 함께 써야 하는 용어(소환·솟)는 검색 예를 붙임
- `same-use.ts` = 용도가 같은 규칙 묶음을 카드 한 장으로 (rule-groups 의 combineUses()·rule-cards 의 comboItem(), 목록·카드·비교표 공통). 공통 필수·선호·메모는 한 번, 다른 필수는 '조합 1개' 줄에 조합마다 한 줄, 일부 조합의 선호('조합별 선호')·메모에는 조합 이름.
  - 합치는 기준 sameUse(): use 가 완전히 같거나, 마지막 조각이 직업 이름이고('광패아뮬 · 바바') 선호·메모가 완전히 같을 때.
  - 수치만 높은 같은 조합은 쓰지 않는다 — '흐리기 3↑' 은 '흐리기 2↑' 에 들어 있다 (looseCombos(), condition-line.ts isStricter(). '다음 중 하나' 후보도 같음). 빠진 조합에만 있던 선호·메모는 그 조합 이름을 붙여 남긴다
  - 따로 두는 것: 용도 없는 규칙, 세트·유니크, 방어 규칙, 한쪽 필수가 다른 쪽에 모두 들어 있는 것(엘리드루), 용도가 다른 것('역병' / '역병 · 트랩씬')
  - 비교표의 줄은 mergeFamilies() 결과 단위 (접두별 묶음에서는 용도가 여러 번 나올 수 있다)
- `card-style.ts` = 카드 글자 색 CARD_COLOR · 아이템 색 견본 ITEM_COLOR(대략의 색) · 아이템 그림 크기 imageSize()·에테리얼 투명도 ETHEREAL_OPACITY·저작권 안내 IMAGE_NOTICE · 글꼴 저작권 안내 FONT_NOTICE.
  - 글꼴은 ui-core/fonts/ 의 메이플스토리 OTF Light — 원본 그대로만 쓴다 (서브셋·변환·수정 금지, 그 폴더 README 참고)
- `history-screen.ts` = historySections() 빈 검색 화면의 즐겨찾기·최근 검색, favoriteToggle() 지금 검색어를 넣기·빼기
- `narrow.ts` = narrowResults() 등급을 안 쓴 검색어의 결과가 10묶음 이상이면(방패·투구) 좁히는 줄 ('매직 방패 16줄', 고르면 검색어가 바뀜). 설정 '많은 결과 좁히기' = 등급(기본)·종류('팔라딘 방패 18줄'). Raycast 는 목록 맨 위, 데스크톱은 검색창 아래 버튼
- `rune-groups.ts` = withRuneGroups() 룬으로 찾은 묶음(룬의 무기·방어구 옵션 + 룬워드 목록)을 감정 결과에 더함. 한 글자·초성은 룬 줄만 앞, 룬워드 목록은 맨 뒤
- `craft-recipes.ts` = craftRecipeGroup() 크래프트 조합법 (재료·가능한 베이스·고정 옵션, 가치 표시 없음). 검색은 core 의 searchCraftRecipes()
- `loot-filter-screen.ts` = lootFilterScreen() 전리품 필터 설문 (시작 → 그대로 쓸지 → 유형별 질문). 선택지마다 다음 상태·복사할 글자를 담고, 플러그인은 그리기·복사·저장만
- `gamble-screen.ts` = gambleScreen() 도박 정보 (등급 확률 + 사용자가 정한 도박할 아이템 10종). 규칙을 안 쓰는 정보 전용 — 감정 결과에 섞지 않음
- `fcr-screen.ts` = fcrScreen() 광패(직업별 필요 패캐) 정보 화면. 데이터는 core/rules/fcr.json (설명은 사용자 글 그대로)
- `defense-screen.ts` = defenseScreen() 방어력 계산기 (아이템 하나: 룬워드, 세트·유니크만). 전리품 필터처럼 선택지마다 다음 상태를 담음.
  - 입력 칸 하나 = 검색어 → 베이스 검색 → 베이스 방어력 ("인내 세크" 처럼 룬워드 + 베이스를 한 번에 쓰면 값이 바로).
  - 세트·유니크 검색은 감정과 공용(core quickUniques()). 규칙을 안 씀
- `drop-screen.ts` = dropScreen() 드롭 시뮬레이터 (몬스터 → 조건 → 결과). 방어력처럼 선택지마다 다음 상태를 담고, 굴릴 때만 플러그인이 씨앗을 준다 (rollState()). 규칙을 안 씀
- `sunder-charms.ts` = sunderCharmGroup() 파괴참 (새로워진 것 = 재료 + 옵션, 잠복하는 것 = 옵션을 따로 한 항목씩, 가치 표시 없음). 검색은 core 의 searchSunderCharms()
- `traderie.ts` = 트레더리 판매 목록 주소 (세트·유니크·룬워드만. 영문 이름 → 주소 + 래더·모드 조건, 이름대로가 아닌 페이지는 PAGES) · 설정 문구. 앱에서 요청하지 않고 브라우저로 여는 동작(Action 'open')만
- `update-notice.ts` = updateNotice() 새 버전 알림 문구·버튼·진행률, versionText() 앱·데이터 버전 표시
