import { parseRules, type Rule, type TypeNote } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { storedRules, userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';
import type { Card } from './layout';
import { withoutAffixNames } from './slot-table';

const catalog = bundledCatalog();
const items = (query: string, rules: Rule[] = userRules) => appraiseScreen(catalog, { query, rules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const card = (query: string, title: string, rules?: Rule[]) => items(query, rules).find((x) => x.title === title)!.card!;
/** 스태프 줄의 선호: 순위끼리 한 묶음 (띄운 자리에서 나눈다) */
const ranks = (c: Card) => {
  const row = c.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows : [])).find((r) => r.label === '스태프')!;
  return row.preferred.reduce<string[][]>((out, l) => {
    const texts = l.cells.map((x) => x.text);
    if (!out.length || l.apart) out.push(texts);
    else out.at(-1)!.push(...texts);
    return out;
  }, []);
};

describe('선호 순위는 간격으로 (사용자 2026-12-28)', () => {
  const FIRE = [['균열', '아마겟돈'], ['회오리 갑옷', '회색곰 소환', '광포한 늑대 소환']];

  it('매직 드루 뚜껑 불드루: 접두 둘이 카드 한 장, 선호는 두 묶음', () => {
    const c = card('매직 드루 뚜껑', '불드루');
    expect(slotTexts(c).slice(0, 2)).toEqual([['접두 1개', '드루이드 2 [대변인의]', '원소 3 [가이아]'], ['접미 1개', '피 60 [거수의]']]);
    expect(slotTexts(c)[2]!.slice(0, 2)).toEqual(['스태프 최대 3개', '화산 3']);
    expect(slotTexts(c)[3]).toEqual(['소켓', '2소켓(L)']);
    expect(ranks(c)).toEqual(FIRE);
    expect(ranks(withoutAffixNames(c))).toEqual(FIRE);
  });

  it.each(['화염드루', '매직 화염드루', '매직 불드루'])('"%s" 로도 찾는다', (query) => {
    expect(ranks(card(query, '불드루'))).toEqual(FIRE);
  });

  it('매직 셉터: 피스트딘·해머딘은 세 묶음', () => {
    const last = ['원기', '정화', '구원', '신성한 충격', '신성한 불꽃', '신성한 빙결'];
    expect(ranks(card('매직 셉터', '피스트딘'))).toEqual([['속죄', '선고'], ['광신', '열의', '신성한 빛줄기'], last]);
    expect(ranks(card('매직 셉터', '해머딘'))).toEqual([['속죄', '선고', '천상의 주먹'], ['광신', '열의'], last]);
  });

  it('켜지 않은 규칙은 묶음이 달라도 띄우지 않는다', () => {
    const off = userRules.map(({ ranked: _, ...r }) => r);
    expect(ranks(card('매직 셉터', '피스트딘', off))).toHaveLength(1);
  });

  it('묶음이 하나뿐인 규칙에는 켤 수 없다', () => {
    const { extras, ...rule } = storedRules.find((r) => r.id === 'magic-druid-pelt-dru2-volcano')!;
    expect(parseRules([{ ...rule, extras }]).ok).toBe(true);
    expect(parseRules([{ ...rule, extras: extras!.slice(0, 1) }]).ok).toBe(false);
  });
});
