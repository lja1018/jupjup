import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts, useTexts } from './card-text.test-helper';

const groups = (query: string) => appraiseScreen(bundledCatalog(), { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
const items = (query: string) => groups(query).filter((g) => g.key === 'type:circ:rare').flatMap((g) => g.items);

describe('레어 써클릿 바바 (사용자 2026-12-31)', () => {
  it('바바 써클릿: 패캐 카드와 렙당 어레 카드', () => {
    expect(items('바바 써클릿').map((x) => [x.title, slotTexts(x.card!)])).toEqual([
      ['바바', [['접두 최대 3개', '야만용사 2   2소켓', '- 올레 20   렙당어레'], ['접미 최대 3개', '패캐 20', '- 달려 30   힘 30   민 20   피 60   중감 75']]],
      ['PK 바바', [['접두 최대 3개', '야만용사 2   렙당어레   2소켓'], ['접미 최대 3개', '- 달려 30   패캐 20   힘 30   민 20   피 60']]],
    ]);
  });
  it('레어 써클릿 전체에서는 PK 바바가 렙당 어레 카드의 다른 용도로', () => {
    const all = items('레어 써클릿');
    expect(all.map((x) => x.title)).not.toContain('PK 바바');
    expect(useTexts(all.find((x) => x.title === '렙당 어레')!.card!)).toContainEqual(['PK 바바', '야만용사 2 · 렙당어레 · 2소켓', '선호: 달려 30   패캐 20   힘 30   민 20   피 60']);
  });
  it('바바 투구 검색에는 끼어들지 않고, PK 를 쓰면 찾는다', () => {
    for (const q of ['바바 헬멧', '바바 투구', '레어 바바 뚜껑']) {
      expect(groups(q).map((g) => g.key), q).toContain('type:phlm:rare');
      expect(items(q), q).toEqual([]);
    }
    expect(items('PK 바바').map((x) => x.title)).toEqual(['PK 바바']);
    expect(items('PK 써클릿').map((x) => x.title)).toContain('PK 바바');
  });
});
