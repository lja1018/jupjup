import { describe, expect, it } from 'vitest';
import { matchesQuery, toChoseong } from './search';
import { displayText, normalizeSpaces, squash } from './text';

const shako = { ko: '할리퀸 크레스트', en: "Harlequin Crest" };

describe('toChoseong', () => {
  it('converts hangul syllables to initial consonants', () => {
    expect(toChoseong('공격 속도')).toBe('ㄱㄱ ㅅㄷ');
    expect(toChoseong('IAS 15')).toBe('IAS 15');
  });
});

describe('matchesQuery', () => {
  it('matches korean, english, and choseong', () => {
    expect(matchesQuery(shako, '할리퀸')).toBe(true);
    expect(matchesQuery(shako, 'harle')).toBe(true);
    expect(matchesQuery(shako, 'ㅎㄹㅋ')).toBe(true);
    expect(matchesQuery(shako, '크레 스트')).toBe(true);
    expect(matchesQuery(shako, 'ㄱㄱ')).toBe(false);
  });

  it('초성과 완성된 글자를 섞어 쓴 검색어: 자음은 그 자리의 초성, 나머지는 글자 그대로', () => {
    for (const q of ['할리ㅋ', 'ㅎㄹ퀸', '할ㄹ퀸 ㅋ', 'ㄹ퀸ㅋ']) expect(matchesQuery(shako, q), q).toBe(true);
    for (const q of ['하리ㅋ', '할리ㄱ', 'ㅎㄹ킨']) expect(matchesQuery(shako, q), q).toBe(false);
    // 초성만 맞는 앞자리를 지나 뒤에서 맞는 경우
    expect(matchesQuery({ ko: '가나 고너크', en: '' }, 'ㄱ너')).toBe(true);
  });

  it('matches aliases', () => {
    expect(matchesQuery(shako, 'shako', ['Shako', '샤코'])).toBe(true);
    expect(matchesQuery(shako, 'ㅅㅋ', ['샤코'])).toBe(true);
  });
});

describe('displayText', () => {
  it('formats by display mode', () => {
    expect(displayText(shako, 'ko')).toBe('할리퀸 크레스트');
    expect(displayText(shako, 'en')).toBe('Harlequin Crest');
    expect(displayText(shako, 'both')).toBe('할리퀸 크레스트 (Harlequin Crest)');
  });
});

describe('NBSP (U+00A0) in official strings', () => {
  const ward = { ko: '정신\u00a0결계', en: 'Mind Ward' };
  it('search, squash and normalizeSpaces treat it as a normal space', () => {
    expect(matchesQuery(ward, '정신 결계')).toBe(true);
    expect(matchesQuery(ward, '정신결계')).toBe(true);
    expect(matchesQuery(ward, 'ㅈㅅㄱㄱ')).toBe(true);
    expect(squash('정신\u00a0결계')).toBe(squash('정신 결계'));
    expect(normalizeSpaces(' 정신\u00a0\u00a0결계 ')).toBe('정신 결계');
  });
});
