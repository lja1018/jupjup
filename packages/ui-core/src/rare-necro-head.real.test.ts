import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const rare = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.filter((g) => g.key.endsWith(':rare'))
    .flatMap((g) => g.items);

describe('레어 네크 방패 (사용자 2026-12-31)', () => {
  it('독넥 한 장: 필수는 네크 2 + 2소켓 + 쌍패 + 맹독 확산 3, 메모 없음', () => {
    const cards = rare('레어 네크 방패');
    expect(cards.map((x) => x.title)).toEqual(['독넥']);
    expect(slotTexts(cards[0]!.card!)).toEqual([
      ['접두 최대 3개', '강령술사 2   2소켓', '- 올레 20'],
      ['접미 최대 3개', '쌍패', '- 피 40   패힛 17   중감 75'],
      ['스태프 최대 3개', '맹독 확산 3', '- 저항 감소   부활'],
    ]);
    expect(cards[0]!.card!.blocks.some((b) => b.kind === 'notes')).toBe(false);
  });
  it('용도로 찾는다. 본넥은 만들지 않음', () => {
    for (const q of ['독넥 방패', '레어 독넥 방패']) expect(rare(q), q).toHaveLength(1);
    expect(rare('레어 본넥 방패')).toHaveLength(0);
  });
});
