import type { TypeNote } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import type { ResultItem, Section } from './layout';

const catalog = bundledCatalog();
const screen = (query: string, mode: 'ko' | 'both' | 'en' = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode });
const crafts = (query: string, mode?: 'ko' | 'both' | 'en') => screen(query, mode).groups.find((g) => g.kind === 'crafts')!;
const rows = (x: ResultItem, role: Section['role']) => x.detail.find((s) => s.role === role)?.rows ?? [];
const tags = (x: ResultItem) => rows(x, 'materials').map((r) => [r.text, r.tags!.map((y) => y.text)]);

describe('craft recipe group', () => {
  it('블러드 벨트: materials, usable bases, fixed options', () => {
    const g = crafts('블러드 벨트');
    expect(g.items).toHaveLength(1);
    const x = g.items[0]!;
    expect(x.title).toBe('블러드 허리띠');
    expect(tags(x)).toEqual([
      ['재료', ['매직 벨트', '주얼', '탈 룬', '최상급 루비']],
      ['가능한 베이스', ['벨트', '메쉬 벨트', '미스릴 코일']],
    ]);
    expect(rows(x, 'fixed').map((r) => r.text).join('\n')).toMatch(/1~3%[\s\S]*10~20/);
    expect(x.actions).toEqual([{ id: 'copy', label: '재료 복사', payload: '매직 벨트 + 주얼 + 탈 룬 + 최상급 루비' }]);
  });
  it('amulet: no base choice row', () => {
    expect(tags(crafts('캐스터 목걸이').items[0]!)).toEqual([['재료', ['매직 목걸이', '주얼', '랄 룬', '최상급 자수정']]]);
  });
  it('type group without a Korean name lists its member types', () => {
    expect(tags(crafts('캐스터 무기').items[0]!)[0]![1]![0]).toBe('매직 원드/셉터/지팡이');
  });
  it('블러드 무기: says the axe input is unconfirmed, does not list types as usable', () => {
    const x = crafts('블러드 무기').items[0]!;
    expect(tags(x).map((r) => r[0])).toEqual(['재료']);
    expect(rows(x, 'notes')[0]!.text).toContain('확인 전');
    expect(crafts('크래프트').items.filter((i) => rows(i, 'notes').length)).toHaveLength(1);
  });
  it.each(['ko', 'both', 'en'] as const)('%s: every recipe shows 3+ fixed options and no raw codes', (mode) => {
    const g = crafts('크래프트', mode);
    expect(g.items).toHaveLength(36);
    for (const x of g.items) {
      expect(rows(x, 'fixed').length, x.title).toBeGreaterThanOrEqual(3);
      expect(x.tooltip, x.title).not.toMatch(/\b(r\d\d|gp[a-z]|undefined)\b/);
    }
  });
  it('families without rules (세이프티) still show, without value wording', () => {
    const s = screen('세이프티');
    expect(s.empty).toBeUndefined();
    expect(s.groups).toHaveLength(1);
    expect(s.groups[0]!.items).toHaveLength(9);
    expect(JSON.stringify(s.groups)).not.toMatch(/용도|필수|선호|쓸모|규칙/);
  });
  it('order: full family name first, 크래프트 + slot after the appraisal', () => {
    expect(screen('블러드').groups[0]!.kind).toBe('crafts');
    const kinds = screen('크래프트 목걸이').groups.map((g) => g.kind);
    expect(kinds[0]).toBe('item');
    expect(kinds.at(-1)).toBe('crafts');
  });
  it('블러드 검: no such recipe', () => {
    expect(screen('블러드 검').empty).toEqual({ title: '조합법 없음', description: '"블러드 검" — 이 계열로 만들 수 없는 아이템입니다' });
  });
  it('크래프트 서클릿: 계열을 안 써도 만들 수 없으면 조합법 없음', () => {
    for (const q of ['크래프트 서클릿', '크래프트 검', '크래프트 주얼']) {
      expect(screen(q).groups, q).toEqual([]);
      expect(screen(q).empty, q).toEqual({ title: '조합법 없음', description: `"${q}" — 크래프트로 만들 수 없는 아이템입니다` });
    }
    expect(screen('크래프트 투구').groups.length).toBeGreaterThan(0);
  });
});
