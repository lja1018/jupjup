import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise } from './appraise-search';
import { suggestQueries } from './suggest';

const catalog = bundledCatalog();
const search = (q: string) => searchAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).quick.groups.map((g) => [g.item.code, g.quality, g.hits.map((h) => h.rule.id)]);
const runewords = (q: string) => search(q).runewords.map((r) => r.name.en);
const miss = (q: string) => {
  const m = search(q).quick.runewordBase?.miss;
  return m && [m.runeword.name.en, m.item.code, m.reason];
};

const ENIGMA_ARCHON = [
  ['utp', 'normal', ['normal-armor-3os']],
  ['utp', 'superior', ['superior-armor-3os-ed15']],
];

describe('룬워드 + 베이스 검색', () => {
  it('룬워드와, 그 베이스의 규칙 중 그 룬워드에 쓰는 것만', () => {
    expect(runewords('수수 아칸')).toEqual(['Enigma']);
    expect(shape('수수 아칸')).toEqual(ENIGMA_ARCHON);
    expect(runewords('죽숨 콜블')).toEqual(['Breath of the Dying']);
    expect(shape('죽숨 콜블')).toEqual([
      ['7gd', 'normal', ['normal-colossus-blade-6os-eth']],
      ['7gd', 'superior', ['superior-colossus-blade-6os-eth-ed15']],
    ]);
    expect(runewords('인내 세크')).toEqual(['Fortitude']);
    for (const g of search('인내 세크').quick.groups) {
      expect(g.item.code).toBe('uar');
      for (const h of g.hits) expect(h.rule.use).toContain('인내');
    }
  });

  it('순서·약어·정식 이름·영문·초성·이름 일부·문장 부호', () => {
    for (const q of ['아칸 수수', '수수께끼 아콘 플레이트', '아콘 플레이트 수수께끼', 'enigma archon plate', 'ㅅㅅㄲㄲ 아칸', '수수 아콘', '에테 수수 아칸', '수수 아칸?']) {
      expect(shape(q), q).toEqual(ENIGMA_ARCHON);
      expect(runewords(q), q).toEqual(['Enigma']);
    }
    for (const [a, b] of [['죽숨 콜블', '콜블 죽숨'], ['인내 세크', '세크 인내'], ['스피릿 모너크', '모너크 스피릿']] as const) expect(shape(a), a).toEqual(shape(b));
    expect(shape('ㅅㅍㄹ 모너크')).toEqual(shape('스피릿 모너크'));
  });

  it('등급을 쓰면 그 등급만', () => {
    expect(shape('상급 수수 아칸')).toEqual(ENIGMA_ARCHON.slice(1));
    expect(shape('노멀 수수 아칸')).toEqual(ENIGMA_ARCHON.slice(0, 1));
  });

  it('만들 수 있지만 그 룬워드의 규칙이 없으면 룬워드 + 빈 묶음', () => {
    for (const [q, name, code] of [['인내 콜블', 'Fortitude', '7gd'], ['꿈 모너크', 'Dream', 'uit'], ['통찰 활', 'Insight', 'bow']] as const) {
      expect(runewords(q), q).toEqual([name]);
      expect(shape(q), q).toEqual([[code, 'normal', []]]);
    }
  });

  it('만들 수 없으면 이유: 종류 · 소켓 · 등급', () => {
    expect(miss('수수 모너크')).toEqual(['Enigma', 'uit', { kind: 'type' }]);
    expect(miss('모너크 수수')).toEqual(miss('수수 모너크'));
    expect(miss('수수 방패')).toEqual(['Enigma', 'shld', { kind: 'type' }]);
    expect(miss('꿈 샤코')).toEqual(['Dream', 'uap', { kind: 'sockets', max: 2 }]);
    expect(miss('매직 수수 아칸')).toEqual(['Enigma', 'utp', { kind: 'quality' }]);
    expect(search('수수 모너크')).toMatchObject({ notFound: false, runewords: [], quick: { groups: [] } });
  });

  it('한쪽을 못 알아들으면 그대로 못 찾음', () => {
    for (const q of ['없는말 아칸', '수수 없는말', '수 아칸', '수수 아', '수수께기 아칸']) expect(search(q).notFound, q).toBe(true);
    expect(suggestQueries(catalog, storedRules, '수수 없는말')).toEqual([]);
  });
});

describe('붙여 쓴 룬워드 + 베이스', () => {
  it('띄어 쓴 것과 같은 결과 (순서·정식 이름·이름 앞부분·등급·에테)', () => {
    for (const q of ['수수아칸', '아칸수수', '수수께끼아콘플레이트', '수수께아칸', '에테수수아칸', '수수아칸?']) {
      expect(shape(q), q).toEqual(ENIGMA_ARCHON);
      expect(runewords(q), q).toEqual(['Enigma']);
    }
    for (const [glued, spaced] of [['콜블죽숨', '콜블 죽숨'], ['인내세크', '인내 세크'], ['스피릿모너크', '스피릿 모너크'], ['상급수수아칸', '상급 수수 아칸']] as const) {
      expect(shape(glued), glued).toEqual(shape(spaced));
      expect(runewords(glued), glued).toEqual(runewords(spaced));
    }
  });

  it('규칙 없음 · 만들 수 없음 안내도 띄어 쓴 것과 같음', () => {
    expect(shape('인내콜블')).toEqual([['7gd', 'normal', []]]);
    expect(miss('수수모너크')).toEqual(miss('수수 모너크'));
  });

  it('붙여 쓴 것은 이름이 정확할 때만 (초성·이름 일부만 맞은 베이스는 나누지 않음)', () => {
    for (const q of ['ㅅㅅㄲㄲ아칸', '수수아콘', '수아칸', '수수께기아칸']) expect(search(q).notFound, q).toBe(true);
  });
});

describe('룬워드 + 베이스 + 조건', () => {
  const SORROW_COLOSSUS = [
    ['7gd', 'normal', ['normal-colossus-blade-5os']],
    ['7gd', 'superior', ['superior-colossus-blade-5os-ed15']],
  ];
  it('소켓 수를 함께 쓰면 그 조건에 맞는 룬워드 규칙만 (순서·띄어 쓰기 무관)', () => {
    for (const q of ['콜블 5솟 슬픔', '슬픔 콜블 5솟', '5솟 슬픔 콜블', '콜블 5 솟 슬픔', '콜블5솟슬픔', '슬픔콜블 5솟']) {
      expect(shape(q), q).toEqual(SORROW_COLOSSUS);
      expect(runewords(q), q).toEqual(['Grief']);
    }
  });
  it('조건이 안 맞으면 조건 안내 (룬워드 이름도 조건으로)', () => {
    const r = search('콜블 4솟 슬픔');
    expect(r.notFound).toBe(false);
    expect(r.quick.groups).toEqual([]);
    expect(r.quick.items.map((i) => i.code)).toEqual(['7gd']);
    expect(r.quick.combined).toEqual({ conditions: ['슬픔', '4솟'] });
  });
});

describe('전부터 결과가 있던 검색어는 그대로', () => {
  it('다른 검색의 결과를 쓴다', () => {
    for (const q of ['스피릿 방패', '에니그마 갑옷', '인피 폴암', '수수 갑옷', '갑옷 수수', '쌍패 모너크', '콜블 6솟', '수수', '인내', '아칸', '모너크', '레어 쌍패 모너크', '블러드 벨트', '드림 스피리트']) {
      expect(search(q).notFound, q).toBe(false);
      expect(search(q).quick.runewordBase, q).toBeUndefined();
    }
  });
  it('결과', () => {
    expect(shape('스피릿 방패')).toEqual([
      ['uit', 'normal', ['normal-monarch-4os', 'normal-monarch-4os-eth']],
      ['uit', 'superior', ['superior-monarch-4os-ed15', 'superior-monarch-4os-eth-ed15']],
    ]);
    expect(shape('인피 폴암')).toEqual([
      ['scy', 'normal', ['normal-scythe-4os-eth', 'normal-scythe-4os']],
      ['pole', 'normal', ['normal-elite-polearm-4os-eth']],
      ['pole', 'superior', ['superior-elite-polearm-4os-eth-ed15']],
    ]);
    expect(runewords('스피릿 방패')).toEqual([]);
    expect(runewords('수수')).toEqual(['Enigma']);
    expect(search('수수').quick.groups.map((g) => g.unique?.name.ko)).toEqual(['나즈의 수수께끼']);
    expect([...new Set(search('쌍패 모너크').quick.groups.map((g) => g.item.code))]).toEqual(['uit']);
    expect(runewords('쌍패 모너크')).toEqual([]);
    // 조건으로 알아들은 안내도 그대로
    expect(search('레어 쌍패 모너크').quick.combined).toEqual({ conditions: ['쌍패'] });
  });
});
