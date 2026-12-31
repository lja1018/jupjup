import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

it('매직 원드: 본넥 카드 한 장, 메모는 순백에 밀린다는 한 줄만 (사용자 2026-12-31)', () => {
  const items = appraiseScreen(bundledCatalog(), { query: '매직 원드', rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
  expect(items.map((x) => x.title)).toEqual(['본넥']);
  const card = items[0]!.card!;
  expect(slotTexts(card)).toEqual([
    ['접두 1개', '독과 뼈 3 [맹독]'],
    ['접미 1개', '패캐 20 [마술사의]'],
    ['스태프 최대 3개', '뼈 창 3   뼈 영혼 3'],
  ]);
  expect(card.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []))).toEqual(['매직 원드는 순백(룬워드)에 밀려 사용하지 않음']);
});
