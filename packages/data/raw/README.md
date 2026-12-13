# D2R 원본 데이터 (git 에 포함하지 않음)

CascView 로 D2R 설치 폴더를 열고 아래 경로를 패치 버전 폴더에 추출한다.

```
raw/<patch>/excel/     ← data:data/global/excel/*.txt
raw/<patch>/strings/   ← data:data/local/lng/strings/*.json
```

예: `raw/3.4.95032/excel/magicprefix.txt`, `raw/3.4.95032/strings/item-names.json`
(폴더 이름은 Battle.net 에 표시되는 버전. `excel/base/` 하위 폴더는 필요 없음)
(파일 이름 대소문자는 상관없음)

## 빌드에 필요한 파일

| 폴더 | 파일 | 없으면 |
|---|---|---|
| excel | itemtypes, weapons, armor, misc, magicprefix, magicsuffix, itemstatcost, properties (`.txt`) | 빌드 실패 |
| excel | propertygroups (`.txt`, 3.x 이후) | 없는 것으로 처리 |
| excel | skills, skilldesc, automagic, uniqueitems, setitems, qualityitems, runes, gems, cubemain, gamble, difficultylevels (`.txt`) | 해당 정보가 비어 있음 (앱에는 모두 필요) |
| strings | item-names, item-nameaffixes, item-modifiers, item-runes, item-gems, skills (`.json`) | 경고 후 영문 대체 |

폴더 통째로 추출해도 된다 (필요한 파일만 읽음). excel 폴더 전체 추출을 권장.

## 빌드

```
pnpm --filter @jupjup/data build:data          # raw/ 아래 모든 패치
pnpm --filter @jupjup/data build:data -- 3.4.95032   # 특정 패치
```

결과: `game/<patch>/{meta,item-types,bases,affixes,properties,property-groups,stats,skills,item-skills,skill-tabs,uniques,runewords,runes,crafts,gamble,strings}.json`
경고(누락 문자열 키, 미지 타입 코드 등)는 `meta.json` 의 `warnings` 에 전부 기록된다.
