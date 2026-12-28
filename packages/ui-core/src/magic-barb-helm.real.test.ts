import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';
import type { Card } from './layout';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const LOOK = '룩은 슬레이어 가드 류 선호 (필수 아님)';
const THREE = '3소켓 + 피 100 + 전투 지시 3↑ + 아이템 발견 3↑';

describe('매직 바바 투구 (사용자 2026-12-28)', () => {
  it('일반 투구와 3솟 투구 두 장. 아이템 발견은 둘 다 필수, 용도는 없음', () => {
    const [plain, three, ...rest] = items('매직 바바 뚜껑');
    expect(rest).toEqual([]);
    expect([plain!.title, three!.title]).toEqual(['함성 3 또는 야만용사 2 + 전투 지시 3↑ + 아이템 발견 3↑', THREE]);
    expect(slotTexts(plain!.card!)).toEqual([
      ['접두 1개', '함성 3 [메아리치는]', '야만용사 2 [광전사의]'],
      ['접미 1개', '- 피 100 [고래의]'],
      ['스태프 최대 3개', '전투 지시 3   아이템 발견 3', '- 외침', '- 철갑 피부   속도 증가   타고난 저항'],
      ['소켓', '- 2소켓(L)'],
    ]);
    expect(memo(plain!.card!)).toEqual([LOOK]);
    expect(slotTexts(three!.card!)).toEqual([
      ['접두 1개', '3소켓 [장인의]'],
      ['접미 1개', '피 100 [고래의]'],
      ['스태프 최대 3개', '전투 지시 3   아이템 발견 3', '- 외침', '- 철갑 피부   타고난 저항'],
    ]);
    expect(memo(three!.card!)).toEqual(['3솟엔 주로 렘 작', LOOK]);
  });
  it('"렘작" 은 3솟 투구만', () => {
    expect(items('렘작').map((x) => x.title)).toEqual([THREE]);
  });
});
