import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

it('매직 물리드루(변신) 뚜껑은 카드 한 장, 분노·울버린의 심장·피 60 필수에 선호 없음 (사용자 2026-12-28)', () => {
  const found = items('매직 드루 뚜껑').filter((x) => x.title === '물리드루');
  expect(found.map((x) => x.title)).toEqual(['물리드루']);
  // 선호가 없어도 접두가 '다음 중 하나' 로 빠지지 않는다
  expect(found[0]!.subtitle).toBe('변신 3 또는 드루이드 2 + 피 60 + 분노 3↑ + 울버린의 심장 3↑ + 2소켓');
  expect(slotTexts(found[0]!.card!)).toEqual([
    ['접두 1개', '변신 3 [공동의]', '드루이드 2 [대변인의]'],
    ['접미 1개', '피 60 [거수의]'],
    ['스태프 최대 3개', '분노 3   울버린의 심장 3'],
    ['소켓', '2소켓(L)'],
  ]);
  expect(JSON.stringify(found[0]!.card)).toContain('탈태에 밀려서 다 붙지 않으면 잘 안씀');
});

it('매직 불드루 뚜껑 메모 (사용자 2026-12-28)', () => {
  const [fire] = items('매직 드루 뚜껑').filter((x) => x.title === '불드루');
  expect(JSON.stringify(fire!.card)).toContain('꺼불에 밀려서 다 붙지 않으면 잘 안씀');
});

it('선호 없이 접두만 다른 용도는 전체 비교에도 접두가 나온다', () => {
  const [group] = appraiseScreen(catalog, { query: '매직 드루 뚜껑', rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
  const compare = JSON.stringify(group!.compare!.card).replace(/\u00a0/g, '').replace(/ +/g, ' ');
  expect(compare).toContain('변신 3 드루이드 2');
  expect(compare).not.toContain('다른 옵션 하나가 더 필요');
});
