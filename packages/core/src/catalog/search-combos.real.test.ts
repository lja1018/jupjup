import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise } from './appraise-search';

/** 0건이던 조합 검색 (사용자 2026-12-26) */
const catalog = bundledCatalog();
const search = (q: string) => searchAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).quick.groups.map((g) => [g.item.code, g.quality, g.unique?.key, g.hits.map((h) => h.rule.id)]);
const items = (q: string) => [...new Set(search(q).quick.groups.map((g) => g.item.code))];

describe('베이스 이름 일부 + 소켓 수', () => {
  it('정식 이름과 같은 결과 (붙여 써도, 순서를 바꿔도)', () => {
    for (const [q, want] of [['버서커 6솟', '버서커 액스 6솟'], ['버서커6솟', '버서커 액스 6솟'], ['6솟 버서커', '버서커 액스 6솟'], ['더스크 4솟', '더스크 슈라우드 4솟'], ['매직 더스크 4솟', '매직 더스크 슈라우드 4솟']] as const) {
      expect(shape(want).length, want).toBeGreaterThan(0);
      expect(shape(q), q).toEqual(shape(want));
    }
  });
  it('여러 베이스에 맞으면 규칙이 있는 베이스를 모두', () => {
    expect(items('콜로 6솟')).toEqual(['7gd']);
    expect(items('플레이트 4솟').length).toBeGreaterThan(6);
    expect(items('플레이트 4솟')).toContain('utp');
  });
  it('베이스가 하나인데 맞는 규칙이 없으면 조건을 알린다', () => {
    expect(search('더스크 6솟').quick).toMatchObject({ items: [{ code: 'uui' }], groups: [], combined: { conditions: ['6솟'] } });
  });
  it('소켓 수가 없거나 한 글자면 찾지 않는다', () => {
    for (const q of ['쌍패 모너', '버 6솟']) expect(search(q).notFound, q).toBe(true);
  });
});

describe('힘', () => {
  it('힘을 요구하는 규칙만', () => {
    for (const q of ['힘', '힘 주얼', '주얼 힘', '힘 반지', '힘 벨트']) {
      const hits = search(q).quick.groups.flatMap((g) => g.hits);
      expect(hits.length, q).toBeGreaterThan(0);
      for (const h of hits) expect(h.rule.wanted.some((w) => w.stat === 'strength'), `${q} ${h.rule.id}`).toBe(true);
    }
  });
});
