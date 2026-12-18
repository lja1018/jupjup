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

  const titles = (input: string) => items(search(input)).map((x) => x.title);

  it('베이스 이름·약어로 그 베이스의 유니크를', () => {
    expect(titles('샤코')).toEqual(['할리퀸 관모']);
    expect(titles('다뎀')).toEqual(['그리폰의 눈']);
    expect(titles('세크')).toEqual(['티리엘의 권능', '기사단의 위세']);
    // 일부만 맞은 베이스는 "유니크" 를 썼을 때만
    expect(titles('메쉬')).not.toContain('장대막이');
    expect(titles('유니크 메쉬')).toContain('장대막이');
  });

  it('종류 이름과 베이스 코드로는 넓히지 않는다', () => {
    // 이름에 "갑옷" 이 든 유니크만
    for (const q of ['갑옷', '유니크 갑옷']) for (const t of titles(q)) expect(t).toContain('갑옷');
    expect(titles('uap')).toEqual([]);
    expect(titles('유니크 uap')).toEqual([]);
  });

  it('등급·에테 단어는 떼고, 등급을 썼으면 그 등급만', () => {
    expect(titles('유니크 샤코')).toEqual(['할리퀸 관모']);
    expect(titles('에테 샤코')).toEqual(['할리퀸 관모']);
    expect(search('에테 마수').groups).toEqual(search('마수').groups);
    expect(titles('세트 트랑')).toEqual(titles('트랑'));
    for (const q of ['유니크 트랑', '세트 마수', '세트 샤코', '매직 샤코', '유니크 인내']) expect(titles(q)).toEqual([]);
  });

  it('이름 일부만 맞은 것은 베이스로 찾은 것 뒤에 그대로', () => {
    expect(titles('부츠')).toEqual(['다혈질', '물나그네', '알두르의 진보']);
    expect(titles('Blade')).toEqual(['칼날 죔쇠']); // 베이스 블레이드는 무기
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

describe('방어력 화면: 룬워드 + 베이스 한 번에', () => {
  const combos = (input: string) => search(input).groups.filter((g) => g.key === 'runeword-bases').flatMap((g) => g.items);
  const titles = (input: string) => combos(input).map((x) => x.title);

  it('베이스를 고르지 않아도 값이 바로 (약어·이름 앞부분·영문)', () => {
    const [x] = combos('인내 세크');
    expect(x).toMatchObject({ title: '인내 · 세이크리드 아머', value: '1815' });
    expect(x!.rows.map((r) => [r.text, r.value])).toEqual([['원래', '1815'], ['에테', '2715']]);
    expect(titles('수수 아칸')).toEqual(['수수께끼 · 아콘 플레이트']);
    expect(titles('스피릿 모너크')).toEqual(['영혼 · 모너크']);
    expect(titles('명예의 굴레 아칸')).toEqual(titles('명굴 아칸'));
    expect(titles('Chains of Honor Archon Plate')).toEqual(titles('명굴 아칸'));
  });

  it('값은 룬워드 → 베이스로 고른 것과 같고, 고르면 계산 화면으로', () => {
    expect(combos('인내 세크')[0]!.next).toEqual(calc('인내', '세이크리드 아머'));
    expect(combos('에테 인내 세크')[0]).toMatchObject({ value: '2715', next: { step: 'calc', ethereal: true } });
    expect(result(combos('에테 인내 세크')[0]!.next!).value).toBe('2715');
  });

  it('만들 수 없는 조합, 유니크·상급, 그 이름의 아이템이 따로 있는 검색어는 조합이 아니다', () => {
    for (const q of ['인내 모너크', '인내 콜블', '유니크 인내 세크', '상급 인내 세크', '인내', '드림 스피리트', 'Dragon Shield', 'Spirit Ward']) expect(titles(q)).toEqual([]);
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
