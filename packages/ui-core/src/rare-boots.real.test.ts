import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';
import type { Card } from './layout';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const card = (title: string) => items('레어 부츠').find((x) => x.title === title)!.card!;
const noteTexts = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));

it('레지 부츠: 선호는 단일레지 30↑ 하나로, 사용처는 직업마다 한 줄 (사용자 2027-01-01)', () => {
  expect(slotTexts(card('레지 부츠'))).toEqual([
    ['접두 최대 3개', '레지합 80↑ (120)', '- 단일레지 30↑ (40)   마나 40'],
    ['접미 최대 3개', '달려 30', '- 패힛 10   민 9   중감 25   라회 5   빙감'],
  ]);
  expect(noteTexts(card('레지 부츠')).map((x) => x.split(':')[0])).toEqual(['레지 부츠 사용처', '- 자벨마', '- 소서', '- 본넥']);
});

it('삥 부츠: 방상 200 선호, 레지 부츠 사용처는 나오지 않는다 (사용자 2027-01-01)', () => {
  expect(slotTexts(card('삥 부츠'))).toEqual([
    ['접두 최대 3개', '레지합(라레·콜레·포레) (120)', '- 방상 200'],
    ['접미 최대 3개', '달려 30   삥 80', '- 민 9   매찬 25'],
  ]);
  expect(noteTexts(card('삥 부츠'))).toEqual(['삥은 80에 가까울수록, 레지는 많을수록 좋음', '파레는 왜성이 담당해서 제외', '냉기 피해가 붙으면 안 됨', '패힛은 훨윈드에 영향이 없어 의미 없음']);
});

it.each(['자벨마 부츠', '본넥 부츠'])('"%s" 로 레지 부츠를 찾는다', (query) => {
  expect(items(query).map((x) => x.key)).toEqual(['rare-boots-frw30-res80']);
});
