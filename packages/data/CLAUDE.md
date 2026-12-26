# packages/data

## 구조

- `raw/<patch>/{excel,strings}` (gitignore) → scripts/build.ts → `game/<patch>/*.json` (커밋)
- `raw/<patch>/hd` → scripts/build-images.ts → `images/*.png` (커밋. 원래 색 하나씩만 — 색 입힌 그림은 저장하지 않는다. 아이템 그림은 이 폴더에만 두고, 파일이 없어도 앱은 글자만으로 동작해야 한다). 아이템 → 그림 연결과 색 값은 `game/<patch>/item-images.json`
- `src/` = 순수 파서·변환 (fs 없음), src/schema.ts = 게임 데이터 JSON 계약 (core 가 import type)

## 데이터 소스 (D2R. 받는 방법은 `raw/README.md`)

- `data/global/excel/*.txt`: Weapons, Armor, Misc, ItemTypes, MagicPrefix, MagicSuffix, ItemStatCost, Properties, PropertyGroups(3.x~), UniqueItems, SetItems, Sets(→ sets.json, 세트 전체 보너스), Runes(→ game/runewords.json, 룬 자체 옵션은 빠져 있음), Gems(룬을 무기·방어구에 박았을 때의 옵션만 → runes.json), Skills·SkillDesc(→ skills.json, 트리에 없는 아이템용 스킬은 item-skills.json), CubeMain(크래프트 → crafts.json, 파괴참 조합법 → sunder-charms.json), Gamble·DifficultyLevels(→ gamble.json), TreasureClassEx·ItemRatio·MonStats·SuperUniques·Levels(→ drops.json, 보스·슈퍼유니크에서 닿는 드롭 표만. 몬스터 → 지역 연결은 파일에 없어 transform/drops.ts 에 직접 적음)
  - `excel/base/` 는 이전 버전 사본 — 최상위 `excel/` 만 사용
- 패치 폴더 이름은 Battle.net 표기 버전 그대로 (예: `3.4.95032`). 변환한 게임 데이터(`packages/data/game/`)는 git 에 커밋한다 (clone 만으로 앱 실행 가능하게). 원본 raw 는 커밋하지 않는다
- `data/hd/items/{items,uniques,sets}.json` + `data/hd/global/ui/items/**/*.sprite`: 아이템 그림 (→ item-images.json, images/)
- `data/global/ui/layouts/globaldatahd.json`: 유니크·접사가 그림에 입히는 색 값, 에테리얼 투명도 (→ item-images.json 의 coloring)
- `data/local/lng/strings/*.json`: koKR/enUS 동시 포함 (item-names, item-runes, item-modifiers, skills …). monsters·npcs·levels 는 drops.json 의 이름에만 쓰고 strings.json 에 넣지 않는다
- 옵션 문구는 `item-modifiers.json` **템플릿으로 보관** (스크린샷 감정 시 역매칭에 재사용)
- 패치 버전별로 데이터 관리. 룬워드는 래더 전용 여부/추가 패치 필드 보존.
