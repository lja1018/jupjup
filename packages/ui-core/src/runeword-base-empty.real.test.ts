import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string, mode: DisplayMode = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode });

describe('룬워드 + 베이스 화면', () => {
  it('룬워드 먼저, 그 뒤에 베이스 × 등급', () => {
    for (const q of ['수수 아칸', '아칸 수수']) {
      const { groups, empty } = screen(q);
      expect(groups.map((g) => g.header.title), q).toEqual(['룬워드', '아콘 플레이트 · 노멀', '아콘 플레이트 · 상급']);
      expect(groups[0]!.items.map((i) => i.title)).toEqual(['수수께끼']);
      expect(groups.slice(1).flatMap((g) => g.items.map((i) => i.title))).toEqual(['수수께끼', '수수께끼']);
      expect(empty).toBeUndefined();
    }
  });
  it('만들 수 있지만 규칙이 없음: 아이템에 규칙이 없다고 하지 않는다', () => {
    const { groups } = screen('인내 콜블');
    expect(groups.map((g) => [g.header.title, g.empty?.title])).toEqual([['룬워드', undefined], ['콜로서스 블레이드 · 노멀', '이 룬워드로 등록된 규칙 없음']]);
  });
  it('만들 수 없는 이유', () => {
    const empty = (q: string, mode?: DisplayMode) => {
      const s = screen(q, mode);
      expect(s.groups, q).toEqual([]);
      return s.empty;
    };
    expect(empty('수수 모너크')).toMatchObject({ title: '만들 수 없는 룬워드', description: '수수께끼 + 모너크 — 이 룬워드가 들어가는 종류: 갑옷' });
    expect(empty('꿈 샤코')?.description).toBe('꿈 + 샤코 — 3소켓이 필요한데 최대 2소켓입니다');
    expect(empty('매직 수수 아칸')?.description).toBe('수수께끼 + 아콘 플레이트 — 룬워드는 노멀·상급 아이템에만 만들 수 있습니다');
    expect(empty('수수 모너크', 'en')?.description).toMatch(/^Enigma \+ Monarch — /);
  });
});
