import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

it('매직 엘리드루 뚜껑은 카드 한 장, 피 60 은 필수, 선호 스킬은 허리케인·회오리 갑옷 다음에 회색곰·광포한 늑대 (사용자 2026-12-28)', () => {
  const found = items('매직 드루 뚜껑').filter((x) => x.card && slotTexts(x.card).flat().some((t) => t.includes('회오리바람')));
  expect(found.map((x) => x.title)).toEqual(['엘리드루']);
  expect(slotTexts(found[0]!.card!)).toEqual([
    ['접두 1개', '원소 3 [가이아]', '드루이드 2 [대변인의]'],
    ['접미 1개', '피 60 [거수의]'],
    ['스태프 최대 3개', '회오리바람 3', '- 허리케인   회오리 갑옷', '- 회색곰 소환   광포한 늑대 소환'],
    ['소켓', '2소켓(L)'],
  ]);
  expect(items('엘리드루').map((x) => x.title)).toContain('엘리드루');
});
