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
const card = (query: string, title: string) => items(query).find((x) => x.title === title)!.card!;
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));

describe('매직 오브·지팡이 (사용자 2026-12-28)', () => {
  const ELEMENTS = [
    ['냉기', '냉기 3 [빙하]', '얼음 보주 3   눈보라 3   냉기 숙련 3'],
    ['화염', '화염 3 [화산의]', '화염구 3   운석 낙하 3   화염 숙련 3'],
    ['번개', '번개 3 [강한]', '번개 3   연쇄 번개 3   번개 숙련 3'],
  ] as const;
  it.each(ELEMENTS)('%s: 접두는 원소술사 2 나 계열 3, 마나·피는 오브에서만 선호', (use, tab, skills) => {
    const head = [['접두 1개', '원소술사 2 [대천사의]', tab], ['접미 1개', '패캐 20 [마술사의]'], ['스태프 최대 3개', skills]];
    expect(slotTexts(card('매직 오브', use))).toEqual([...head, ['오토', '- 마나 (80)   피 (60)'], ['소켓', '2소켓(L)']]);
    expect(slotTexts(card('매직 지팡이', use))).toEqual([...head, ['소켓', '2소켓(L)']]);
    expect(memo(card('매직 지팡이', use))).toEqual([]);
  });
  it.each(['매직 오브', '매직 지팡이'])('%s: 용도마다 카드 한 장, 인챈봉은 합산 메모', (query) => {
    expect(items(query).map((x) => x.title)).toEqual(['냉기', '화염', '번개', '인챈봉']);
    expect(memo(card(query, '인챈봉'))).toContain('마법부여 합산 5 (화염 3이면 6)');
  });
});
