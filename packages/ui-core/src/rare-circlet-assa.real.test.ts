import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const groups = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;

describe('레어 써클릿 어쌔 (사용자 2026-12-31)', () => {
  it('필수 2스킬 + 패캐 20 + 2소켓, 나머지는 선호', () => {
    const items = groups('레어 어쌔 써클릿').flatMap((g) => g.items);
    expect(items.map((x) => x.title)).toEqual(['어쌔']);
    expect(slotTexts(items[0]!.card!)).toEqual([
      ['접두 최대 3개', '암살자 2   2소켓', '- 올레 20   렙당어레'],
      ['접미 최대 3개', '패캐 20', '- 달려 30   민 20   힘 30   피 60   중감 75'],
    ]);
  });
  it('등급 없이 찾으면 매직과 레어가 함께, 써클릿류 모두에서 나온다', () => {
    expect(groups('어쌔 써클릿').map((g) => g.key)).toEqual(['type:circ:magic', 'type:circ:rare']);
    for (const q of ['레어 써클릿', '레어 코로니트', '레어 티아라', '레어 다이어뎀']) expect(groups(q).flatMap((g) => g.items.map((x) => x.title)), q).toContain('어쌔');
  });
});
