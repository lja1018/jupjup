import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

it.each(['레어 불드루', '레어 화염드루'])('"%s": 드루이드 2·2소켓·피 40·화산 3·아마겟돈 3 이 모두 필수 (사용자 2026-12-31)', (query) => {
  const found = items(query);
  expect(found.map((x) => x.title)).toEqual(['불드루']);
  expect(found[0]!.subtitle).toBe('드루이드 2 + 2소켓 + 피 40 + 화산 3↑ + 아마겟돈 3↑');
  expect(slotTexts(found[0]!.card!)).toEqual([
    ['접두 최대 3개', '드루이드 2   2소켓'],
    ['접미 최대 3개', '피 40'],
    ['스태프 최대 3개', '화산 3   아마겟돈 3', '- 균열', '- 회오리 갑옷   회색곰 소환   광포한 늑대 소환'],
  ]);
  expect(JSON.stringify(found[0]!.card)).toContain('꺼불에 밀려서 다 붙지 않으면 잘 안씀');
});
