import { describe, expect, it } from 'vitest';
import { matchesQuery, toChoseong } from './search';
import { displayText } from './text';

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
