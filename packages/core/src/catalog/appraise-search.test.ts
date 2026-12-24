import { describe, expect, it } from 'vitest';
import { isBlankQuery } from './appraise-search';

describe('isBlankQuery', () => {
  it('빈칸·초성 한 글자는 아직 검색하지 않음', () => {
    for (const q of ['', '  ', 'ㅁ', ' ㅂ ', 'ㄲ']) expect(isBlankQuery(q), q).toBe(true);
  });
  it('완성된 한 글자·초성 두 글자·영문 한 글자는 검색', () => {
    for (const q of ['마', '엘', '조', 'ㅁㄴ', 'ㅁ ㄴ', 'a', '1']) expect(isBlankQuery(q), q).toBe(false);
  });
});
