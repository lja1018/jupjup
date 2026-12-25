import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/raycast/src/**/*.test.ts', 'apps/desktop/src/**/*.test.{ts,tsx}'],
    // 실제 데이터 전체를 도는 테스트가 GitHub Actions 에서는 기본 제한(5초)을 넘는다
    testTimeout: 60_000,
  },
});
