import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { searchRunes } from './rune-search';
import { runeName } from './runewords';

const catalog = bundledCatalog();
const codes = (q: string) => searchRunes(catalog, q)?.words.map((rs) => rs.map((r) => r.code));
const words = (q: string) => searchRunes(catalog, q)?.runewords.map((r) => r.name.en);

describe('룬으로 찾기', () => {
  it('모든 룬: 한글·영문 이름과 코드, "룬" 을 붙이거나 붙여 써도 같은 룬', () => {
    expect(catalog.data.runes).toHaveLength(33);
    for (const { code } of catalog.data.runes!) {
      const n = runeName(catalog, code);
      for (const q of [n.ko, n.en, n.en.toLowerCase(), code, code.toUpperCase(), `${n.ko} 룬`, `${n.ko}룬`, `${n.en} Rune`]) expect(codes(q), q).toEqual([[code]]);
      expect(words(code), code).toEqual(catalog.data.runewords!.filter((r) => r.runes.includes(code)).map((r) => r.name.en));
    }
  });

  it('둘 이상 쓰면 모두 들어가는 룬워드만 — 순서·구분 기호 무관, 같은 룬을 두 번 쓰면 두 개 들어가는 것만', () => {
    const both = catalog.data.runewords!.filter((r) => r.runes.includes('r26') && r.runes.includes('r27')).map((r) => r.name.en);
    expect(both.length).toBeGreaterThan(0);
    for (const q of ['벡스 오움', 'ohm vex', '벡스+오움', 'r26, r27', '벡스 룬 오움 룬']) expect(words(q), q).toEqual(both);
    expect(words('자 아이드 베르')).toEqual(['Enigma']);
    const twice = catalog.data.runewords!.filter((r) => r.runes.filter((c) => c === 'r30').length >= 2).map((r) => r.name.en);
    expect(twice.length).toBeGreaterThan(0);
    expect(words('베르 베르')).toEqual(twice);
    expect(words('벡스 조드 참')).toEqual([]);
  });

  it('초성: 이름 전체의 초성이 같은 룬 모두. 자음 하나는 룬이라고 쓰거나 다른 룬과 함께 쓸 때만', () => {
    expect(codes('ㅂㅅ')).toEqual([['r26']]);
    expect(codes('ㅇㅇ')).toEqual([['r16', 'r22', 'r27']]);
    expect(codes('ㅈ')).toBeUndefined();
    expect(codes('ㅈ 룬')).toEqual([['r31']]);
    expect(words('ㅈ ㅇㅇㄷ ㅂㄹ')).toEqual(['Enigma']);
  });

  it('한 글자·초성은 분명하지 않은 검색어로 표시', () => {
    const ambiguous = (q: string) => searchRunes(catalog, q)?.ambiguous;
    for (const q of ['자', '참', 'ㅂㅅ', 'ㅈ 룬']) expect(ambiguous(q), q).toBe(true);
    for (const q of ['벡스', '자 룬', '자룬', 'jah', 'r31', '자 베르']) expect(ambiguous(q), q).toBe(false);
  });

  it('룬 이름이 아닌 낱말이 섞이거나 일부만 맞으면 룬 검색이 아니다', () => {
    for (const q of ['', '룬', 'rune', '벡', '이스', '매직 자', '벡스 모너크', '자이언트', 'r2', 'r34', 'ㅅㅇ ㅂㅌ']) expect(searchRunes(catalog, q), q).toBeUndefined();
  });
});
