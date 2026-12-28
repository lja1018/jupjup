import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const ring = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.find((g) => g.key === 'type:ring:magic')!;
const card = (query: string) => ring(query).items[0]!.card!;
const rows = (query: string) =>
  card(query).blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.map((r) => [r.heads?.map((h) => h.text).join(' ') ?? r.label, ...r.required.flatMap((l) => l.cells.map((c) => c.text))]) : []));
const memo = (query: string) => card(query).blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const COMMON = ['실질적으로는 매찬링, 패캐+@(특히 올레)링을 주로 사용', '어레+@ 반지는 레이븐 프로스트가 있어 잘 안 쓰임', '불꽃 모양(그래픽)이 가장 인기'];

describe('매직 반지 (사용자 2026-12-28: 부적과 같은 방식)', () => {
  it('카드 한 장에 모든 조합, 인기 조합 3개에 ★', () => {
    expect(ring('매직 반지').items.map((x) => x.title)).toEqual(['매직 반지']);
    expect(ring('매직 반지').compare).toBeUndefined();
    expect(rows('매직 반지')).toEqual([
      ['패캐 10', '단일레지 30', '★ 올레 15', '★ 마나 120', '매찬 15'],
      ['매찬 25', '단일레지 30', '올레 15', '마나 120', '어레 120'],
      ['힘 20 민 20 에너지 20', '매찬 15'],
      ['맥뎀 4 마흡 6 민뎀 13 라흡 8', '어레 120'],
      ['단독', '★ 매찬 40'],
    ]);
    expect(memo('매직 반지')).toEqual([...COMMON, '패캐 10 + 마나 120: 바하무트링']);
  });
  it('옵션을 함께 검색하면 해당하는 줄만, ★ 는 인기 조합에만', () => {
    expect(rows('매직 반지 올레')).toEqual([['패캐 10', '★ 올레 15'], ['매찬 25', '올레 15']]);
    expect(memo('매직 반지 올레')).toEqual(COMMON);
  });
  it('바하무트링 = 패캐 10 + 마나 120', () => {
    expect(rows('바하무트링')).toEqual([['패캐 10', '★ 마나 120']]);
  });
});
