# D2R 원본 데이터 (git 에 포함하지 않음)

저장소 밖의 로컬 도구 `d2r-data-fetch` 가 블리자드 배포 서버에서 지금 버전을 받아 아래 구조로 채운다 (이미 있는 버전은 덮어쓰지 않는다). 사용법은 그 도구의 README.
도구가 없으면 CascView 로 D2R 설치 폴더를 열고 아래 경로를 패치 버전 폴더에 추출한다.

필요한 파일이 늘면 이 문서와 도구의 `src/extract.ts` 를 함께 고친다.

```
raw/<patch>/excel/     ← data:data/global/excel/*.txt
raw/<patch>/strings/   ← data:data/local/lng/strings/*.json
raw/<patch>/hd/items/     ← data:data/hd/items/{items,uniques,sets}.json (아이템 → 그림 연결표)
raw/<patch>/hd/ui/items/  ← data:data/hd/global/ui/items/{weapon,armor,misc}/**/*.sprite (그림, 폴더째)
raw/<patch>/layouts/      ← data:data/global/ui/layouts/globaldatahd.json (그림에 입히는 색 값)
```

예: `raw/3.4.95032/excel/magicprefix.txt`, `raw/3.4.95032/strings/item-names.json`
(폴더 이름은 Battle.net 에 표시되는 버전. `excel/base/` 하위 폴더는 필요 없음)
(파일 이름 대소문자는 상관없음)

## 빌드에 필요한 파일

| 폴더 | 파일 | 없으면 |
|---|---|---|
| excel | itemtypes, weapons, armor, misc, magicprefix, magicsuffix, itemstatcost, properties (`.txt`) | 빌드 실패 |
| excel | propertygroups (`.txt`, 3.x 이후) | 없는 것으로 처리 |
| excel | skills, skilldesc, automagic, uniqueitems, setitems, qualityitems, runes, gems, cubemain, gamble, difficultylevels, treasureclassex, itemratio, monstats, superuniques, levels (`.txt`) | 해당 정보가 비어 있음 (앱에는 모두 필요) |
| hd | items/{items,uniques,sets}.json, ui/items/ | 그림 연결이 비어 카드에 그림이 없음 |
| layouts | globaldatahd.json | 위와 같음 |
| strings | item-names, item-nameaffixes, item-modifiers, item-runes, item-gems, skills, monsters, npcs, levels (`.json`) | 경고 후 영문 대체 |

폴더 통째로 추출해도 된다 (필요한 파일만 읽음). excel 폴더 전체 추출을 권장.

## 빌드

```
pnpm --filter @jupjup/data build:data          # raw/ 아래 모든 패치
pnpm --filter @jupjup/data build:data -- 3.4.95032   # 특정 패치
pnpm --filter @jupjup/data build:images -- 3.4.95032 # 아이템 그림 → images/*.png (build:data 다음에)
```

결과: `game/<patch>/{meta,item-types,bases,affixes,properties,property-groups,stats,skills,item-skills,skill-tabs,uniques,runewords,runes,crafts,gamble,drops,item-images,strings}.json`
경고(누락 문자열 키, 미지 타입 코드 등)는 `meta.json` 의 `warnings` 에 전부 기록된다.
