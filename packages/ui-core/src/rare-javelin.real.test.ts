import { bundledCatalog } from '@jupjup/core/bundled';
import { validateRules, type TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const groups = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
const JAVELIN = [
  ['접두 최대 3개', '아마존 2', '풀스옵 · 증뎀 300 / 증뎀 450'],
  ['접미 최대 3개', '공속 40   마흡   수량 자동 회복'],
  ['오토', '투창과 창 2'],
  ['기타', '에테'],
];

describe('레어 자벨린 (사용자 2027-01-02)', () => {
  it('카드 한 장, 증뎀·풀스옵은 조합 줄이 아니라 접두 줄에', () => {
    for (const q of ['레어 자벨린', '레어 투창', '레어 아마존 투창', '레어 메이트리어컬 재벌린']) {
      const found = groups(q);
      expect(found.map((g) => g.key.split(':').at(-1)), q).toEqual(['rare']);
      expect(found[0]!.items.map((x) => slotTexts(x.card!)), q).toEqual([JAVELIN]);
    }
  });
  it('매직 카드 다음에 나온다', () => {
    expect(groups('자벨린').map((g) => g.key)).toEqual(['type:ajav:magic', 'type:ajav:rare']);
  });
  it('같은 표시: 레어 퀵 로로의 증뎀·풀스옵도 접두 줄에', () => {
    const lolo = groups('퀵 로로').find((g) => g.key.endsWith(':rare'))!.items[0]!;
    expect(slotTexts(lolo.card!)).toEqual([
      ['접두 최대 3개', '2소켓', '증뎀 450↑ / 풀스옵 · 증뎀 300'],
      ['접미 최대 3개', '공속 40   내회'],
      ['기타', '에테'],
    ]);
  });
  it('모든 조합이 실제로 붙는다', () => {
    expect(validateRules(catalog, userRules.filter((r) => r.id.startsWith('rare-amazon-javelin')))).toEqual([]);
  });
});
