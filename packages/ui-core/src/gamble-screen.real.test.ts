import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { gambleScreen } from './gamble-screen';

const catalog = bundledCatalog();
const show = (query: string) => gambleScreen(catalog, { query, mode: 'ko' });
const items = (query: string) => show(query).groups.flatMap((g) => g.items);
const titles = (query: string) => items(query).map((x) => x.title);

describe('도박 정보 화면', () => {
  it('난이도 셋의 확률이 같다 (다르면 화면을 난이도별로 나눠야 함)', () => {
    const values = catalog.data.gamble!.odds.map(({ difficulty: _, ...v }) => JSON.stringify(v));
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(1);
  });

  it('검색 없음: 전부, 레벨 99 기준, 미확인 안내', () => {
    const s = show('');
    expect(s.count).toBe('121종');
    expect(items('')).toHaveLength(121);
    expect(s.groups.map((g) => g.title)).toContain('방패'); // shie 는 한글 이름이 없어 상위 종류로
    expect(s.info[0]!.rows[0]).toMatchObject({ text: '캐릭터 레벨 99', value: 'ilvl 94~99' });
    expect(s.info[1]!.rows.map((r) => [r.text, r.value, r.aside])).toEqual([
      ['유니크', '0.05%', '2,000번에 1번'],
      ['세트', '0.1%', '1,000번에 1번'],
      ['레어', '10%', '10번에 1번'],
      ['매직', '89.85%', undefined],
    ]);
    expect(s.caution).toContain('미확인');
  });

  it('숫자는 캐릭터 레벨, 나머지는 이름', () => {
    expect(show('90 써클릿').characterLevel).toBe(90);
    expect(show('써클릿 90렙').info[0]!.rows[0]!.value).toBe('ilvl 85~94');
    expect(show('500').characterLevel).toBe(99);
    expect(show('0').characterLevel).toBe(1);
    expect(titles('90 써클릿')).toEqual(['써클릿', '코로니트']);
  });

  it('종류·상위 종류·승급 결과 이름으로 찾는다', () => {
    expect(titles('장갑')).toHaveLength(5);
    expect(titles('방패')).toHaveLength(8);
    for (const q of ['아콘 플레이트', '아칸']) expect(titles(q)).toEqual(['라이트 플레이트']);
    expect(titles('모너크')).toEqual(['카이트 쉴드']);
    expect(show('없는이름').empty?.title).toBe('도박 목록에 없습니다');
  });

  it('승급 확률 범위, 레벨이 모자라면 필요한 ilvl', () => {
    const [circlet] = items('90 써클릿');
    expect(circlet!.results.map((r) => [r.tierLabel, r.name, r.possible])).toEqual([
      ['일반', '써클릿', true],
      ['익셉셔널', '티아라', true],
      ['엘리트', '다이어뎀', true],
    ]);
    // 익셉셔널 이상 = ((ilvl − 70) × 90 + 1) / 10000 → ilvl 85: 13.51%, 94: 21.61%
    expect(circlet!.results[0]!.chance).toBe('78.39~86.49%');
    expect(items('60 써클릿')[0]!.results.slice(1).map((r) => [r.chance, r.possible])).toEqual([['ilvl 70부터', false], ['ilvl 85부터', false]]);
    expect(items('반지')[0]!.results).toEqual([]);
  });
});
