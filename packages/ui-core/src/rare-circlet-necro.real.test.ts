import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const necro = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.filter((g) => g.key.endsWith(':rare'))
    .flatMap((g) => g.items)
    .filter((x) => x.title === '네크');

describe('레어 써클릿 네크 (사용자 2026-12-31)', () => {
  it('필수는 네크 2 + 패캐 20 + 2소켓, 나머지는 선호', () => {
    const cards = necro('레어 써클릿');
    expect(cards).toHaveLength(1);
    expect(slotTexts(cards[0]!.card!)).toEqual([
      ['접두 최대 3개', '강령술사 2   2소켓', '- 올레 20'],
      ['접미 최대 3개', '패캐 20', '- 달려 30   힘 30   민 20   피 60   중감 75'],
    ]);
  });
  it('직업 이름으로 찾는다', () => {
    for (const q of ['네크 써클릿', '레어 네크 써클릿']) expect(necro(q), q).toHaveLength(1);
  });
});
