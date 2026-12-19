import { describe, expect, it } from 'vitest';
import { fromEnglishKeys, toJamo, typoDistance } from './typo';

const distance = (a: string, b: string, limit = 9) => typoDistance(toJamo(a), toJamo(b), limit);

describe('fromEnglishKeys', () => {
  it('영문 자판으로 친 한글을 되돌린다 (겹모음·겹받침·쌍자음·대문자)', () => {
    expect(fromEnglishKeys('ahsjzm')).toBe('모너크');
    expect(fromEnglishKeys('AHSJZM')).toBe('모너크');
    expect(fromEnglishKeys('aowlr ahsjzm')).toBe('매직 모너크');
    expect(fromEnglishKeys('매직 ahsjzm')).toBe('매직 모너크');
    expect(fromEnglishKeys('tntnRpRl')).toBe('수수께끼');
    expect(fromEnglishKeys('dhkdrhks')).toBe('왕관');
    expect(fromEnglishKeys('ekfrrhkswjf')).toBe('닭관절');
    expect(fromEnglishKeys('djqtdl')).toBe('없이');
  });
  it('음절이 되지 않는 영문과 한 음절은 영문으로 본다', () => {
    for (const q of ['cta', 'mf', 'soj', 'botd', 'ias', 'monarch', 'fns', '매직 cta', '모너크', '']) expect(fromEnglishKeys(q), q).toBeUndefined();
  });
});

describe('typoDistance', () => {
  it('비슷한 낱자와 소리 없는 ㅇ 은 반으로 친다', () => {
    expect(distance('모너크', '모너크').full).toBe(0);
    expect(distance('모나크', '모너크').full).toBe(0.5);
    expect(distance('몬아크', '모너크').full).toBe(1);
    expect(distance('수수께기', '수수께끼').full).toBe(0.5);
  });
  it('받침 ㅇ 은 소리가 나므로 다른 낱자와 같게 친다', () => {
    expect(distance('라티', '라팅').full).toBe(1);
    expect(distance('라팅', '라티').full).toBe(1);
    expect(distance('라팅참', '라지참').full).toBe(2);
  });
  it('이웃한 글자의 자리 바꿈은 1', () => {
    expect(typoDistance('monrach', 'monarch', 9).full).toBe(1);
  });
  it('이름의 앞부분과의 거리, 한도를 넘으면 Infinity', () => {
    expect(distance('그리스윌드', '그리스월드의 명예').prefix).toBe(1);
    expect(distance('모너크', '콜로서스', 1)).toEqual({ full: Infinity, prefix: Infinity });
  });
});
