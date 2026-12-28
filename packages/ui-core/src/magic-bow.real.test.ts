import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const slots = (query: string) => items(query).map((x) => slotTexts(x.card!));

describe('매직 활·쇠뇌 (사용자 2026-12-28)', () => {
  const AFFIXES = [
    ['접두 1개', '증뎀 300 [잔혹한]'],
    ['접미 1개', '앰플 [피해 증폭의]', '공속 20 [날렵함의]', '맥뎀 63 [도축의]'],
  ];
  const SOCKETS = ['소켓', '2소켓(L)'];
  it.each(['매직 쉐도우 보우', '매직 쇠뇌'])('%s: 증뎀 300 + 접미 하나 + 2소켓', (query) => {
    expect(slots(query)).toEqual([[...AFFIXES, SOCKETS]]);
  });
  it.each(['매직 메이트리어컬 보우', '매직 그랜드 메이트런 보우', '매직 아마존 활'])('%s: 활과 쇠뇌 3 도 필수, 일반 활 카드는 나오지 않는다', (query) => {
    expect(slots(query)).toEqual([[...AFFIXES, ['오토', '활과 쇠뇌 3'], SOCKETS]]);
  });
  it.each(['매직 숏보우', '매직 고딕 보우', '매직 발리스타'])('%s: 엘리트가 아니면 규칙이 없다', (query) => {
    expect(items(query)).toEqual([]);
  });
});
