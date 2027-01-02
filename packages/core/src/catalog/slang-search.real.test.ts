import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise, stripUpgrade } from './appraise-search';

/** 0건이던 거래 은어 (사용자 2026-12-25) */
const catalog = bundledCatalog();
const search = (q: string) => searchAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).quick.groups.map((g) => `${g.item.code}/${g.quality}`);
const hits = (q: string) => search(q).quick.groups.flatMap((g) => g.hits.map((h) => h.rule));
const origins = (q: string) => [...new Set(hits(q).map((r) => r.id.replace(/~.*/, '')))].sort();
const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];

describe('이름으로 규칙 찾기', () => {
  it('신뢰마 → 신뢰 활 규칙 4개', () => {
    expect(origins('신뢰마')).toEqual(['normal-amazon-bow-4os', 'normal-shadow-bow-4os', 'superior-amazon-bow-4os-ed15', 'superior-shadow-bow-4os-ed15']);
    expect(origins('신뢰마 활')).toEqual(origins('신뢰마'));
    // 화면에 보이는 용도는 '신뢰' 그대로
    expect([...new Set(hits('신뢰마').map((r) => r.use))]).toEqual(['신뢰']);
  });
  it('렘작·우움작 → 참고에 그 룬 작업이 적힌 규칙', () => {
    expect(origins('렘작')).toEqual(['magic-barb-helm-bo-life-3os']);
    expect(origins('우움작')).toEqual(['magic-claw-fools-2os', 'rare-claw-fools-ias40-2os']);
    expect(origins('우움작 클러')).toEqual(['magic-claw-fools-2os', 'rare-claw-fools-ias40-2os']);
  });
  it('크루얼 퀴크니스 → 증뎀 300 + 공속 40 매직 무기', () => {
    expect(origins('크루얼 퀴크니스')).toEqual(['magic-melee-ed300-ias40']);
  });
  it('룬·룬워드 이름과 이름 앞부분의 결과에는 섞이지 않는다', () => {
    for (const q of ['렘', '우움']) expect([shape(q), !!search(q).runes], q).toEqual([[], true]);
    expect(search('신뢰').runewords.map((r) => r.name.en)).toEqual(['Faith']);
    expect(origins('신뢰')).toEqual([]);
    // 카드 이름(크루얼 퀴크니스)의 앞부분은 크루세이더 보우·건틀릿 뒤에
    const groups = search('크루').quick.groups;
    expect(groups.map((g) => g.hits.some((h) => h.rule.id === 'magic-melee-ed300-ias40'))).toEqual(groups.map((_, i) => i === groups.length - 1));
  });
});

describe('바바 투구·드루 투구 (투구 = 뚜껑, 사용자 2026-12-25)', () => {
  it('뚜껑과 같은 결과, 등급을 붙여도 같다', () => {
    for (const cls of ['바바', '드루']) {
      for (const quality of ['', '매직 ', '레어 ', '매직']) {
        const want = shape(`${quality}${cls} 뚜껑`);
        expect(want.length, `${quality}${cls}`).toBeGreaterThan(0);
        for (const q of [`${quality}${cls} 투구`, `${quality}${cls}투구`]) {
          expect(shape(q), q).toEqual(want);
          expect(origins(q), q).toEqual(origins(`${quality}${cls} 뚜껑`));
        }
      }
    }
  });
});

describe('하나라도·합계·소켓 은어', () => {
  it('단일저항·단일스탯: 하나라도 요구하는 규칙', () => {
    const cases: [string, string[]][] = [
      ['단일저항', RES],
      ['부분저항', RES],
      ['단일레지', RES],
      ['인기저항', ['lightresist', 'fireresist', 'poisonresist']],
      ['단일스탯', ['strength', 'dexterity', 'energy', 'vitality']],
    ];
    for (const [q, stats] of cases) {
      const found = hits(q);
      expect(found.length, q).toBeGreaterThan(0);
      for (const r of found) expect(r.wanted.some((w) => stats.includes(w.stat) && !w.sumStats), `${q} ${r.id}`).toBe(true);
    }
  });
  it('레지합: 저항 합계 조건이 있는 규칙만', () => {
    const found = hits('레지합');
    expect(found.length).toBeGreaterThan(0);
    for (const r of found) expect(r.wanted.some((w) => w.sumStats?.every((s) => RES.includes(s))), r.id).toBe(true);
  });
  it('노바: 피격 시(갑옷) 또는 적중 시(검)', () => {
    expect(shape('노바')).toEqual(['tors/magic', 'swor/magic']);
    expect(shape('노바 갑옷')).toEqual(['tors/magic']);
  });
  it('주얼러: 매직 4솟, 써클릿류는 3솟', () => {
    for (const r of hits('주얼러')) {
      expect(r.target.qualities).toEqual(['magic']);
      expect(r.sockets!.min, r.id).toBe(r.target.types!.includes('circ') ? 3 : 4);
    }
    expect(shape('주얼러').sort()).toEqual(['ashd/magic', 'circ/magic', 'shie/magic', 'tors/magic']);
    expect(shape('주얼러 모너크')).toEqual(['uit/magic']);
  });
  it('0건으로 두는 은어 (사용자 2026-12-25)', () => {
    const none = '으뜸 솟 홈 에테 룩용 올스킬 올스탯 리듀스 마뎀감 라깎 콜깎 파깎 포깎 슬타 둔화 쏜즈 매흡 변신 저주 무술 해슴딘 곰소서 휠바바';
    for (const q of none.split(' ')) expect(shape(q), q).toEqual([]);
    // 뎀감은 목걸이와 써클릿 3소켓 규칙이 생겨 결과가 있다 (사용자 2026-12-28)
    expect(shape('뎀감').sort()).toEqual(['amul/magic', 'circ/magic']);
    // 소환은 용도 '소환드루' 가 생겨 결과가 있다 (사용자 2026-12-31)
    expect(shape('소환')).toEqual(['pelt/magic']);
  });
});

describe("'업'·'업업' 떼고 찾기", () => {
  const names = (q: string) => search(q).quick.groups.flatMap((g) => (g.unique ? [g.unique.key] : []));
  it('뗀 검색어와 같은 결과', () => {
    for (const [q, plain] of [['업구교복', '구교복'], ['업업구교복', '구교복'], ['업 구교복', '구교복'], ['구교복 업업', '구교복'], ['에테 업 듀리엘', '에테 듀리엘'], ['에테업듀리엘', '에테 듀리엘']] as const) {
      expect(names(q).length, q).toBeGreaterThan(0);
      expect(names(q), q).toEqual(names(plain));
    }
    expect(search('에테 업 듀리엘').quick.query.ethereal).toBe(true);
  });
  it("원래 '업' 으로 시작하는 이름은 그대로", () => {
    const own = [...(catalog.data.uniques ?? []), ...(catalog.data.bases ?? []), ...(catalog.data.runewords ?? [])].map((x) => x.name.ko).filter((n) => n.startsWith('업'));
    for (const q of ['업보의', ...own]) if (!search(q).notFound) expect(search(q).input, q).toBe(q);
  });
  it('뗄 것이 없거나 한 글자만 남으면 떼지 않는다', () => {
    for (const q of ['업', '업업', '업마', '구교복', '에테 업']) expect(stripUpgrade(q), q).toBeUndefined();
    expect(search('업없는이름').notFound).toBe(true);
  });
});
