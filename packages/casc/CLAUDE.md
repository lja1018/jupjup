# packages/casc

D2R 게임 파일(CASC) 읽기: 블리자드 배포 서버에서 지금 버전의 목록을 받아 찾고, 필요한 파일만 받아 꺼낸다 (CascView 대신). 순수 TS, core 와 같은 금지 원칙 (Node·DOM·Tauri API 금지). D2R 설치 폴더·지난 버전은 읽지 않는다.

파일 경로는 `src/` 기준.

## 구조

- `host.ts` = 플러그인이 주입하는 것: CascHost (받기·압축 풀기·목록 캐시), FileWriter (저장)
  - MD5 는 주입하지 않고 `md5.ts` (순수 TS). 데스크톱에서 조각마다 Rust 를 오가지 않으려고
- `game-files.ts` = openGameFiles() → GameFiles (read·readStart·stream). 순서: versions → build/cdn config → 묶음 index → 이름 나무(TVFS) → 필요한 범위만 받아 BLTE 풀기
  - versions 만 https 로 믿고, 그 뒤는 모두 MD5 로 이어서 확인한다. 앱은 이 순서를 건너뛰지 않는다
  - 큰 파일은 4MB 씩 나눠 받아 바로 쓴다 (영상 하나가 500MB)
- `file-list.ts` = FileList 목록·검색·폴더 보기·캐시 파일. 17만 5천 개라 객체로 만들지 않고 배열 한 벌 + 번호로 다룬다 — Raycast 확장의 JS 힙 한도가 100MB (3.4.95032 에서 최고 22MB, 2026-12-26 Raycast 안에서 잼)
- `archive-index.ts` (묶음 index 와 묶음 밖 파일의 file-index)·`tvfs.ts`·`blte.ts`·`config.ts` = 형식 해석
- `extract.ts` = extractFiles() 저장, extractItems() 게임 안의 구조 그대로, jupjupDataItems() `packages/data/raw/README.md` 의 구조 (필요한 파일이 늘면 두 곳을 함께 고친다), safePath() 저장 폴더 밖으로 나가는 이름 막기
- `sprite.ts` = `.sprite` 버전 31 (버전 61 은 불러오기 화면뿐이라 안 읽음)

## 경로

게임의 `data:data/global/…` 을 `data/global/…` 로 쓴다 (`data:` 만 뗌). CascView 에서 쓰던 `data:data/…` 로 검색해도 된다.

## 못 읽는 것

- 암호화 조각(E): 구현하지 않음. 해당 파일은 이유를 알리고 실패

테스트는 `fake-game.test-helper.ts` 의 손으로 만든 작은 게임으로 네트워크 없이. 원본 게임 파일은 저장소에 넣지 않는다.
