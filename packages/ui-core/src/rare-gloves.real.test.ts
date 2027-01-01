import { bundledCatalog } from '@jupjup/core/bundled';
import { typeLabel, type TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko', narrowBy: false }).groups.filter((g) => g.kind === 'item').flatMap((g) => g.items);

describe('레어 장갑 (사용자 2027-01-01)', () => {
  const cards = items('레어 장갑');

  it('카드 세 장: 기술은 한 줄에 하나씩, 힘·민은 " / " 없이', () => {
    expect(cards.map((x) => [x.title, slotTexts(x.card!)])).toEqual([
      ['스킬 장갑', [
        ['접두 최대 3개', '투창과 창 2', '활과 쇠뇌 2', '지속 효과와 마법 2', '무술 2', '- 단일레지 30'],
        ['접미 최대 3개', '공속 20', '- 마흡 3', '- 힘 15   민 15', '- 라흡 3   중감 25   빙감'],
      ]],
      ['레지 장갑', [['접두 최대 3개', '단일레지 30 3줄'], ['접미 최대 3개', '공속 20   힘 15   민 15']]],
      ['극딮 장갑', [['접두 최대 3개', '방상 200'], ['접미 최대 3개', '내회   공속 20   힘 15   민 15'], ['기타', '에테']]],
    ]);
  });

  it('모두 붙을 수 있는 개수면 하나면 되는 것은 " / " 그대로 (전투 주얼)', () => {
    expect(JSON.stringify(items(`레어 ${typeLabel(catalog, 'cjwl').ko}`).map((x) => x.card && slotTexts(x.card)))).toContain('힘 9   민 9 / 리콰 -15%');
  });

  it('메모', () => {
    expect(cards.map((x) => x.card!.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : [])))).toEqual([['요구 힘이 낮은 게 좋음'], [], ['방어력이 높은 게 좋음']]);
  });

  it('이름으로 검색', () => {
    for (const use of ['스킬 장갑', '극딮 장갑', '레어 레지 장갑']) expect(items(use).map((x) => x.title), use).toEqual([use.replace('레어 ', '')]);
  });
});
