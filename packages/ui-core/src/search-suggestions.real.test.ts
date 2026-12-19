import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const screen = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' });
const suggested = (q: string) => screen(q).empty?.suggestions?.map((a) => a.payload) ?? [];

describe('바로 결과가 나오는 것', () => {
  it('초성이 섞인 이름', () => {
    for (const q of ['ㅁㄴ크', '모너ㅋ', 'ㅁ너크']) expect(screen(q).groups[0]?.header.title, q).toBe('모너크 · 매직');
    expect(screen('매직 모너ㅋ').groups.map((g) => g.header.title)).toEqual(['모너크 · 매직']);
    expect(screen('상악 ㅂㅌ').groups.length).toBeGreaterThan(0);
    expect(screen('수수께ㄲ').groups[0]!.kind).toBe('runewords');
  });
  it('앞뒤 문장 부호', () => {
    for (const q of ['모너크.', '모너크?', '"모너크"', '“모너크”']) expect(screen(q).groups, q).toEqual(screen('모너크').groups);
    for (const q of ['벡스 룬?', '"벡스"']) expect(screen(q).groups, q).toEqual(screen('벡스').groups);
    // 룬워드 이름이 정확히 맞으면 맨 앞이라는 순서도 같게
    expect(screen('수수께끼!').groups).toEqual(screen('수수께끼').groups);
    for (const q of ['"매직 모너크"', '매직 "모너크"', '모너크, 매직']) expect(screen(q).groups, q).toEqual(screen('매직 모너크').groups);
  });
  it('전부터 결과가 있던 검색어는 그대로: 계열 이름 + 초성 부위는 조합법만 (블러드 스피리트가 덧붙지 않음)', () => {
    for (const q of ['블러드 ㅅ', '블러드 ㅂㅌ']) expect(screen(q).groups.map((g) => g.kind), q).toEqual(['crafts']);
  });
});

describe('결과가 없을 때의 제안', () => {
  it('오타', () => {
    expect(suggested('모나크')).toEqual(['모너크']);
    expect(suggested('몬아크')).toEqual(['모너크']);
    expect(suggested('수수께기')).toEqual(['수수께끼']);
    expect(suggested('상악밸트')).toEqual(['상악 벨트']);
    expect(suggested('블라드 벨트')).toEqual(['블러드 벨트']);
    expect(suggested('monrach')).toEqual(['Monarch']);
  });
  it('영문 자판으로 친 한글 (약어·오타 포함)', () => {
    expect(suggested('ahsjzm')).toEqual(['모너크']);
    expect(suggested('zhfqmf')).toEqual(['콜블']);
    expect(suggested('qprtm')).toEqual(['벡스']);
    expect(suggested('ahskzm')).toEqual(['모너크']);
  });
  it('등급은 앞에 남기고, 등급이 없는 룬워드는 이름만', () => {
    expect(suggested('매직모나크')).toEqual(['매직 모너크']);
    expect(suggested('aowlr ahsjzm')).toEqual(['매직 모너크']);
    expect(suggested('매직 수수께기')).toEqual(['수수께끼']);
  });
  it('제안만 하고 결과는 보여 주지 않는다. 레이아웃 = 검색어를 바꾸는 동작', () => {
    expect(screen('모나크')).toEqual({
      query: '모나크',
      groups: [],
      empty: { title: '찾는 아이템이 없습니다', description: '"모나크"', suggestions: [{ id: 'search', label: '혹시: 모너크', payload: '모너크' }] },
    });
  });
  it('짧은 영문 약어와 먼 이름은 제안하지 않는다', () => {
    for (const q of ['cta', 'mf', 'soj', 'hoto', 'botd', 'ias', 'fcr', '매직 cta', '휠바바', '곰소서', '가나다라', '아아아', '...']) expect(screen(q).empty?.suggestions, q).toBeUndefined();
  });
  it('다른 뜻의 은어를 오타로 보지 않는다: 받침 ㅇ 이 다른 말 · 숫자가 붙은 말', () => {
    for (const q of ['라팅참', '2소서', '매직 2소서', '3소서']) expect(screen(q).empty, q).toEqual({ title: '찾는 아이템이 없습니다', description: `"${q.replace('매직 ', '')}"` });
    expect(suggested('수수깨끼')).toEqual(['수수께끼']);
    expect(suggested('콜로서스 블래이드')).toEqual(['콜로서스 블레이드']);
  });
  it('결과가 있으면 제안이 없다', () => {
    for (const q of ['모너크', '매직 모너크', '수수께끼', '모너크.', '']) expect(screen(q).empty?.suggestions, q).toBeUndefined();
  });
  it('최대 세 개이고, 고르면 반드시 결과가 있다', () => {
    const bases = catalog.data.bases.filter((b) => b.spawnable && !b.quest).map((b) => b.name.ko);
    let seen = 0;
    for (const name of bases.filter((_, i) => i % 5 === 0)) {
      const list = suggested(name.replace(/.$/, '뷁')).concat(suggested(name.replace(/[ㅓ어더러머서커]/, '가')));
      expect(list.length).toBeLessThanOrEqual(6);
      for (const s of list) {
        seen++;
        expect(screen(s).empty?.title, s).not.toBe('찾는 아이템이 없습니다');
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
