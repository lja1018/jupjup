import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { quickAppraise, pickItems } from '../catalog/quick';
import { searchRunewords } from '../catalog/runewords';
import { TYPE_LABELS_KO } from '../catalog/type-labels';
import { squash } from '../i18n/text';
import { glossaryMatches } from './glossary';
import { storedRules } from './load-rules.test-helper';
import { TERMS } from './terms';

/** 등록한 약어가 실제 데이터의 대상을 가리키고, 검색하면 그 대상이 나오는지 (terms.json 전체) */
const catalog = bundledCatalog();
const uniques = catalog.data.uniques ?? [];
const runewords = catalog.data.runewords ?? [];
const stats = new Set(catalog.data.stats.map((s) => s.stat));
const pairs = (rec: Record<string, string[]>) => Object.entries(rec).flatMap(([key, aliases]) => aliases.map((alias) => [alias, key] as const));
const quick = (q: string) => quickAppraise(catalog, [], q);

describe('없는 대상 키가 없다', () => {
  it.each([
    ['bases', TERMS.bases, (k: string) => !!catalog.base(k)],
    ['types', TERMS.types, (k: string) => k in TYPE_LABELS_KO && !!catalog.itemType(k)],
    ['uniques', TERMS.uniques, (k: string) => uniques.some((u) => u.key === k && u.spawnable)],
    ['sets', TERMS.sets, (k: string) => uniques.some((u) => u.setKey === k)],
    ['runewords', TERMS.runewords, (k: string) => runewords.some((r) => r.name.en === k)],
  ] as const)('%s', (_, rec, exists) => {
    expect(Object.keys(rec).filter((k) => !exists(k))).toEqual([]);
  });
  it('stats: 스탯·기술 번호', () => {
    const bad = TERMS.stats.flatMap((t) =>
      t.stats.filter((s) => !stats.has(s.stat) || (/skill/.test(s.stat) && s.param !== undefined && !/addskill_tab|classskills/.test(s.stat) && !catalog.skill(s.param))).map((s) => `${t.term}:${s.stat}:${s.param}`),
    );
    expect(bad).toEqual([]);
  });
});

describe('약어로 검색하면 대상이 나온다', () => {
  it('베이스', () => {
    const miss = pairs(TERMS.bases).filter(([a, code]) => !pickItems(catalog, a, 200).some((i) => i.kind === 'base' && i.code === code) && !pickItems(catalog, a, 200).some((i) => i.kind === 'type' && i.code === catalog.base(code)!.type));
    expect(miss).toEqual([]);
  });
  it('종류', () => {
    expect(pairs(TERMS.types).filter(([a, code]) => !pickItems(catalog, a, 200).some((i) => i.kind === 'type' && i.code === code))).toEqual([]);
  });
  it('세트·유니크 아이템', () => {
    expect(pairs(TERMS.uniques).filter(([a, key]) => !quick(a).groups.some((g) => g.unique?.key === key))).toEqual([]);
  });
  it('세트 전체', () => {
    expect(pairs(TERMS.sets).filter(([a, key]) => !quick(a).groups.some((g) => g.unique?.setKey === key))).toEqual([]);
  });
  it('룬워드', () => {
    expect(pairs(TERMS.runewords).filter(([a, en]) => !searchRunewords(catalog, a).some((r) => r.name.en === en))).toEqual([]);
  });
  it('규칙 용도', () => {
    const uses = new Set(storedRules.flatMap((r) => r.use?.split(/\s*[·/]\s*/) ?? []));
    expect(Object.keys(TERMS.uses).filter((u) => !uses.has(u))).toEqual([]);
  });
  it('옵션 (용어집)', () => {
    expect(TERMS.stats.filter((t) => !glossaryMatches(t.term).includes(t))).toEqual([]);
  });
  it('유니크를 가리키는 베이스 약어는 그 베이스의 유니크도 찾는다 (스웹 → 거미 그물띠, 모넉 → 폭풍막이)', () => {
    const names = (q: string) => quick(q).groups.filter((g) => g.unique).map((g) => g.unique!.name.ko);
    expect(names('스웹')).toEqual(['거미 그물띠']);
    expect(names('유닉 모넉')).toEqual(['폭풍막이']);
    expect(names('자카룸')).toEqual(expect.arrayContaining(['자카룸의 전령', '용비늘']));
  });
});

/** 한 약어가 여러 대상을 가리키는 것은 소유자가 정한 것만 */
const SHARED: Record<string, string[]> = {
  링: ['types:ring', 'bases:rin'],
  클러: ['types:h2h', 'types:h2h2'],
  쌍패: ['stats:toblock+item_fasterblockrate', 'stats:item_fastermovevelocity+item_fastergethitrate'],
  노바: ['stats:item_skillonhit/48+item_skillongethit/48'],
  자카룸: ['bases:pae', 'uniques:Herald of Zakarum'],
  자카럼: ['bases:pae', 'uniques:Herald of Zakarum'],
  그리폰: ['bases:dr7', "uniques:Griffon's Eye"],
  스피어: ['types:spea', 'stats:item_singleskill/84'],
  스킬: ['stats:item_addclassskills', 'stats:item_addskill_tab'],
  자벨: ['types:jave', 'stats:item_addskill_tab/2'],
  소환: ['stats:item_addskill_tab/8', 'stats:item_addskill_tab/15'],
  보우: ['types:bow', 'stats:item_addskill_tab/0'],
  전투: ['stats:item_addskill_tab/9', 'stats:item_addskill_tab/12'],
  민: ['stats:mindamage', 'stats:dexterity'],
  뎀감: ['stats:damageresist', 'stats:normal_damage_reduction'],
  매흡: ['stats:item_absorbmagic', 'stats:item_absorbmagic_percent'],
  이치킬: ['stats:item_healafterkill', 'stats:item_manaafterkill'],
};

describe('약어 중복', () => {
  const targets = new Map<string, Set<string>>();
  const put = (alias: string, target: string) => targets.set(squash(alias), (targets.get(squash(alias)) ?? new Set()).add(target));
  for (const sec of ['bases', 'types', 'uniques', 'sets', 'runewords'] as const) for (const [a, k] of pairs(TERMS[sec])) put(a, `${sec}:${k}`);
  for (const t of TERMS.stats) if (t.stats.length) put(t.term, `stats:${t.stats.map((s) => s.stat + (s.param !== undefined ? `/${s.param}` : '')).join('+')}`);
  it('여러 대상을 가리키는 약어는 정해 둔 것만', () => {
    const multi = [...targets].filter(([, t]) => t.size > 1).map(([a, t]) => [a, [...t].sort()] as const);
    const allowed = Object.entries(SHARED).map(([a, t]) => [squash(a), [...t].sort()] as const).filter(([a]) => (targets.get(a)?.size ?? 0) > 1);
    expect(Object.fromEntries(multi)).toEqual(Object.fromEntries(allowed));
  });
  it('같은 대상에 같은 약어를 두 번 넣지 않는다 (띄어쓰기만 다른 것은 허용)', () => {
    const dup = (['bases', 'types', 'uniques', 'sets', 'runewords'] as const).flatMap((sec) => Object.entries(TERMS[sec]).filter(([, a]) => new Set(a).size !== a.length).map(([k]) => `${sec}:${k}`));
    expect(dup).toEqual([]);
  });
  it('약어가 다른 아이템의 정식 이름을 가리지 않는다', () => {
    const own = new Map<string, string>();
    for (const b of catalog.data.bases.filter((x) => x.spawnable)) for (const n of [b.name.ko, b.name.en]) own.set(squash(n), `bases:${b.code}`);
    for (const u of uniques.filter((x) => x.spawnable)) for (const n of [u.name.ko, u.name.en]) own.set(squash(n), `uniques:${u.key}`);
    for (const r of runewords) for (const n of [r.name.ko, r.name.en]) own.set(squash(n), `runewords:${r.name.en}`);
    const hidden = (['bases', 'uniques', 'sets', 'runewords'] as const).flatMap((sec) => pairs(TERMS[sec]).filter(([a, k]) => own.has(squash(a)) && own.get(squash(a)) !== `${sec}:${k}`).map(([a, k]) => `${a} → ${sec}:${k} (이름: ${own.get(squash(a))})`));
    expect(hidden).toEqual([]);
  });
});
