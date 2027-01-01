import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { quickAppraise } from './quick';

const catalog = bundledCatalog();
const search = (q: string) => quickAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).groups.map((g) => [g.item.code, g.quality, g.hits.map((h) => h.rule.id)]);
const items = (q: string) => [...new Set(search(q).groups.map((g) => g.item.code))];
const rulesOf = (q: string) => search(q).groups.flatMap((g) => g.hits.map((h) => h.rule));

describe('조건 + 아이템 검색', () => {
  it('어순이 반대여도 같은 결과', () => {
    const pairs = ['올레 링', '피 스몰참', '매찬 반지', '공속 장갑', '마나 부츠', '쌍패 모너크', '패캐 다뎀', '방상 아칸', '4솟 모너크', '6솟 콜블', '3솟 갑옷', '레어 패캐 다뎀'];
    for (const q of pairs) {
      const reversed = q.split(' ').reverse().join(' ');
      expect(shape(q).length, q).toBeGreaterThan(0);
      expect(shape(reversed), reversed).toEqual(shape(q));
    }
  });

  it('옵션 + 베이스: 그 베이스의 규칙 중 옵션을 요구하는 것만', () => {
    const all = new Set(rulesOf('모너크').map((r) => r.id));
    const hits = rulesOf('쌍패 모너크');
    expect(items('쌍패 모너크')).toEqual(['uit']);
    expect(hits.length).toBeLessThan(all.size);
    for (const r of hits) {
      expect(all.has(r.id)).toBe(true);
      expect(r.wanted.map((w) => w.stat)).toEqual(expect.arrayContaining(['toblock', 'item_fasterblockrate']));
    }
    for (const r of rulesOf('방상 아칸')) expect(r.wanted.some((w) => w.stat === 'item_armor_percent')).toBe(true);
  });

  it('막기 속도: 정식 이름을 띄어 쓰거나 붙여 써도, 순서를 바꿔도 패블럭과 같은 결과', () => {
    for (const item of ['', ' 방패', ' 모너크']) {
      expect(shape(`패블럭${item}`).length, item).toBeGreaterThan(0);
      for (const q of [`막기 속도${item}`, `막기속도${item}`]) expect(shape(q), q).toEqual(shape(`패블럭${item}`));
    }
    expect(shape('모너크 막기 속도')).toEqual(shape('패블럭 모너크'));
    expect(shape('막기 속도 4솟 모너크')).toEqual(shape('패블럭 4솟 모너크'));
  });

  it('소켓 수: 규칙의 소켓 조건으로 거른다', () => {
    for (const [q, n] of [['4솟 모너크', 4], ['콜블 6소켓', 6], ['에테 콜블 6솟', 6], ['3솟 갑옷', 3], ['4 솟 아칸', 4], ['콜로서스 블레이드 5솟', 5]] as const) {
      const rules = rulesOf(q);
      expect(rules.length, q).toBeGreaterThan(0);
      for (const { sockets } of rules) expect(!!sockets && sockets.min! <= n && (sockets.max ?? n) >= n, q).toBe(true);
    }
    expect(shape('에테 콜블 6솟')).toEqual(shape('콜블 6솟'));
  });

  it('"2소켓 이상" 규칙은 그 아이템이 그 소켓 수까지 나올 때만', () => {
    expect(search('3솟 써클릿').groups.map((g) => g.quality)).toEqual(['magic']);
    expect(search('4솟 투구').groups).toEqual([]);
  });

  it('소켓 수가 용도 문구("4솟 인내")에 걸리지 않는다', () => {
    expect(items('무기 4솟').length).toBeGreaterThan(1);
  });

  it('이름이 같은 종류(클로 둘)는 등급마다 한 묶음', () => {
    const titles = search('클로 2소켓').groups.map((g) => `${g.item.label.ko}/${g.quality}`);
    expect(titles.length).toBeGreaterThan(0);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('조건 여러 개·등급', () => {
    expect(shape('매직 4솟 쌍패 모너크')).toEqual(shape('매직 쌍패 모너크'));
    expect(shape('패캐 올레 링')).toEqual(shape('링 올레 패캐'));
    for (const r of rulesOf('패캐 올레 링')) expect(r.wanted.map((w) => w.stat)).toEqual(expect.arrayContaining(['item_fastercastrate', 'fireresist', 'poisonresist']));
    expect(new Set(search('매직 4솟 모너크').groups.map((g) => g.quality))).toEqual(new Set(['magic']));
  });

  it('알아들었지만 맞는 규칙이 없으면 빈 결과 + 아이템·조건', () => {
    const r = search('6솟 모너크');
    expect([r.groups, r.items.map((i) => i.code), r.combined]).toEqual([[], ['uit'], { conditions: ['6솟'] }]);
    expect(search('레어 패힛 모너크').combined).toEqual({ conditions: ['패힛'] });
  });

  it('조건이나 아이템을 못 알아들으면 그대로 못 찾음 (수치는 범위 밖)', () => {
    for (const q of ['패캐 20 아뮬', '없는말 모너크', '4솟 없는말', '4솟 5솟 모너크', '쌍패 4솟']) {
      const r = search(q);
      expect([r.groups, r.items, r.combined], q).toEqual([[], [], undefined]);
    }
  });

  it('붙여 써도 띄어 쓴 것과 같은 결과 (순서·등급·조건 여러 개)', () => {
    const cases: [string, string][] = [
      ['쌍패모너크', '쌍패 모너크'], ['모너크쌍패', '쌍패 모너크'], ['매직쌍패모너크', '매직 쌍패 모너크'], ['매직 모너크쌍패', '매직 쌍패 모너크'],
      ['콜블6솟', '콜블 6솟'], ['6솟콜블', '콜블 6솟'], ['에테콜블6솟', '콜블 6솟'], ['노멀콜블6솟', '노멀 콜블 6솟'], ['콜로서스블레이드6소켓', '콜블 6솟'],
      ['4솟쌍패모너크', '4솟 쌍패 모너크'], ['쌍패모너크 4솟', '4솟 쌍패 모너크'], ['막기속도모너크', '패블럭 모너크'],
    ];
    for (const [glued, spaced] of cases) {
      expect(shape(spaced).length, spaced).toBeGreaterThan(0);
      expect(shape(glued), glued).toEqual(shape(spaced));
    }
    expect(search('레어패힛모너크').combined).toEqual({ conditions: ['패힛'] });
  });

  it('붙여 쓴 것은 아이템과 조건이 모두 정확할 때만 나눈다', () => {
    for (const q of ['쌍패모너', '없는말모너크', '쌍패없는말', 'ㅆㅍ모너크', '쌍패4솟']) {
      const r = search(q);
      expect([r.groups, r.items, r.combined], q).toEqual([[], [], undefined]);
    }
  });

  it('원래 결과가 있던 검색어에는 쓰지 않는다', () => {
    for (const q of ['모너크', '쌍패 방패', '지증속 주얼', '상악 벨트', '레어 모너크']) expect(search(q).combined, q).toBeUndefined();
    // 베이스 이름에 조건 같은 낱말이 들어 있어도 이름이 먼저
    expect(search('링 메일').items.map((i) => i.code)).toEqual(['rng']);
  });
});
