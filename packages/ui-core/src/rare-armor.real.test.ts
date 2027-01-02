import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const cards = (query: string) =>
  appraiseScreen(bundledCatalog(), { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items.map((i) => i.card!));

describe('레어 갑옷 질딘 PK (사용자 2027-01-01)', () => {
  it('필수는 에테 + 내회 + 2소켓 + 방상 200, 선호는 패힛·리콰·피', () => {
    expect(cards('레어 갑옷').map(slotTexts)).toEqual([
      [['접두 최대 3개', '방상 200   2소켓'], ['접미 최대 3개', '내회', '- 패힛 24   리콰 -30%   피 60'], ['기타', '에테']],
    ]);
  });
  it('리콰를 함께 검색해도 나머지 선호(패힛·피)가 남는다', () => {
    expect(cards('레어 갑옷 리콰').map(slotTexts)).toEqual([
      [['접두 최대 3개', '방상 200   2소켓'], ['접미 최대 3개', '내회   리콰 -30%', '- 패힛 24   피 60'], ['기타', '에테']],
    ]);
  });
});
