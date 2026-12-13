import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { gambleScreen } from './gamble-screen';

const catalog = bundledCatalog();

describe('도박 정보 화면', () => {
  it('난이도 셋의 확률이 같다 (다르면 화면을 난이도별로 나눠야 함)', () => {
    const values = catalog.data.gamble!.odds.map(({ difficulty: _, ...v }) => JSON.stringify(v));
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(1);
  });

  it('등급 확률', () => {
    expect(gambleScreen(catalog, 'ko').quality.map((r) => [r.text, r.value, r.aside])).toEqual([
      ['유니크', '0.05%', '2,000번에 1번'],
      ['세트', '0.1%', '1,000번에 1번'],
      ['레어', '10%', '10번에 1번'],
      ['매직', '89.85%', undefined],
    ]);
  });

  it('사용자가 정한 아이템만, 그 순서로', () => {
    expect(gambleScreen(catalog, 'ko').items.map((x) => [x.title, x.note])).toEqual([
      ['아뮬', '목걸이'],
      ['반지', undefined],
      ['써클릿', undefined],
      ['체인 글러브', '넉백장'],
      ['헤비 글러브', '강타장'],
      ['라이트 벨트', '패캐 벨트(캐스터 벨트)'],
      ['벨트', '상악 벨트(블러드 벨트)'],
      ['부츠', '마쟁 신발(캐스터 신발)'],
    ]);
  });
});
