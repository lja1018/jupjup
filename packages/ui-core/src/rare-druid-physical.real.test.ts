import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

it('레어 물리드루 뚜껑은 드루이드 2 만 인정하고 모두 필수, 선호 없음 (사용자 2026-12-31)', () => {
  const found = items('레어 드루 뚜껑').filter((x) => x.title === '물리드루');
  expect(found).toHaveLength(1);
  expect(slotTexts(found[0]!.card!)).toEqual([
    ['접두 최대 3개', '드루이드 2   렙당어레   2소켓'],
    ['접미 최대 3개', '피 40'],
    ['스태프 최대 3개', '분노 3   울버린의 심장 3'],
  ]);
  expect(JSON.stringify(found[0]!.card)).toContain('탈태에 밀려서 다 붙지 않으면 잘 안씀');
});

it("'물리드루' 로 찾으면 매직과 레어가 한 장씩 나온다", () => {
  expect(items('물리드루').map((x) => x.title)).toEqual(['물리드루', '물리드루']);
});
