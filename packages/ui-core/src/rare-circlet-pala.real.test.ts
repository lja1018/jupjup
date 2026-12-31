import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts, useTexts } from './card-text.test-helper';

const groups = (query: string) => appraiseScreen(bundledCatalog(), { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
const items = (query: string) => groups(query).filter((g) => g.key === 'type:circ:rare').flatMap((g) => g.items);

describe('레어 써클릿 팔라 (사용자 2026-12-31)', () => {
  it('팔라 써클릿: 패캐 카드와 렙당 어레 카드', () => {
    for (const q of ['팔라 써클릿', '레어 팔라 써클릿'])
      expect(items(q).map((x) => [x.title, slotTexts(x.card!)]), q).toEqual([
        ['팔라', [['접두 최대 3개', '성기사 2   2소켓', '- 올레 20   렙당어레'], ['접미 최대 3개', '패캐 20', '- 달려 30   민 20   힘 30   피 60   중감 75']]],
        ['PK 팔라', [['접두 최대 3개', '성기사 2   렙당어레   2소켓'], ['접미 최대 3개', '- 힘 30   민 20   피 60']]],
      ]);
  });
  it('레어 써클릿 전체에서는 PK 팔라가 렙당 어레 카드의 다른 용도로', () => {
    const all = items('레어 써클릿');
    expect(all.map((x) => x.title)).toContain('팔라');
    expect(all.map((x) => x.title)).not.toContain('PK 팔라');
    expect(useTexts(all.find((x) => x.title === '렙당 어레')!.card!).map((x) => x.slice(0, 2))).toContainEqual(['PK 팔라', '성기사 2 · 렙당어레 · 2소켓']);
  });
  it('질딘으로 찾으면 렙당 어레 카드, 팔라 방패·셉터 검색에는 끼어들지 않는다', () => {
    expect(items('질딘 써클릿').map((x) => x.title)).toEqual(['렙당 어레']);
    expect(items('PK 팔라').map((x) => x.title)).toEqual(['PK 팔라']);
    for (const q of ['팔라 방패', '팔라 셉터']) expect(items(q), q).toEqual([]);
  });
});
