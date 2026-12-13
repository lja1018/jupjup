# 줍줍 Raycast 확장

키워드 한 줄("매직 모너크", "레어 반지", "노멀 에테 콜로서스 블레이드")로 아이템·등급을 고르면 성립하는 규칙(쓸모있는 옵션)만 보여 준다. 규칙은 저장소의 `packages/rules/` 를 직접 읽는다.

명령은 "줍줍" 하나다. 열면 아이템 감정이고, 검색창 옆 메뉴에서 전리품 필터로 바꾼다 (질문 하나씩 — 어느 질문에서든 거기까지로 복사 가능). 같은 메뉴의 도박은 도박할 아이템 목록과 등급 확률이다. 메뉴는 단축키로도 바꾼다: ⌘1 감정 · ⌘2 전리품 필터 · ⌘3 도박 · ⌘4 광패 (Windows 는 Ctrl).

```
cd apps/raycast
pnpm dev:raycast   # (저장소 루트) ray develop — Raycast 에 개발용 확장으로 등록 (규칙은 dev 를 띄운 워크트리에서 읽음)
pnpm build:raycast # (저장소 루트) ray build
```

- 개발 모드: `pnpm dev:raycast` 를 실행한 워크트리의 `packages/rules/` 를 자동으로 읽는다 (설정 `줍줍 저장소 경로` 무시). 다른 워크트리에서 dev 를 다시 띄우면 그쪽으로 바뀐다
- 설정 `줍줍 저장소 경로`: 빌드한 확장(`ray build`)에서만 쓰임. 비워 두면 빌드한 저장소
- 목록·상세 마크다운은 `src/render.ts`, 키워드 해석·판정은 core `quickAppraise()` (Raycast 의존 없음, vitest 로 테스트)
