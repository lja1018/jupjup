import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const warlock = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.filter((g) => g.key.endsWith(':rare'))
    .flatMap((g) => g.items)
    .filter((x) => x.title === '악술');

describe('레어 써클릿 악술 (사용자 2026-12-31)', () => {
  it('필수는 악술 2 + 패캐 20 + 2소켓, 나머지는 선호', () => {
    const cards = warlock('레어 써클릿');
    expect(cards).toHaveLength(1);
    expect(slotTexts(cards[0]!.card!)).toEqual([
      ['접두 최대 3개', '악마술사 2   2소켓', '- 올레 20'],
      ['접미 최대 3개', '패캐 20', '- 달려 30   힘 30   민 20   피 60   중감 75'],
    ]);
  });
  it('직업 이름으로 찾는다', () => {
    for (const q of ['악술 써클릿', '레어 악술 써클릿', '워록 써클릿']) expect(warlock(q), q).toHaveLength(1);
  });
  it('악술은 직업 이름이다 (악마 기술이 아님). 워록으로 찾아도 같다', () => {
    const found = (query: string) =>
      appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.map((g) => [g.key, g.items.map((x) => x.title)] as const);
    const sorted = (query: string) => found(query).sort((a, b) => a[0].localeCompare(b[0]));
    for (const item of ['', ' 써클릿', ' 아뮬', ' 마도서', ' 단검', ' 방패']) expect(sorted(`워록${item}`), item).toEqual(sorted(`악술${item}`));
    expect(found('악술 마도서')).toContainEqual(['type:grim:magic', ['악마 악술', '혼돈 악술', '기괴 악술']]);
    expect(found('악술 참')).toEqual([]);
  });
});
