# 줍줍 Raycast 확장

키워드 한 줄("매직 모너크", "레어 반지", "노멀 에테 콜로서스 블레이드")로 아이템·등급을 고르면 성립하는 규칙(쓸모있는 옵션)만 보여 준다. 규칙은 개발 모드에서는 저장소의 `packages/rules/` 를 직접 읽고, 빌드한 확장에는 빌드 당시 규칙이 들어간다 (읽기 전용).

명령은 "줍줍" 하나다. 열면 아이템 감정이고, 검색창 옆 메뉴에서 전리품 필터로 바꾼다 (질문 하나씩 — 어느 질문에서든 거기까지로 복사 가능). 같은 메뉴의 도박은 도박할 아이템 목록과 등급 확률이다. 메뉴는 단축키로도 바꾼다: ⌘1 감정 · ⌘2 전리품 필터 · ⌘3 도박 · ⌘4 광패 · ⌘5 방어력 (Windows 는 Ctrl).

옵션·이름의 언어는 확장 설정 `기본 언어` 로 정하고, 화면에서 ⌘L 을 누르면 반대 언어로 바뀐다 (저장하지 않음 — 다시 열면 기본 언어).

감정 상세에서 아이템 이름이나 옵션 태그를 누르면 정식 이름(한글, 영어로 보는 중이면 영어)이 클립보드로 복사된다: `패캐 10` → `시전 속도` / `Faster Cast Rate`.

```
cd apps/raycast
pnpm dev:raycast   # (저장소 루트) ray develop — Raycast 에 개발용 확장으로 등록 (규칙은 dev 를 띄운 워크트리에서 읽음)
pnpm build:raycast # (저장소 루트) ray build → apps/raycast/dist (설치된 확장은 그대로)
pnpm --filter jupjup-raycast bundle # 릴리스에 올릴 dist/jupjup-raycast.rayext
```

- 개발 모드: `pnpm dev:raycast` 를 실행한 워크트리의 `packages/rules/` 를 자동으로 읽는다. 다른 워크트리에서 dev 를 다시 띄우면 그쪽으로 바뀐다
- 업데이트(빌드한 확장만): 새 릴리스가 있으면 알림 → '업데이트' → 받아서 푼 폴더(`update/<버전>`)를 Raycast 의 Import Extension 에서 선택하면 교체된다. 클립보드에는 그 상위 폴더(`update`)를 복사한다 — 버전 폴더의 경로를 붙여넣으면 선택 창이 그 안으로 들어가 버려 고를 수 없음. 처음 설치도 `.rayext` 를 zip 으로 풀어 같은 방법으로 가져온다 (공개판 Raycast 는 `.rayext` 파일을 직접 가져오지 못함)
- 목록·상세 마크다운은 `src/render.ts`, 키워드 해석·판정은 core `quickAppraise()` (Raycast 의존 없음, vitest 로 테스트)
