import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string, mode: 'ko' | 'en' = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode });
const UNUSED = '이 옵션을 쓰는 기준 없음';

describe('결과가 없는 옵션 은어의 뜻', () => {
  it('쓰는 규칙이 없는 옵션: 게임의 정식 이름으로 뜻만 알리고 결과는 0건 그대로', () => {
    expect(screen('뎀감')).toEqual({ query: '뎀감', groups: [], empty: { title: UNUSED, description: '뎀감 = 받는 물리 피해 감소 · 피해 감소' } });
    expect(screen('올스탯').empty).toEqual({ title: UNUSED, description: '올스탯 = 힘 + 민첩 + 마력 + 활력' });
    expect(screen('매흡').empty?.description).toBe('매흡 = 마법 흡수');
    for (const q of ['라깎', '콜깎', '파깎', '포깎', '마뎀감', '쏜즈', '올스킬', '둔화', '리듀스']) {
      const s = screen(q);
      expect([s.groups, s.empty?.title], q).toEqual([[], UNUSED]);
      expect(s.empty?.description, q).toMatch(new RegExp(`^${q} = [가-힣 ]+$`));
    }
  });
  it('등급·문장 부호·영어', () => {
    expect(screen('매직 뎀감').empty?.title).toBe(`매직 등급에 ${UNUSED}`);
    expect(screen('뎀감?').empty).toEqual(screen('뎀감').empty);
    expect(screen('올스킬', 'en').empty?.description).toMatch(/^올스킬 = [A-Za-z ]+$/);
  });
  it('아이템과 함께 써야 찾는 용어는 검색 예까지. 예는 결과가 있다', () => {
    expect(screen('소환').empty).toEqual({ title: '아이템 이름도 함께 입력하세요', description: '소환 = 네크로맨서 소환 기술 · 드루이드 소환 기술 — 예: 소환 부적' });
    expect(screen('솟').empty?.description).toBe('솟 = 소켓 — 예: 4솟 모너크');
    for (const q of ['소환', '변신', '저주', '무술', '솟', '홈']) {
      const example = screen(q).empty!.description!.split('예: ')[1]!;
      expect(screen(example).groups.length, q).toBeGreaterThan(0);
    }
  });
  it('비슷한 이름 제안은 그대로 함께', () => {
    expect(screen('슬타').empty).toMatchObject({ title: UNUSED, description: '슬타 = 대상 감속', suggestions: [{ payload: '슬가' }] });
  });
  it('다른 안내는 그대로: 연결된 옵션이 없는 용어·방어·에테·모르는 말', () => {
    for (const q of ['으뜸', '룩용', '해슴딘', '없는말']) expect(screen(q).empty, q).toEqual({ title: '찾는 아이템이 없습니다', description: `"${q}"` });
    expect(screen('방어').empty?.title).toBe('더 좁은 종류로 검색하세요');
    expect(screen('에테').empty?.description).toBe('예: 에테 콜로서스 블레이드');
  });
});
