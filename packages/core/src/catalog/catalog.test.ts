import type { AffixRecord, ItemBaseRecord, ItemTypeRecord } from '@jupjup/data';
import { describe, expect, it } from 'vitest';
import { createCatalog, type CatalogData } from './catalog';
import { affixLevel, itemLevelRange } from './item-level';
import { affixesConflict, craftedAffixCountChances, craftedItemLevel, possibleAffixes } from './possible';
import { flattenStats, resolveMod, splitPicks } from './properties';
import { uniqueMeets } from './uniques';

// ---- 작은 인라인 데이터 ----

const type = (code: string, parents: string[], ancestors: string[], o: Partial<ItemTypeRecord> = {}): ItemTypeRecord => ({
  code, name: code, parents, ancestors, bodyLocs: [], alwaysMagic: false, canBeRare: true,
  alwaysNormal: false, beltable: false, throwable: false, maxSockets: [0, 0, 0],
  maxSocketsLevelThreshold: [25, 40], rarity: 1, ...o,
});
const base = (code: string, t: string, level: number, magicLevel = 0): ItemBaseRecord => ({
  code, category: 'misc', nameKey: code, name: { ko: code, en: code }, type: t, level,
  levelReq: 0, magicLevel, maxSockets: 0, reqStr: 0, reqDex: 0, spawnable: true, version: 100,
  noDurability: true, quest: false,
});
let n = 0;
const affix = (o: Partial<AffixRecord> & Pick<AffixRecord, 'kind' | 'mods' | 'includeTypes'>): AffixRecord => ({
  id: `${o.kind[0]}${n++}`, nameKey: 'x', name: { ko: 'x', en: 'x' }, version: 100, spawnable: true,
  rare: true, level: 1, levelReq: 0, frequency: 1, group: n, excludeTypes: [], ...o,
});

const data: CatalogData = {
  itemTypes: [
    type('misc', [], []),
    type('armo', [], []),
    type('weap', [], []),
    type('helm', ['armo'], ['armo']),
    type('circ', ['helm'], ['helm', 'armo']),
    type('char', ['misc'], ['misc'], { alwaysMagic: true, canBeRare: false }),
    type('scha', ['char'], ['char', 'misc'], { alwaysMagic: true, canBeRare: false }),
    type('jewl', ['misc'], ['misc'], { alwaysMagic: true }),
    type('gold', ['misc'], ['misc'], { alwaysNormal: true }),
    type('weap', [], []),
    type('orb', ['weap'], ['weap'], { classCode: 'sor' }),
    type('amul', ['misc'], ['misc']),
  ],
  bases: [base('cm1', 'scha', 28), base('ci0', 'circ', 24, 3), base('jew', 'jewl', 1), base('gld', 'gold', 1),
    base('ob1', 'orb', 1, 1), base('amu', 'amul', 1)],
  affixes: [
    affix({ kind: 'suffix', nameKey: 'vita', level: 47, mods: [{ property: 'hp', min: 16, max: 20 }], includeTypes: ['scha'], rare: false }),
    affix({ kind: 'suffix', nameKey: 'toohigh', level: 110, mods: [{ property: 'hp', min: 46, max: 50 }], includeTypes: ['char'] }),
    affix({ kind: 'prefix', nameKey: 'prism', level: 55, mods: [{ property: 'res-all', min: 21, max: 30 }], includeTypes: ['circ', 'jewl'], rare: false }),
    affix({ kind: 'prefix', nameKey: 'shim', level: 25, maxLevel: 40, mods: [{ property: 'res-all', min: 5, max: 10 }], includeTypes: ['armo', 'jewl'], group: 99 }),
    affix({ kind: 'prefix', nameKey: 'shim2', level: 41, mods: [{ property: 'res-all', min: 11, max: 15 }], includeTypes: ['armo'], group: 99 }),
    affix({ kind: 'suffix', nameKey: 'noarmor', level: 1, mods: [{ property: 'str', min: 1, max: 2 }], includeTypes: ['misc', 'armo'], excludeTypes: ['helm'] }),
    affix({ kind: 'suffix', nameKey: 'old', level: 1, spawnable: false, mods: [{ property: 'str', min: 1, max: 1 }], includeTypes: ['misc'] }),
    affix({ kind: 'prefix', nameKey: 'grp', level: 1, mods: [{ property: 'one-of', propertyGroup: true, min: 0, max: 1 }], includeTypes: ['jewl'] }),
    affix({ kind: 'prefix', nameKey: 'sorfire', level: 1, classSpecific: 'sor', mods: [{ property: 'str', min: 1, max: 1 }], includeTypes: ['orb', 'amul'] }),
    affix({ kind: 'prefix', nameKey: 'necbone', level: 1, classSpecific: 'nec', mods: [{ property: 'str', min: 1, max: 1 }], includeTypes: ['orb', 'amul'] }),
    affix({ kind: 'suffix', nameKey: 'samegroup', level: 1, group: 99, mods: [{ property: 'str', min: 1, max: 1 }], includeTypes: ['misc'] }),
  ],
  properties: [
    { code: 'hp', stats: [{ func: 1, stat: 'maxhp' }] },
    { code: 'str', stats: [{ func: 1, stat: 'strength' }] },
    { code: 'res-all', stats: [{ func: 1, stat: 'fireresist' }, { func: 3, stat: 'coldresist' }] },
    { code: 'dmg%', stats: [{ func: 7 }] },
    { code: 'dmg-fire', stats: [{ func: 15, stat: 'firemindam' }, { func: 16, stat: 'firemaxdam' }] },
    { code: 'hit-skill', stats: [{ func: 11, stat: 'item_skillonhit' }] },
    { code: 'charged', stats: [{ func: 19, stat: 'item_charged_skill' }] },
    { code: 'hp/lvl', stats: [{ func: 17, stat: 'item_hp_perlevel' }] },
    { code: 'sor', stats: [{ func: 21, stat: 'item_addclassskills', val: 1 }] },
    { code: 'skilltab', stats: [{ func: 10, stat: 'item_addskill_tab' }] },
    { code: 'oskill', stats: [{ func: 1, stat: 'item_singleskill' }] },
    { code: 'ghost', stats: [{ func: 1, stat: 'not_a_stat' }] },
  ],
  propertyGroups: [
    { code: 'one-of', id: 0, pickMode: 2, options: [
      { property: 'str', min: 3, max: 5, chance: 1 },
      { property: 'hp', min: 10, max: 15, chance: 2 },
    ] },
    { code: 'all-of', id: 1, pickMode: 0, options: [
      { property: 'str', min: 1, max: 1, chance: 0 },
      { property: 'one-of', min: 0, max: 0, chance: 0 },
    ] },
    { code: 'loop', id: 2, pickMode: 1, options: [{ property: 'loop', min: 0, max: 0, chance: 1 }] },
  ],
  stats: [
    'maxhp', 'strength', 'fireresist', 'coldresist', 'item_maxdamage_percent', 'item_mindamage_percent',
    'firemindam', 'firemaxdam', 'item_skillonhit', 'item_charged_skill', 'item_hp_perlevel',
    'item_addclassskills', 'item_addskill_tab',
  ].map((stat, id) => ({ stat, id, signed: false }))
    .concat([{ stat: 'item_singleskill', id: 97, signed: false, saveParamBits: 9 } as never]),
  strings: { jew: { ko: '주얼', en: 'Jewel' } },
};

const catalog = createCatalog(data);
const names = (xs: { affix: AffixRecord }[]) => xs.map((x) => x.affix.nameKey);

describe('catalog', () => {
  it('resolves type chains, base types, and slots', () => {
    expect(catalog.typeChain('circ')).toEqual(['circ', 'helm', 'armo']);
    expect(catalog.typeChain('nope')).toEqual([]);
    expect([...catalog.baseTypes(catalog.base('cm1')!)]).toEqual(['scha', 'char', 'misc']);
    expect(catalog.slotOf(catalog.typeChain('circ'))).toBe('head');
    expect(catalog.slotOf(catalog.typeChain('scha'))).toBe('charm');
    expect(catalog.slotOf(catalog.typeChain('jewl'))).toBe('jewel');
    expect(catalog.text('jew')).toEqual({ ko: '주얼', en: 'Jewel' });
  });
});

describe('affixLevel', () => {
  it.each([
    // [ilvl, qlvl, magic lvl, alvl]
    [61, 28, 0, 47], // ilvl − ⌊qlvl/2⌋
    [60, 28, 0, 46],
    [98, 1, 0, 98],
    [99, 1, 0, 99], // 2·ilvl − 99 구간
    [68, 60, 0, 38],
    [70, 60, 0, 41],
    [52, 24, 3, 55], // magic lvl 가산
    [50, 85, 18, 99], // ilvl < qlvl → ilvl = qlvl, 99 상한
    [120, 1, 0, 99], // ilvl 상한
  ])('ilvl %i, qlvl %i, magic %i → alvl %i', (ilvl, level, magicLevel, expected) => {
    expect(affixLevel(ilvl, { level, magicLevel })).toBe(expected);
  });

  it('itemLevelRange gives the ilvl window or undefined', () => {
    expect(itemLevelRange({ level: 28, magicLevel: 0 }, { level: 47 })).toEqual({ min: 61, max: 99 });
    expect(itemLevelRange({ level: 1, magicLevel: 0 }, { level: 25, maxLevel: 40 })).toEqual({ min: 25, max: 40 });
    expect(itemLevelRange({ level: 1, magicLevel: 0 }, { level: 110 })).toBeUndefined();
  });
});

describe('resolveMod', () => {
  const r = (property: string, min: number, max: number, param?: string) =>
    resolveMod(catalog, param === undefined ? { property, min, max } : { property, min, max, param });

  it('func 1/3 — same range on every listed stat', () => {
    expect(r('res-all', 5, 10)).toEqual({
      kind: 'stats', property: 'res-all',
      stats: [{ stat: 'fireresist', min: 5, max: 10 }, { stat: 'coldresist', min: 5, max: 10 }],
    });
  });

  it('func 7 — implicit stats (skips stats missing from ItemStatCost)', () => {
    expect(flattenStats([r('dmg%', 10, 20)]).map((s) => s.stat)).toEqual([
      'item_maxdamage_percent', 'item_mindamage_percent',
    ]);
  });

  it('func 15/16 — fixed min and max', () => {
    expect(flattenStats([r('dmg-fire', 3, 9)])).toEqual([
      { stat: 'firemindam', min: 3, max: 3 },
      { stat: 'firemaxdam', min: 9, max: 9 },
    ]);
  });

  it('func 11/19 — skill level from max, chance/charges from min', () => {
    expect(flattenStats([r('hit-skill', 10, 3, 'Frost Nova')])).toEqual([
      { stat: 'item_skillonhit', min: 3, max: 3, chance: 10, param: 'Frost Nova' },
    ]);
    expect(flattenStats([r('charged', 20, 5, '54')])).toEqual([
      { stat: 'item_charged_skill', min: 5, max: 5, charges: 20, param: 54 },
    ]);
  });

  it('func 17 — value comes from param, else min~max', () => {
    expect(flattenStats([r('hp/lvl', 0, 0, '8')])).toEqual([{ stat: 'item_hp_perlevel', min: 8, max: 8 }]);
    expect(flattenStats([r('hp/lvl', 2, 4)])).toEqual([{ stat: 'item_hp_perlevel', min: 2, max: 4 }]);
  });

  it('func 21 — class id from Properties val; func 10 — tab from param', () => {
    expect(flattenStats([r('sor', 1, 2)])).toEqual([{ stat: 'item_addclassskills', min: 1, max: 2, param: 1 }]);
    expect(flattenStats([r('skilltab', 1, 1, '3')])).toEqual([{ stat: 'item_addskill_tab', min: 1, max: 1, param: 3 }]);
  });

  it('func 1 keeps param only for stats that save a param', () => {
    expect(flattenStats([r('oskill', 1, 3, 'Teleport')])).toEqual([
      { stat: 'item_singleskill', min: 1, max: 3, param: 'Teleport' },
    ]);
    expect(flattenStats([r('str', 1, 3, '7')])).toEqual([{ stat: 'strength', min: 1, max: 3 }]);
  });

  it('property groups: PickMode 1/2 → pick, candidates keep their own ranges and chance', () => {
    const g = resolveMod(catalog, { property: 'one-of', propertyGroup: true, min: 0, max: 1 });
    expect(g).toMatchObject({ kind: 'group', mode: 'pick', pickMode: 2, picks: { min: 0, max: 1 } });
    expect(g.kind === 'group' && g.candidates.map((c) => c.chance)).toEqual([1, 2]);
    expect(flattenStats([g]).map((s) => `${s.stat} ${s.min}-${s.max}`)).toEqual(['strength 3-5', 'maxhp 10-15']);
  });

  it('property groups: PickMode 0 → all, nested groups, cycles', () => {
    const g = resolveMod(catalog, { property: 'all-of', propertyGroup: true, min: 1, max: 1 });
    expect(g).toMatchObject({ kind: 'group', mode: 'all' });
    expect(g.kind === 'group' && g.candidates[1]).toMatchObject({ kind: 'group', group: 'one-of', mode: 'pick' });
    expect(flattenStats([g]).map((s) => s.stat)).toEqual(['strength', 'strength', 'maxhp']);
    const loop = resolveMod(catalog, { property: 'loop', propertyGroup: true, min: 0, max: 0 });
    expect(loop.kind === 'group' && loop.candidates[0]).toMatchObject({ kind: 'unknown', reason: '속성 묶음 순환 참조' });
  });

  it('splitPicks: pick 이고 1~1 일 때만 "하나만" 으로 분리', () => {
    const group = (property: string, min: number, max: number) => resolveMod(catalog, { property, propertyGroup: true, min, max });
    const names = (x: { stat: string }[]) => x.map((s) => s.stat);
    const one = splitPicks([r('str', 1, 1), group('one-of', 1, 1)]);
    expect(names(one.fixed)).toEqual(['strength']);
    expect(one.picks.map((p) => p.map(names))).toEqual([[['strength'], ['maxhp']]]);
    // 0~1 은 몇 개가 붙는지 모름 → 나누지 않음
    expect(splitPicks([group('one-of', 0, 1)])).toMatchObject({ fixed: [{ stat: 'strength' }, { stat: 'maxhp' }], picks: [] });
    // mode 'all' 은 전부 적용
    expect(splitPicks([group('all-of', 1, 1)]).fixed[0]).toMatchObject({ stat: 'strength', min: 1, max: 1 });
  });

  it('uniqueMeets: 무작위 묶음은 후보 하나만 더한다', () => {
    const hp = (v: number) => ({ stat: 'maxhp', min: v, max: v });
    const stats = { fixed: [hp(10)], picks: [[[hp(5)], [hp(7)], [{ stat: 'strength', min: 3, max: 3 }]]] };
    expect(uniqueMeets(stats, { stat: 'maxhp', min: 17 })).toBe(true);
    expect(uniqueMeets(stats, { stat: 'maxhp', min: 18 })).toBe(false);
    expect(uniqueMeets(stats, { stat: 'strength', min: 3 })).toBe(true);
    expect(uniqueMeets(stats, { stat: 'dexterity' })).toBe(false);
  });

  it('reports unknown properties', () => {
    expect(r('nope', 1, 1).kind).toBe('unknown');
    expect(r('ghost', 1, 1)).toMatchObject({ kind: 'unknown', reason: '해석 가능한 스탯 없음' });
  });
});

describe('possibleAffixes', () => {
  it('filters by type hierarchy, exclude types, and spawnable', () => {
    const res = possibleAffixes(catalog, { typeCode: 'circ', quality: 'magic' });
    expect(names(res.prefixes)).toEqual(['prism', 'shim', 'shim2']);
    // noarmor 는 helm 제외, old 는 spawnable=0
    expect(names(res.suffixes)).toEqual([]);
    expect(names(possibleAffixes(catalog, { typeCode: 'circ', quality: 'magic', includeUnspawnable: true }).suffixes)).toEqual([]);
    expect(names(possibleAffixes(catalog, { typeCode: 'jewl', quality: 'magic', includeUnspawnable: true }).suffixes)).toEqual(['noarmor', 'old', 'samegroup']);
  });

  it('rare drops magic-only affixes and refuses non-rare types', () => {
    expect(names(possibleAffixes(catalog, { typeCode: 'circ', quality: 'rare' }).prefixes)).toEqual(['shim', 'shim2']);
    const charm = possibleAffixes(catalog, { baseCode: 'cm1', quality: 'rare' });
    expect(charm.suffixes).toEqual([]);
    expect(charm.notes).toEqual(['이 타입은 레어/크래프트로 나오지 않음']);
    expect(possibleAffixes(catalog, { baseCode: 'gld', quality: 'magic' }).notes).toEqual(['항상 노멀로만 나오는 타입']);
  });

  it('with a base: attaches ilvl ranges and drops unreachable affixes (alvl > 99)', () => {
    const res = possibleAffixes(catalog, { baseCode: 'cm1', quality: 'magic' });
    expect(res.suffixes.map((s) => [s.affix.nameKey, s.itemLevel])).toEqual([
      ['vita', { min: 61, max: 99 }],
      ['noarmor', { min: 1, max: 99 }],
      ['samegroup', { min: 1, max: 99 }],
    ]);
    const circ = possibleAffixes(catalog, { baseCode: 'ci0', quality: 'magic' });
    expect(circ.prefixes.find((p) => p.affix.nameKey === 'prism')!.itemLevel).toEqual({ min: 52, max: 99 });
  });

  it('with base + item level: keeps only affixes in the alvl window', () => {
    const lo = possibleAffixes(catalog, { baseCode: 'ci0', quality: 'magic', itemLevel: 30 });
    expect(lo.affixLevel).toBe(33);
    expect(names(lo.prefixes)).toEqual(['shim']);
    const hi = possibleAffixes(catalog, { baseCode: 'ci0', quality: 'magic', itemLevel: 60 });
    expect(names(hi.prefixes)).toEqual(['prism', 'shim2']);
  });

  it('ignores item level without a base, with a note', () => {
    const res = possibleAffixes(catalog, { typeCode: 'circ', quality: 'magic', itemLevel: 10 });
    expect(res.prefixes).toHaveLength(3);
    expect(res.notes).toEqual(['베이스를 모르면 아이템 레벨 조건은 적용하지 않음']);
  });

  it('limits and conflicts', () => {
    expect(possibleAffixes(catalog, { typeCode: 'circ', quality: 'magic' }).limits).toEqual({ prefix: 1, suffix: 1, total: 2 });
    expect(possibleAffixes(catalog, { typeCode: 'circ', quality: 'rare' }).limits).toEqual({ prefix: 3, suffix: 3, total: 6 });
    expect(possibleAffixes(catalog, { typeCode: 'jewl', quality: 'rare' }).limits).toEqual({ prefix: 3, suffix: 3, total: 4 });
    const [shim, shim2] = ['shim', 'shim2'].map((k) => data.affixes.find((a) => a.nameKey === k)!);
    expect(affixesConflict(shim!, shim2!)).toBe(true);
    expect(affixesConflict(shim!, data.affixes[0]!)).toBe(false);
    // 같은 group 이면 접두·접미 사이에도 충돌
    expect(affixesConflict(shim!, data.affixes.find((a) => a.nameKey === 'samegroup')!)).toBe(true);
  });

  it('classspecific: class items take only their class; non-class items take any', () => {
    expect(names(possibleAffixes(catalog, { baseCode: 'ob1', quality: 'magic' }).prefixes)).toEqual(['sorfire']);
    expect(names(possibleAffixes(catalog, { baseCode: 'amu', quality: 'magic' }).prefixes)).toEqual(['sorfire', 'necbone']);
  });

  it('crafted item level and affix count chances (classic.battle.net example)', () => {
    // clvl 78, 재료 ilvl 85, 버서커 액스 qlvl 86 → 39+42=81 → qlvl 86
    expect(craftedItemLevel(78, 85, 86)).toBe(86);
    expect(affixLevel(86, { level: 86, magicLevel: 0 })).toBe(73);
    expect(craftedItemLevel(99, 99, 1)).toBe(98);
    expect(craftedAffixCountChances(30)).toEqual({ 1: 0.4, 2: 0.2, 3: 0.2, 4: 0.2 });
    expect(craftedAffixCountChances(31)[2]).toBe(0.6);
    expect(craftedAffixCountChances(70)[3]).toBe(0.8);
    expect(craftedAffixCountChances(71)[4]).toBe(1);
  });

  it('reports unknown base/type', () => {
    expect(possibleAffixes(catalog, { baseCode: 'zzz', quality: 'magic' }).notes).toEqual(['베이스 "zzz" 없음']);
    expect(possibleAffixes(catalog, { typeCode: 'zzz', quality: 'magic' }).notes).toEqual(['타입 "zzz" 없음']);
    expect(possibleAffixes(catalog, { quality: 'magic' }).notes).toEqual(['baseCode 또는 typeCode 가 필요함']);
  });
});
