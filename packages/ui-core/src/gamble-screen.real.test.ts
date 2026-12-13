import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { gambleScreen } from './gamble-screen';

const catalog = bundledCatalog();
const show = (query: string) => gambleScreen(catalog, { query, mode: 'ko' });
const titles = (query: string) => show(query).groups.flatMap((g) => g.items).map((x) => x.title);

describe('도박 정보 화면', () => {
  it('난이도 셋의 확률이 같다 (다르면 화면을 난이도별로 나눠야 함)', () => {
    const values = catalog.data.gamble!.odds.map(({ difficulty: _, ...v }) => JSON.stringify(v));
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(1);
  });

  it('등급 확률과 전체 목록', () => {
    const s = show('');
    expect(s.count).toBe('121종');
    expect(titles('')).toHaveLength(121);
    expect(s.groups.map((g) => g.title)).toContain('방패'); // shie 는 한글 이름이 없어 상위 종류로
    expect(s.quality.map((r) => [r.text, r.value, r.aside])).toEqual([
      ['유니크', '0.05%', '2,000번에 1번'],
      ['세트', '0.1%', '1,000번에 1번'],
      ['레어', '10%', '10번에 1번'],
      ['매직', '89.85%', undefined],
    ]);
  });

  it('베이스·종류·상위 종류·승급 결과 이름으로 찾는다', () => {
    expect(titles('써클릿')).toEqual(['써클릿', '코로니트']);
    expect(titles('장갑')).toHaveLength(5);
    expect(show('방패').count).toBe('8/121종');
    for (const q of ['아콘 플레이트', '아칸']) expect(titles(q)).toEqual(['라이트 플레이트']);
    expect(titles('모너크')).toEqual(['카이트 쉴드']);
    expect(show('없는이름').empty?.title).toBe('도박 목록에 없습니다');
  });
});
