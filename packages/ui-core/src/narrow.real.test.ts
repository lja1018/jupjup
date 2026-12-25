import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string, mode: DisplayMode = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode });
const labels = (query: string) => screen(query).narrow?.options.map((x) => x.action.label);

describe('넓은 검색어를 등급으로 좁히기', () => {
  it('방패·투구: 결과가 있는 등급마다 한 줄', () => {
    expect(labels('방패')).toEqual(expect.arrayContaining(['매직 방패', '레어 방패', '노멀 방패', '상급 방패', '세트 방패', '유니크 방패']));
    // 성립하는 규칙이 없는 등급은 두지 않는다
    expect(labels('방패')).not.toContain('크래프트 방패');
    expect(labels('뚜껑')).toContain('크래프트 뚜껑');
    expect(labels('에테 방패')).toContain('매직 에테 방패');
  });

  it('고르면 그 등급 결과만 나오고, 줄 수가 맞고, 다시 좁히는 줄은 없다', () => {
    for (const query of ['방패', '뚜껑', 'ㅂㅍ'])
      for (const { action, count, card } of screen(query).narrow!.options) {
        const next = screen(action.payload);
        const lines = next.groups.reduce((n, g) => n + (g.empty ? 1 : g.items.length + (g.compare ? 1 : 0)), 0);
        expect(count, action.payload).toBe(`${lines}줄`);
        expect(next.groups.some((g) => g.items.length), action.payload).toBe(true);
        expect(next.groups.length, action.payload).toBeLessThan(screen(query).groups.length);
        expect(next.narrow, action.payload).toBeUndefined();
        expect(card.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r[0]!.text) : []))).toEqual(next.groups.map((g) => g.header.title));
      }
  });

  it('좁은 검색어는 그대로', () => {
    for (const query of ['', '장갑', '활', '창', '팔라딘 방패', '모너크', '매직 방패', '수수께끼', '없는아이템']) expect(screen(query), query).not.toHaveProperty('narrow');
  });

  it('언어를 바꿔도 검색어는 같다', () => {
    const payloads = (mode: DisplayMode) => screen('방패', mode).narrow!.options.map((x) => x.action.payload);
    expect(payloads('en')).toEqual(payloads('ko'));
  });
});
