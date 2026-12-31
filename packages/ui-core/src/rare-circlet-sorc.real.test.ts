import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

describe('레어 써클릿 소서 (사용자 2026-12-31)', () => {
  it('필수는 2스킬·2소켓·패캐 20, 선호는 옵션마다 한 번씩, 메모 없음', () => {
    const card = items('레어 써클릿').find((x) => x.title === '소서')!.card!;
    expect(slotTexts(card)).toEqual([
      ['접두 최대 3개', '원소술사 2   2소켓', '- 올레 20   마나 90'],
      ['접미 최대 3개', '패캐 20', '- 힘 30   달려 30   민 20   중감 75   피 60'],
    ]);
    expect(card.blocks.filter((b) => b.kind === 'notes')).toEqual([]);
  });
  it('직업 이름으로 찾는다', () => {
    for (const q of ['레어 소서 써클릿', '레어 써클릿 소서']) expect(items(q).map((x) => x.title), q).toEqual(['소서']);
    expect(items('소서 써클릿')).toHaveLength(2);
  });
  it("'써클' 만 써도 써클릿과 같다: 직업·등급·소켓 수와 함께, 붙여 써도", () => {
    const found = (q: string) => items(q).map((x) => x.key);
    for (const q of ['써클릿', '소서 써클릿', '레어 소서 써클릿', '레어 써클릿 소서', '드루 써클릿', '소서써클릿', '3솟 써클릿', '써클릿 3솟']) {
      expect(found(q).length, q).toBeGreaterThan(0);
      for (const short of ['써클', '서클']) expect(found(q.replace('써클릿', short)), `${q} → ${short}`).toEqual(found(q));
    }
  });
});
