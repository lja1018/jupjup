# 줍줍 Raycast 확장

키워드 한 줄("매직 모너크", "레어 반지", "노멀 에테 콜로서스 블레이드")로 아이템·등급을 고르면 성립하는 규칙(쓸모있는 옵션)만 보여 준다. 규칙은 저장소의 `packages/rules/` 를 직접 읽는다.

```
cd apps/raycast
pnpm dev:raycast   # (저장소 루트) ray develop — Raycast 에 개발용 확장으로 등록 (처음 실행 시 저장소 경로 설정)
pnpm build:raycast # (저장소 루트) ray build
```

- 설정 `줍줍 저장소 경로`: 이 저장소 폴더 (예: ~/Desktop/workspaces/jupjup-stage1)
- 목록·상세 마크다운은 `src/render.ts`, 키워드 해석·판정은 core `quickAppraise()` (Raycast 의존 없음, vitest 로 테스트)
