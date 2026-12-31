import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

it('레어 엘리드루 뚜껑은 드루이드 2·회오리바람·허리케인·피 40·2소켓이 필수, 원소 2 는 없음 (사용자 2026-12-31)', () => {
  const found = items('레어 드루 뚜껑').filter((x) => x.title === '엘리드루');
  expect(found.map((x) => slotTexts(x.card!))).toEqual([
    [
      ['접두 최대 3개', '드루이드 2   2소켓'],
      ['접미 최대 3개', '피 40'],
      ['스태프 최대 3개', '회오리바람 3   허리케인 3', '- 회오리 갑옷', '- 회색곰 소환   광포한 늑대 소환'],
    ],
  ]);
});

it('매직 소환드루 뚜껑은 카드 한 장, 스킬 셋과 피 60 이 필수 (사용자 2026-12-31)', () => {
  const found = items('소환드루');
  expect(found.map((x) => x.title)).toEqual(['소환드루']);
  expect(slotTexts(found[0]!.card!)).toEqual([
    ['접두 1개', '소환 3 [지킴이의]', '드루이드 2 [대변인의]'],
    ['접미 1개', '피 60 [거수의]'],
    ['스태프 최대 3개', '회색곰 소환 3   광포한 늑대 소환 3   울버린의 심장 3'],
    ['소켓', '2소켓(L)'],
  ]);
});

it('룩 메모는 노말·매직·레어 드루 뚜껑 카드 모두에 한 번씩 (사용자 2026-12-31)', () => {
  for (const q of ['노말 드루 뚜껑', '매직 드루 뚜껑', '레어 드루 뚜껑']) {
    const found = items(q);
    expect(found.length, q).toBeGreaterThan(0);
    for (const x of found) expect(JSON.stringify(x.card).split('룩은 앤틀러스').length - 1, `${q} ${x.title}`).toBe(1);
  }
});
