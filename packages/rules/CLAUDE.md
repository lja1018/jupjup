# packages/rules

- 규칙 원본 JSON — `<등급>/<부위>.json` (예: magic/dagger.json). 배치는 core/rules/files.ts 의 ruleFilePath()
- 규칙 = 필수(wanted) + 순위별 추가 옵션 묶음(extras: [{tier, any:[…]}]) — 조합마다 규칙을 따로 쓰지 않는다. 판정 때 expandRules() 가 펼침, 숨긴 규칙(hidden)은 여기서 빠짐 (README 참고)

거래 은어(용어집: 옵션·아이템·빌드 별칭)는 `packages/core/src/rules/CLAUDE.md` — 규칙 데이터를 다룰 때도 먼저 읽는다.
