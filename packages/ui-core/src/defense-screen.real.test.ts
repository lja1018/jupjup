import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { defenseScreen, INITIAL_DEFENSE_STATE, type DefenseState } from './defense-screen';

const catalog = bundledCatalog();
const search = (input: string, mode: 'ko' | 'both' | 'en' = 'ko') => defenseScreen(catalog, { step: 'search', input }, mode);
const items = (s: ReturnType<typeof search>) => s.groups.flatMap((g) => g.items);

/** 검색 → 룬워드 → 베이스 → 계산 화면의 상태 */
function calc(runeword: string, base: string): Extract<DefenseState, { step: 'calc' }> {
  const picked = items(search(runeword))[0]!.next!;
  const next = items(defenseScreen(catalog, { ...picked, input: base }, 'ko'))[0]!.next!;
  if (next.step !== 'calc') throw new Error(next.step);
  return next;
}
const result = (state: DefenseState) => items(defenseScreen(catalog, state, 'ko'))[0]!;

describe('방어력 화면: 검색', () => {
  it('세트·유니크는 경우별 범위를 한 번에', () => {
    const [x] = items(search('자카룸의 전령'));
    expect(x!.rows.map((r) => r.text)).toEqual(['원래', '에테', '업글', '에테+업글']);
    expect(x!.rows[3]!.value).toMatch(/~867$/);
    expect(x!.rows[3]!.aside).toBe('자카룸 쉴드');
  });

  it('노멀 베이스는 업글 두 번을 나눠서 (마수)', () => {
    const rows = items(search('마수'))[0]!.rows;
    expect(rows.map((r) => r.text)).toEqual(['원래', '에테', '업글 1번', '에테+업글 1번', '업글 2번', '에테+업글 2번']);
    expect(rows[2]).toMatchObject({ value: '56~71', aside: '배틀 건틀릿' });
  });

  it('에테가 안 되면 빼고, 레벨당 방어력은 따로', () => {
    expect(items(search('폭풍막이'))[0]!.rows.map((r) => [r.text, r.value]).slice(1)).toEqual([['업글', '불가능'], ['레벨당 방어력', '3.75']]);
    for (const x of items(search('트랑'))) expect(x.rows.some((r) => r.text.includes('에테'))).toBe(false);
  });

  it('방어구가 아니면 안 나온다', () => {
    expect(search('잎새').empty?.title).toBe('찾는 방어구가 없습니다');
    expect(search('할배검').groups).toEqual([]);
    expect(defenseScreen(catalog, INITIAL_DEFENSE_STATE, 'ko').empty).toBeDefined();
  });

  it('언어: 이름은 화면 언어로, 복사는 한 언어만', () => {
    const name = (mode: 'ko' | 'both' | 'en') => items(search('인내', mode)).map((x) => [x.title, x.copy])[0];
    expect(name('ko')).toEqual(['인내', '인내']);
    expect(name('both')).toEqual(['인내 (Fortitude)', '인내']);
    expect(name('en')).toEqual(['Fortitude', 'Fortitude']);
  });
});

describe('방어력 화면: 룬워드', () => {
  it('베이스는 종류·은어·초성으로도 찾는다', () => {
    const bases = (input: string) => items(defenseScreen(catalog, { step: 'base', runeword: items(search('꿈'))[0]!.key, input }, 'ko')).map((x) => x.title);
    expect(bases('')).toContain('모너크');
    expect(bases('ㅁㄴㅋ')).toEqual(['모너크']);
    expect(bases('방패')).toContain('모너크');
    expect(bases('방패')).not.toContain('코로나');
  });

  it('기본 = 최대 베이스, 입력하면 그 값으로', () => {
    const s = calc('인내', '세이크리드 아머');
    expect(result(s).value).toBe('1815');
    expect(result(s).rows.map((r) => [r.text, r.value, r.aside])).toEqual([
      ['베이스 방어력', '600', '487~600'],
      ['방상', '200%', '룬워드 200'],
      ['추가 방어', '+15', '룬 15'],
    ]);
    expect(result({ ...s, input: '487' }).value).toBe('1476');
  });

  it('에테면 입력 범위도 ×1.5, 벗어나면 안내', () => {
    const s = { ...calc('인내', '세이크리드 아머'), ethereal: true };
    expect(result(s).value).toBe('2715');
    const wrong = defenseScreen(catalog, { ...s, input: '600' }, 'ko');
    expect(wrong.groups).toEqual([]);
    expect(wrong.error).toContain('730~900');
    expect(defenseScreen(catalog, { ...s, input: 'abc' }, 'ko').error).toBeDefined();
  });

  it('상급 방상: 베이스 고정, 입력은 안 쓰고, 방상은 더한다', () => {
    const screen = defenseScreen(catalog, { ...calc('돌', '세이크리드 아머'), superior: 15, input: '500' }, 'ko');
    expect(screen.input.disabled).toBe(true);
    const x = items(screen)[0]!;
    expect(x.value).toBe('2193~2434'); // 601 × 3.65 ~ 4.05
    expect(x.rows[1]).toMatchObject({ value: '265~305%', aside: '룬워드 220~260 + 룬 30 + 상급 15' });
    expect(screen.choices.map((c) => c.options.filter((o) => o.selected).map((o) => o.title))).toEqual([['에테 아님'], ['15%']]);
    expect(screen.choices[1]!.options.map((o) => o.title)).toEqual(['없음', '15%', '14%', '13%', '12%', '11%', '10%', '9%', '8%', '7%', '6%', '5%']);
  });
});
