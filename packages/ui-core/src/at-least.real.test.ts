import { expect, it } from 'vitest';
import { bundledCatalog } from '@jupjup/core/bundled';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { createFormatter } from './format';

/** '이상' 은 어디서나 ↑ (사용자 2026-12-24, 카드까지 2026-12-25) */
it("모든 규칙의 태그·카드 문구에 '이상' 을 쓰지 않는다", () => {
  const fmt = createFormatter(bundledCatalog());
  const texts = storedRules.flatMap((r) =>
    [r, ...(r.extras ?? []).flatMap((g) => g.any).map((e) => ({ ...r, wanted: 'stat' in e ? [e] : e.wanted ?? [] }))].flatMap((x) => fmt.ruleConditions(x, 'ko').flatMap((l) => [l.text, ...(l.game ?? [])])),
  );
  expect(texts.length).toBeGreaterThan(500);
  expect(texts.filter((t) => t.includes('이상'))).toEqual([]);
  expect(texts.some((t) => t.includes('↑'))).toBe(true);
});
