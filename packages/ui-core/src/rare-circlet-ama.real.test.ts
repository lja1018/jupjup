import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts, useTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

describe('레어 써클릿 아마존 (사용자 2026-12-31)', () => {
  it('카드 한 장: 아마존 2 + 2소켓에 달려·패캐·렙당어레 중 하나', () => {
    const amas = items('레어 써클릿').filter((x) => x.title === '아마존');
    expect(amas).toHaveLength(1);
    expect(slotTexts(amas[0]!.card!)).toEqual([
      ['접두 최대 3개', '아마존 2   2소켓'],
      ['접미 최대 3개', '- 힘 30   민 20'],
      ['조합 1개', '달려 30   패캐 20   렙당어레'],
    ]);
  });
  it('올레·중감은 달려·패캐 조합, 피는 렙당어레 조합에서만 선호', () => {
    expect(useTexts(items('레어 아마 써클릿')[0]!.card!)).toEqual([
      ['달려 30, 패캐 20', '선호: 올레 20   중감 75'],
      ['렙당어레', '선호: 피 60'],
    ]);
  });
  it('직업 이름으로 찾는다: 레어만, 등급 없이는 매직과 함께', () => {
    expect(items('레어 아마 써클릿').map((x) => x.title)).toEqual(['아마존']);
    expect(items('아마존 써클릿').map((x) => x.title)).toEqual(['아마존', '아마존']);
  });
});
