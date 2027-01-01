import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko', narrowBy: false }).groups.filter((g) => g.kind === 'item').flatMap((g) => g.items);

describe('레어 벨트 (사용자 2026-12-31)', () => {
  const cards = items('레어 벨트');

  it('카드 네 장, 옵션은 붙는 자리에 한 번씩', () => {
    expect(cards.map((x) => [x.title, slotTexts(x.card!)])).toEqual([
      ['패힛 벨트', [['접두 최대 3개', '단일레지 30 3줄'], ['접미 최대 3개', '패힛 24', '- 힘 30   피 60   중감 25']]],
      ['레지 벨트', [['접두 최대 3개', '단일레지 30 3줄'], ['접미 최대 3개', '힘 30   피 60   중감 25']]],
      ['삥 벨트', [['접두 최대 3개', '단일레지 30 3줄'], ['접미 최대 3개', '삥 80   힘 30   피 60']]],
      ['극딮 벨트', [['접두 최대 3개', '방상 200'], ['접미 최대 3개', '내회   힘 30   피 60'], ['기타', '에테']]],
    ]);
  });

  it('메모', () => {
    expect(cards.map((x) => x.card!.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : [])))).toEqual([
      ['크래프트 캐스터/상악 벨트에 밀림'],
      [],
      ['파레는 왜성이 담당', '패힛은 의미 없음 (훨윈드는 패힛 영향 없음)', '골드랩에 밀려 잘 안 쓰임'],
      [],
    ]);
  });

  it('이름으로 검색', () => {
    for (const use of ['패힛 벨트', '레지 벨트', '극딮 벨트']) expect(items(use).map((x) => x.title), use).toEqual([use]);
    expect(items('레어 삥 벨트').map((x) => x.title)).toEqual(['삥 벨트']);
  });
});
