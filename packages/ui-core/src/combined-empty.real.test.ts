import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' });

describe('조건 + 아이템 검색 안내', () => {
  it('맞는 규칙이 없으면 아이템과 조건을 알린다', () => {
    expect(screen('레어 쌍패 모너크')).toMatchObject({
      groups: [],
      empty: { title: '조건에 맞는 규칙 없음', description: '레어 모너크 — 등록된 규칙 중 이 조건에 맞는 것이 없습니다: 쌍패' },
    });
    // 규칙이 하위 종류(작은·큰·거대)에만 있는 부적도 '미등록' 이라고 하지 않는다
    expect(screen('4솟 부적').empty?.title).toBe('조건에 맞는 규칙 없음');
  });
  it('비슷한 이름 제안도 함께, 결과가 있는 것만', () => {
    expect(screen('노멀 라회 부츠').empty).toMatchObject({ title: '조건에 맞는 규칙 없음', suggestions: [{ payload: '라회 부츠' }] });
    expect(screen('라회 부츠').groups.length).toBeGreaterThan(0);
  });
  it('나머지 안내는 그대로', () => {
    expect(screen('없는말 모너크').empty?.title).toBe('찾는 아이템이 없습니다');
    expect(screen('블러드 검').empty?.title).toBe('조합법 없음');
    expect(screen('쌍패 모너크').empty).toBeUndefined();
  });
});
