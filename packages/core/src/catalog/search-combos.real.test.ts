import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise } from './appraise-search';

/** 0건이던 조합 검색 (사용자 2026-12-26) */
const catalog = bundledCatalog();
const search = (q: string) => searchAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).quick.groups.map((g) => [g.item.code, g.quality, g.unique?.key, g.hits.map((h) => h.rule.id)]);
const items = (q: string) => [...new Set(search(q).quick.groups.map((g) => g.item.code))];

describe('직업 이름 + 아이템', () => {
  const same = (q: string, want: string) => {
    expect(shape(want).length, want).toBeGreaterThan(0);
    expect(shape(q), q).toEqual(shape(want));
  };
  it('전용 종류는 직업 이름을 떼고 찾는다', () => {
    for (const [q, want] of [['소서 오브', '오브'], ['네크 원드', '원드'], ['어쌔 클로', '클로'], ['팔라 셉터', '셉터'], ['소서 지팡이', '지팡이'], ['소서오브', '오브']] as const) same(q, want);
  });
  it('공용 종류는 전용 쪽만', () => {
    for (const [q, want] of [['팔라 방패', '팔라딘 방패'], ['팔라방패', '팔라딘 방패'], ['방패 팔라', '팔라딘 방패'], ['아마 활', '아마존 활'], ['아마활', '아마존 활'], ['워록 방패', '마도서'], ['악술 방패', '마도서']] as const) same(q, want);
  });
  it('등급·소켓 수·옵션과 함께', () => {
    for (const [q, want] of [['매직 팔라 방패', '매직 팔라딘 방패'], ['팔라 방패 4솟', '팔라딘 방패 4솟'], ['4솟 팔라방패', '팔라딘 방패 4솟'], ['올레 팔라 방패', '올레 팔라딘 방패']] as const) same(q, want);
  });
  it('원래 나오던 것은 바꾸지 않고, 그 직업과 상관없는 아이템은 찾지 않는다', () => {
    for (const q of ['바바 투구', '드루 투구', '네크 방패', '네크 아뮬']) expect(search(q).input, q).toBe(q);
    for (const q of ['소서 반지', '팔라딘 활']) expect(search(q).notFound, q).toBe(true);
  });
});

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
