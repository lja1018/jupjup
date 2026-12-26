import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise } from './appraise-search';

/** 0건이던 조합 검색 (사용자 2026-12-26) */
const catalog = bundledCatalog();
const search = (q: string) => searchAppraise(catalog, storedRules, q);

describe('힘', () => {
  it('힘을 요구하는 규칙만', () => {
    for (const q of ['힘', '힘 주얼', '주얼 힘', '힘 반지', '힘 벨트']) {
      const hits = search(q).quick.groups.flatMap((g) => g.hits);
      expect(hits.length, q).toBeGreaterThan(0);
      for (const h of hits) expect(h.rule.wanted.some((w) => w.stat === 'strength'), `${q} ${h.rule.id}`).toBe(true);
    }
  });
});
