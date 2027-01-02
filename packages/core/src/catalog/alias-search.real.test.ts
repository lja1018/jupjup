import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules, userRules } from '../rules/load-rules.test-helper';
import { pickItems, quickAppraise, splitTypes } from './quick';
import { runewordAliases, runewordBaseRules, searchRunewords } from './runewords';
import { TYPE_ALIASES, TYPE_LABELS_KO } from './type-labels';

const catalog = bundledCatalog();
const search = (q: string) => quickAppraise(catalog, storedRules, q);
/** "아이템/등급: 용도, …" */
const found = (q: string) => search(q).groups.map((g) => `${g.item.label.ko}/${g.quality}: ${[...new Set(g.hits.map((h) => h.rule.use ?? '-'))].join(', ')}`);

describe('줄임말 검색', () => {
  it('상악벨트 · 강타장 · 넉백장 → 그 규칙만', () => {
    expect(found('상악벨트')).toEqual(['허리띠/crafted: 상악 벨트']);
    expect(found('상악 벨트')).toEqual(found('상악벨트'));
    expect(found('강타장')).toEqual(['장갑/crafted: 강타장']);
    expect(found('넉백장')).toEqual(['장갑/crafted: 넉백장']);
    expect(search('강타장').items.map((i) => i.code)).toEqual(['glov']);
  });

  it('규칙 use 에 적힌 이름은 모두 검색된다 (룬워드 이름은 룬워드 결과로)', () => {
    const names = new Set(userRules.flatMap((r) => (r.use ?? '').split(/\s*[·/]\s*/)).filter(Boolean));
    expect(names.size).toBeGreaterThan(50);
    const missing = [...names].filter((n) => {
      if (searchRunewords(catalog, n).length) return false;
      return !search(n).groups.some((g) => g.hits.some((h) => h.rule.use?.includes(n)));
    });
    expect(missing).toEqual([]);
  });

  it('종류 이름을 다르게 써도 찾는다', () => {
    expect(found('상악 허리띠')).toEqual(found('상악벨트'));
    expect(found('강타 장갑')).toEqual(found('강타장'));
    expect(found('마나 부츠')).toEqual(['신발/crafted: 마쟁 신발 · 마나 신발']);
    expect(found('삥 목걸이')).toEqual(found('삥 아뮬'));
    expect(found('상악 클러')).toEqual(['클로/magic: 상악', '클로/rare: 상악']);
  });

  it('이름 앞부분·단어 순서가 달라도 찾는다', () => {
    expect(found('상악')).toEqual(['클로/magic: 상악', '클로/rare: 상악', '허리띠/crafted: 상악 벨트']);
    expect(found('네크 광패아뮬')).toEqual(['목걸이/crafted: 광패아뮬 · 네크']);
    expect(found('드라마')).toEqual(['클로/normal: 드라마 클러']);
    // 초성이 베이스 약어 '스웹벨트'(스파이더웹 새시)와 같아도 규칙 이름 초성이 먼저
    expect(found('크랩 ㅅㅇㅂㅌ')[0]).toBe('허리띠/crafted: 상악 벨트');
  });

  it('등급을 함께 쓰면 그 등급만', () => {
    expect(found('삥벨트').map((x) => x.split(':')[0])).toEqual(['허리띠/crafted', '허리띠/rare']);
    expect(found('레어 삥벨트')).toEqual(['허리띠/rare: 삥 벨트']);
    expect(found('크랩상악벨트')).toEqual(found('상악벨트'));
    expect(found('레어 강타장')).toEqual([]);
  });

  it('크래프트 계열을 함께 쓰면 그 계열 규칙만', () => {
    for (const q of ['블러드 강타장', '블러드강타장', '강타장 블러드', '크랩 블러드 강타장', '블러드 강타 장갑']) expect(found(q), q).toEqual(['장갑/crafted: 강타장']);
    expect(found('히트파워 넉백장')).toEqual(found('넉백장'));
    expect(found('블러드 삥벨트')).toEqual(['허리띠/crafted: 삥 벨트']);
    // 다른 계열·등급이면 없음, 계열 + 부위는 조합법 검색 몫
    expect([found('캐스터 강타장'), found('레어 블러드 강타장'), found('블러드 벨트'), found('캐스터 부츠')]).toEqual([[], [], [], []]);
  });

  it('베이스가 하나뿐인 규칙은 그 베이스로, 종류만 정한 규칙은 그 종류 이름으로', () => {
    expect(found('스왑용 영혼')[0]).toBe('모너크/normal: 스왑용 영혼');
    expect(found('크루얼 퀴크니스')).toEqual(['근접 무기/magic: 크루얼 퀴크니스']);
    // 퀵 로로는 레어 은어라 매직 카드가 나오지 않는다 (사용자 2027-01-03)
    for (const q of ['퀵 로로', '퀵로로']) expect(found(q), q).toEqual([]);
  });

  it('용어집의 옵션 은어 → 그 옵션을 요구하는 규칙', () => {
    const { groups } = search('지증속 주얼');
    expect(groups.map((g) => `${g.item.code}/${g.quality}`)).toEqual(['jewl/magic']);
    for (const h of groups[0]!.hits) expect(h.rule.wanted.map((w) => w.stat)).toEqual(expect.arrayContaining(['item_maxdamage_percent', 'item_fasterattackrate']));
    expect(search('앰플').groups.length).toBeGreaterThan(0);
    // 맞추는 법을 적지 않은 여러 옵션 용어는 찾지 않는다
    expect(found('올스탯')).toEqual([]);
  });
});

describe('룬워드 이름·약어 + 종류', () => {
  it('규칙 use 에 안 적힌 이름도 적힌 이름과 같은 결과', () => {
    const same: [string, string[]][] = [
      ['영혼 방패', ['스피릿 방패', '스피리트 방패', 'Spirit 방패', '스피릿방패']],
      ['영혼 검', ['스피릿 검', '스피릿 소드']],
      ['수수께끼 갑옷', ['에니그마 갑옷', '이니그마 갑옷']],
      ['무공 미늘창', ['무한 미늘창', '인피 폴암']],
      ['노멀 영혼 방패', ['노멀 스피릿 방패']],
    ];
    for (const [q, others] of same) {
      expect(found(q).length, q).toBeGreaterThan(0);
      for (const o of others) expect(found(o), o).toEqual(found(q));
    }
  });
  it('뼈대 규칙이 있는 룬워드는 어느 이름으로 찾아도 결과가 같다', () => {
    const types = ['방패', '검', '갑옷', '폴암', '활', '도끼', '뚜껑', '지팡이'];
    const runewords = (catalog.data.runewords ?? []).filter((rw) => runewordBaseRules(rw, storedRules).length);
    expect(runewords.length).toBeGreaterThan(20);
    const different = runewords.flatMap((rw) =>
      types.flatMap((type) => {
        const want = JSON.stringify(found(`${rw.name.ko} ${type}`));
        return [rw.name.en, ...runewordAliases(rw)].filter((n) => JSON.stringify(found(`${n} ${type}`)) !== want).map((n) => `${n} ${type}`);
      }),
    );
    // 다른 아이템 이름과 겹치는 것: "죽음 검" = 죽음 세트의 검(죽음의 손길), "드림 지팡이" ⊂ 호라드림 지팡이
    expect(different).toEqual(['Death 검', '드림 지팡이']);
  });
});

describe('기존 검색은 그대로', () => {
  it('종류·별칭 이름과 똑같은 검색어에는 줄임말 결과가 섞이지 않는다', () => {
    for (const q of ['벨트', '장갑', '부츠', '클러', '뚜껑', '주얼', '반지']) {
      const codes = new Set(Object.keys(TYPE_LABELS_KO).filter((c) => TYPE_LABELS_KO[c] === q || TYPE_ALIASES[c]?.includes(q)));
      for (const i of splitTypes(catalog, pickItems(catalog, q))) if (i.kind === 'type') codes.add(i.code); // 뚜껑 → 바바리안 투구·써클릿 …
      // 같은 이름의 베이스와 그 유니크(벨트 → 밤연기)는 줄임말 결과가 아니다
      expect(search(q).groups.every((g) => codes.has(g.item.code) || g.item.label.ko === q || (g.unique && g.unique.baseCode === pickItems(catalog, q).find((i) => i.kind === 'base')?.code)), q).toBe(true);
    }
  });
  it('룬워드 이름·은어에는 줄임말 결과가 붙지 않는다', () => {
    for (const rw of catalog.data.runewords ?? [])
      for (const n of [rw.name.ko, ...runewordAliases(rw)]) {
        const r = search(n);
        // 줄임말로 찾은 것은 items 에도 들어가므로, 이름으로 찾은 아이템 말고는 없어야 한다
        expect(r.items, n).toEqual(r.groups.some((g) => g.unique) ? [] : splitTypes(catalog, pickItems(catalog, n)));
      }
  });
  it('일부만 맞은 아이템은 앞에 그대로, 줄임말은 그 뒤에', () => {
    expect(found('드루').map((x) => x.split(':')[0])).toEqual(['드루이드 투구/magic', '드루이드 투구/rare', '드루이드 투구/normal', '목걸이/crafted', '써클릿/magic', '써클릿/rare']);
    expect(search('드루').items.map((i) => i.code)).toEqual(['pelt']);
  });
  it('세트·유니크 이름', () => {
    expect(search('트랑장').groups.map((g) => g.unique?.key)).toEqual(["Trang-Oul's Claws"]);
    expect(search('골드랩').groups.map((g) => g.unique?.key)).toEqual(['Goldwrap']);
    expect(search('그리스').groups.every((g) => g.unique)).toBe(true);
  });
});
