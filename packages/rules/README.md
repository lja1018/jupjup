# 규칙 (원본)

앱의 규칙 편집기가 이 폴더에 JSON 으로 저장한다. 직접 수정해도 된다.
데스크톱 앱 / Raycast / 웹이 모두 이 폴더를 원본으로 공유한다.

## 파일 배치

`<등급>/<부위>.json` — 예: `magic/dagger.json`, `magic/armor.json`, `rare/grimoire.json`

- 등급: 규칙 대상 품질이 하나면 그 이름(`magic`, `rare` …), 없으면 `any`, 여럿이면 `mixed`
- 부위: 대상 종류의 첫 번째 (`knif` → `dagger`, `tors` → `armor` …, 목록은 `packages/core/src/rules/files.ts`)
- 앱에서 저장하면 규칙마다 위 기준으로 파일을 다시 배치하고, 비게 된 파일은 지운다
- 직접 수정할 때 다른 파일에 넣어도 앱에서는 읽히지만, 다음 저장 때 제자리로 옮겨진다 (테스트는 제자리인지 검사)

## 조합은 펼치지 않는다 — 필수 + 추가 옵션 묶음

"필수 + (순위별로) 이 중 하나" 는 규칙 **하나**로 적는다. 조합마다 규칙을 따로 만들지 않는다.

```jsonc
{
  "id": "normal-scepter-foh",
  "wanted": [{ "stat": "item_singleskill", "param": 121, "min": 2, "best": 3 }],   // 필수
  "sockets": { "min": 4, "max": 5, "orNone": true },                              // 노솟 또는 4~5솟
  "tier": "B",                                                                     // 필수만 붙었을 때
  "extras": [
    { "tier": "S", "any": [ {속죄 1+}, {선고 1+} ] },                              // 1순위: 이 중 하나
    { "tier": "A", "any": [ {광신 1+}, {열의 1+} ] },
    { "tier": "B", "any": [ … ] }
  ]
}
```

- `any` 의 항목은 조건 하나(축약), 또는 `{ "wanted": [여러 조건], "sockets": …, "use": …, "note": …, "tier": … }`
- 용도·참고는 옵션 → 묶음 → 규칙 순으로 정한다. `""` 는 "없음"
- `extrasOnly: true` — 필수만으로는 값어치 없음 (예: 4소켓 갑옷은 쌍패·피 100 … 중 하나가 같이 있어야)
- 파일 모양: 규칙은 펼치고, 그 안은 한 줄(120자)에 들어가면 한 줄 — 앱 저장도 같은 모양 (`core/rules/json-format.ts`)
- 판정할 때 `expandRules()` (core/rules/expand.ts) 가 조합으로 펼친다. 펼친 조합 id = `규칙id~묶음.옵션` (예: `normal-scepter-foh~1.2`)

## 크래프트 (`crafted/<부위>.json`)

- `target.crafts`: 크래프트 종류 — `hitpower` · `blood` · `caster` · `safety` (이 중 하나). 없으면 어느 종류든
- 수치는 **고정 옵션 + 랜덤 접사의 합계**로 적는다 (캐스터 목걸이 패캐 으뜸 = 고정 10 + 접사 10 = 20)
- "저항 한 줄 20 이상" 처럼 줄마다 최소치가 있으면 `sumStats` + `sumLineMin` (줄 수는 `sumMinCount`, 기본 1). `best` 도 한 줄 기준
- 레시피가 있는 베이스에서만 성립한다 (예: 블러드 장갑 = 헤비 글러브·샤크스킨·뱀파이어본)

```jsonc
"target": { "types": ["amul"], "qualities": ["crafted"], "crafts": ["caster"] }
```

## 값어치 없는 옵션 (`not-valuable.json`)

붙을 수는 있지만 값어치 없는 옵션과 **이유**를 적는다 (예: 매직 서클릿 소서리스 번개 기술 +3 — 유니크 다이어뎀이 너무 좋아서 안 쓰임).
규칙(값어치 있음)과 별개이며, 감정 화면에서 해당 옵션 옆에 "값어치 없음: 이유" 로 보여 준다.

## 종류별 공통 설명 (`notes.json`)

규칙 하나가 아니라 종류·등급 전체에 해당하는 설명 (예: 매직 장갑 — 자벨마가 쓰니 요구 힘이 높으면 값어치가 떨어짐).
감정 화면 상단과, 해당 종류를 대상으로 하는 규칙 편집 화면에 📌 로 보여 준다.
