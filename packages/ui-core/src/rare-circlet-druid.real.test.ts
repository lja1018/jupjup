import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts, useTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

describe('레어 써클릿 드루 (사용자 2026-12-31)', () => {
  it('카드 한 장: 드루이드 2 + 2소켓에 패캐나 달려, 선호는 공통으로 한 번만', () => {
    const drus = items('레어 써클릿').filter((x) => x.title === '드루');
    expect(drus).toHaveLength(1);
    expect(slotTexts(drus[0]!.card!)).toEqual([
      ['접두 최대 3개', '드루이드 2   2소켓', '- 올레 20   렙당어레'],
      ['접미 최대 3개', '패캐 20 / 달려 30', '- 민 20   힘 30   피 60   중감 75'],
    ]);
    expect(useTexts(drus[0]!.card!)).toEqual([]);
  });
  it('직업 이름으로 찾는다: 레어만, 등급 없이는 매직과 함께', () => {
    expect(items('레어 드루 써클릿').map((x) => x.title)).toEqual(['드루']);
    expect(items('드루 써클릿').map((x) => x.title)).toEqual(['드루', '드루']);
  });
});
