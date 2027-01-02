import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const cards = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.flatMap((g) => g.items)
    .map((x) => [x.title, ...slotTexts(x.card!)]);

describe('레어 활·쇠뇌 (사용자 2027-01-02)', () => {
  const SUFFIX = ['접미 최대 3개', '앰플   공속 20'];
  const ED = ['극증', ['접두 최대 3개', '증뎀 450   2소켓'], SUFFIX];
  const FOOLS = ['풀스', ['접두 최대 3개', '풀스옵   증뎀 300   2소켓'], SUFFIX];
  const AUTO = ['오토', '활과 쇠뇌 2'];
  it.each(['레어 히드라 보우', '레어 숏보우', '레어 쇠뇌'])('%s: 극증·풀스 두 장, 네 옵션 모두 필수', (query) => {
    expect(cards(query)).toEqual([ED, FOOLS]);
  });
  it.each(['레어 아마존 활', '레어 메이트리어컬 보우'])('%s: 오토 옵션 활과 쇠뇌 2 도 필수 (레어는 2 가 최대), 일반 활 카드는 나오지 않는다', (query) => {
    expect(cards(query)).toEqual([[...ED, AUTO], [...FOOLS, AUTO]]);
  });
  it('레어 활: 일반 활과 아마존 활이 함께 나온다', () => {
    expect(cards('레어 활')).toEqual([ED, FOOLS, [...ED, AUTO], [...FOOLS, AUTO]]);
  });
});
