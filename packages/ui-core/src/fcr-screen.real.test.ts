import { describe, expect, it } from 'vitest';
import { fcrScreen } from './fcr-screen';

describe('광패 화면', () => {
  it('직업별 수치 (사용자가 적은 순서)', () => {
    expect(fcrScreen('ko').rows.map((r) => `${r.title} ${r.value}`)).toEqual([
      '바바 패캐 15', '아마 패캐 19', '어쌔 패캐 17', '네크 패캐 20', '드루 패캐 19', '팔라 패캐 20', '소서 패캐 20', '워록 패캐 20',
    ]);
  });

  it('설명은 원문 그대로, 워록은 설명 없음', () => {
    const rows = fcrScreen('ko').rows;
    expect(rows.find((r) => r.title === '어쌔')!.note).toBe('15도 사용하지만 광패라고 부르지 않음. 17~18을 많이 찾음.');
    expect(rows.filter((r) => !r.note).map((r) => r.title)).toEqual(['워록']);
  });

  it('표시 언어', () => {
    const first = (mode: 'ko' | 'both' | 'en') => fcrScreen(mode).rows[0]!;
    expect(first('ko')).toMatchObject({ title: '바바', fullName: '바바리안' });
    expect(first('both')).toMatchObject({ title: '바바', fullName: '바바리안 (Barbarian)' });
    expect(first('en').title).toBe('Barbarian');
    expect(first('en').fullName).toBeUndefined();
  });
});
