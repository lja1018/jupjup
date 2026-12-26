# apps/raycast

- Raycast 확장 (ray develop). 명령은 "줍줍" 하나 — menu.tsx 드롭다운으로 감정(기본)·전리품 필터(loot-filter.tsx)·도박(gamble.tsx)·광패(fcr.tsx)·방어력(defense.tsx)·게임 파일(game-files.tsx) 전환, 단축키 ⌘(Windows Ctrl)+번호 = 메뉴 순서 (새 항목·빈 화면의 ActionPanel 에는 menuActions 를 넣어야 단축키가 걸림. 데스크톱은 App.tsx TABS 순서).
  - `appraise.tsx` = 명령 진입점 + 감정 레이아웃 → List
  - `card-svg.ts` = 카드 → SVG 그림 (글자 18·줄 24. 스크롤 없이 보이는 높이 약 370 을 넘는 카드만 글자 16·줄 20 으로 다시 그리고 내용은 빼지 않는다. 글꼴 윤곽선을 opentype.js 로 읽어 그림. Raycast 는 글꼴·색을 못 바꿔서)
  - `card.tsx` = 카드 그림 마크다운·이름 복사 메뉴
  - `commit-hangul.ts` = 입력이 멈추면 한글 조합을 끝내 첫 클릭이 먹히지 않게 (macOS)
  - `render.ts` = 광패 상세 마크다운 조립
  - `rule-store.ts` = 개발은 Node fs·빌드는 번들된 규칙 (scripts/gen-build.mjs dev|release 가 build.generated.ts 로 정함)
  - `game-files.tsx` = 게임 파일 화면 (찾기·미리보기·꺼내기. 내용은 ui-core gameFilesScreen(), 읽기는 packages/casc). 표는 열이 많아 행 목록 + 고른 행의 칸으로 보인다
    - `game-files-host.ts` = 받기·압축 풀기·저장의 Node 구현. 파일 목록 캐시(약 18MB)는 확장의 supportPath, 꺼낸 파일은 설정 '게임 파일 저장 폴더' (기본 내려받기/jupjup)
    - `png.ts` = 점 데이터 → PNG (Raycast 는 그림 파일만 그린다)
    - 확장의 JS 힙 한도는 100MB. 파일 목록을 객체 배열로 펼치지 않는다
  - `update-host.ts·unpack.ts·update.tsx` = 업데이트 (받아서 풀고 Import Extension 으로 폴더 선택)
