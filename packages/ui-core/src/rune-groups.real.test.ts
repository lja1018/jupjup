import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string, mode: DisplayMode = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: [], mode });
const keys = (q: string) => screen(q).groups.map((g) => g.key);
const options = (q: string, mode: DisplayMode = 'ko') =>
  screen(q, mode)
    .groups.find((g) => g.kind === 'runes')!
    .items[0]!.detail.filter((s) => s.role === 'options')
    .flatMap((s) => s.rows.map((r) => r.text));

describe('룬으로 찾은 감정 화면', () => {
  it('벡스: 룬 → 들어가는 룬워드, 룬워드 항목은 이름으로 찾은 것과 같은 모양', () => {
    const { groups, empty } = screen('벡스');
    expect(empty).toBeUndefined();
    expect(groups.map((g) => [g.key, g.kind, g.header.title, g.header.subtitle])).toEqual([
      ['runes', 'runes', '룬', undefined],
      ['rune-runewords', 'runewords', '벡스 룬이 들어가는 룬워드', '8개'],
    ]);
    expect(groups[0]!.items[0]).toMatchObject({ title: '벡스 룬', subtitle: 'r26', accessories: [{ text: '룬워드 8개' }] });
    const breath = screen('죽어가는 자의 숨결').groups[0]!.items[0];
    expect(groups[1]!.items).toContainEqual(breath);
  });

  it('룬 옵션: 공식 부위 문구를 앞에 붙여 한 줄씩, 무기 → 방어구·투구 → 방패. 방패도 같으면 합친다', () => {
    expect(options('벡스')).toEqual(['무기: 적중당 마나 7% 훔침', '방어구·투구·방패: 최대 화염 저항 +5%']);
    expect(options('우움')).toEqual(['무기: 상처 악화 확률 +25%', '방어구·투구: 모든 저항 +15', '방패: 모든 저항 +22']);
    expect(options('엘')[0]).toBe('무기: 명중률 +50, 시야 +1');
    expect(options('엘', 'en')).toEqual(['Weapons: +50 to Attack Rating, +1 to Light Radius', 'Armor, Helms, Shields: +15 Defense, +1 to Light Radius']);
    expect(options('우움', 'en').map((x) => x.split(':')[0])).toEqual(['Weapons', 'Armor, Helms', 'Shields']);
    const row = screen('엘', 'both').groups[0]!.items[0]!.detail.find((s) => s.role === 'options')!.rows[0]!;
    expect(row.full).toBe('Weapons: +50 to Attack Rating, +1 to Light Radius');
    expect(row.spans![0]).toEqual({ text: '무기: ', tone: 'plain' });
    expect(row.copy).toBeUndefined();
    expect(screen('베르').groups[0]!.items[0]!.detail.find((s) => s.role === 'options')!.rows[0]!.copy).toBe('강타 확률');
    expect(screen('벡스').groups[0]!.items[0]!.detail.some((s) => s.role === 'notes')).toBe(false);
    // 문구가 비는 룬 없음
    for (const { code } of catalog.data.runes!) for (const line of options(code)) expect(line, code).toMatch(/: \S/);
  });

  it('ber: 룬이 먼저, 전에 나오던 베이스 결과는 그 뒤에 그대로', () => {
    const { groups } = screen('ber');
    expect(groups.slice(0, 2).map((g) => g.key)).toEqual(['runes', 'rune-runewords']);
    expect(groups.slice(2)).toHaveLength(12);
    expect(groups[2]!.header.title).toBe('플랑베르쥬 · 매직');
  });

  it('한 글자·초성: 룬 줄만 앞, 룬워드 목록은 다른 결과 뒤. "자 룬" 이면 둘 다 앞', () => {
    for (const q of ['자', '참', 'ㅂㅅ']) {
      const k = keys(q);
      expect(k.length, q).toBeGreaterThan(2);
      expect([k[0], k.at(-1)], q).toEqual(['runes', 'rune-runewords']);
    }
    expect(keys('자 룬').slice(0, 2)).toEqual(['runes', 'rune-runewords']);
    expect(keys('ㅈ')).not.toContain('runes');
  });

  it('돌: 같은 이름의 룬워드(돌)도 남는다', () => {
    const named = screen('돌').groups.find((g) => g.key === 'runewords')!;
    expect(named.items.map((x) => x.title)).toEqual(['돌']);
  });

  it('둘 이상: 함께 들어가는 룬워드만, 없으면 없다고 알린다', () => {
    expect(screen('벡스 오움').groups[1]!.header.title).toBe('벡스 + 오움 룬이 들어가는 룬워드');
    const none = screen('벡스 조드 참').groups[1]!;
    expect(none.items).toEqual([]);
    expect(none.empty?.title).toBe('룬워드 없음');
  });

  it('eth: 에테리얼 단어로 떼어 내도 에드 룬은 찾는다. 영어 표시', () => {
    expect(screen('eth', 'en').groups[0]!.items[0]!.title).toBe('Eth Rune');
  });

  it('룬이 아닌 검색에는 룬 묶음이 없다', () => {
    for (const q of ['매직 모너크', '죽숨', '블러드 벨트', '자이언트 소드']) expect(keys(q), q).not.toContain('runes');
  });
});
