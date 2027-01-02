import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const card = (title: string) => items('레어 오브').find((x) => x.title === title)!.card!;
const COMMON = '마력 보호막   냉기 갑옷   오한 갑옷   얼어붙은 갑옷   뇌우';

describe('레어 오브 (사용자 2027-01-02)', () => {
  it('속성마다 카드 한 장', () => {
    expect(items('레어 오브').map((x) => x.title)).toEqual(['냉기', '화염', '번개', '인챈봉']);
  });
  it.each([
    ['냉기', '얼음 보주 3   눈보라 3   냉기 숙련 3', '서릿발'],
    ['화염', '화염구 3   운석 낙하 3   화염 숙련 3', '마법부여'],
    ['번개', '번개 3   연쇄 번개 3   번개 숙련 3', '번개 파장'],
  ])('%s: 필수 스킬 3개로 자리가 차도 선호 스킬을 보이고, 마나는 접두와 오토에 각각', (use, required, skill) => {
    expect(slotTexts(card(use))).toEqual([
      ['접두 최대 3개', '원소술사 2   2소켓', '- 마나 (90)'],
      ['접미 최대 3개', '패캐 20'],
      ['스태프 최대 3개', required, `- ${skill}   ${COMMON}`],
      ['오토', '- 마나 (60)   피 (40)'],
    ]);
  });
  it('인챈봉에도 공통 선호 스킬', () => {
    expect(slotTexts(card('인챈봉'))).toEqual([
      ['접두 최대 3개', '원소술사 2', '- 2소켓'],
      ['스태프 최대 3개', '마법부여 3', `- 화염 숙련   ${COMMON}`],
    ]);
  });
});
