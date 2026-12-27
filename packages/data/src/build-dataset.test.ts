import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDataset,
  EXCEL_FILES,
  MissingSourceError,
  OPTIONAL_EXCEL_FILES,
  type RawInput,
} from './build-dataset.ts';

const FIXTURE = join(import.meta.dirname, '__fixtures__', '2.6');

function loadFixture(): RawInput {
  const input: RawInput = { patch: '2.6', excel: {}, strings: {} };
  for (const f of [...EXCEL_FILES, ...OPTIONAL_EXCEL_FILES]) {
    input.excel[f] = readFileSync(join(FIXTURE, 'excel', `${f}.txt`), 'utf8');
  }
  for (const f of ['item-names', 'item-nameaffixes', 'item-modifiers', 'skills']) {
    input.strings[f] = readFileSync(join(FIXTURE, 'strings', `${f}.json`), 'utf8');
  }
  return input;
}

/** 몬스터·지역 이름 파일은 strings.json 에 들어가지 않아 드롭 테스트에서만 읽는다 */
function loadDropFixture(): RawInput {
  const input = loadFixture();
  for (const f of ['monsters', 'levels']) input.strings[f] = readFileSync(join(FIXTURE, 'strings', `${f}.json`), 'utf8');
  return input;
}

const ds = buildDataset(loadFixture());

describe('item types', () => {
  it('skips the Expansion separator and keeps all real rows', () => {
    expect(ds.itemTypes.map((t) => t.code)).toEqual([
      'armo', 'weap', 'helm', 'circ', 'swor', 'misc', 'jewl', 'char', 'scha', 'ring',
    ]);
  });

  it('computes ancestors nearest-first', () => {
    const circ = ds.itemTypes.find((t) => t.code === 'circ')!;
    expect(circ.parents).toEqual(['helm']);
    expect(circ.ancestors).toEqual(['helm', 'armo']);
    expect(circ.bodyLocs).toEqual(['head']);
    expect(circ.maxSockets).toEqual([1, 2, 3]);
    expect(ds.itemTypes.find((t) => t.code === 'scha')!.ancestors).toEqual(['char', 'misc']);
  });

  it('reads magic/rare flags', () => {
    const jewl = ds.itemTypes.find((t) => t.code === 'jewl')!;
    expect(jewl.alwaysMagic).toBe(true);
    expect(jewl.canBeRare).toBe(true);
    expect(ds.itemTypes.find((t) => t.code === 'scha')!.canBeRare).toBe(false);
  });
});

describe('bases', () => {
  it('merges weapons/armor/misc with localized names', () => {
    expect(ds.bases.map((b) => `${b.category}:${b.code}`)).toEqual([
      'weapon:ssd', 'armor:ci0', 'armor:ci1', 'misc:jew', 'misc:cm1', 'misc:rin',
    ]);
    const cm1 = ds.bases.find((b) => b.code === 'cm1')!;
    // 색상 코드 제거
    expect(cm1.name).toEqual({ ko: '스몰 참', en: 'Small Charm' });
  });

  it('later string files override earlier ones (item-modifiers > item-names)', () => {
    expect(ds.bases.find((b) => b.code === 'jew')!.name.ko).toBe('주얼 (덮어씀)');
    expect(ds.strings['jew']).toEqual({ ko: '주얼 (덮어씀)', en: 'Jewel (override)' });
  });

  it('derives tier and category-specific stats', () => {
    const ci1 = ds.bases.find((b) => b.code === 'ci1')!;
    expect(ci1.tier).toBe('exceptional');
    expect(ci1.magicLevel).toBe(3);
    expect(ci1.armor).toEqual({ minAc: 30, maxAc: 40, block: 0, speed: 0 });
    const ssd = ds.bases.find((b) => b.code === 'ssd')!;
    expect(ssd.tier).toBe('normal');
    expect(ssd.weapon).toMatchObject({ minDam: 2, maxDam: 7, twoHanded: false, strBonus: 100 });
    expect(ssd.armor).toBeUndefined();
  });
});

describe('affixes', () => {
  it('assigns row-based ids so duplicate names stay distinct', () => {
    const rubies = ds.affixes.filter((a) => a.nameKey === 'Ruby');
    expect(rubies.map((a) => a.id)).toEqual(['p0', 'p3']);
    expect(rubies[1]).toMatchObject({
      kind: 'prefix',
      name: { ko: '루비', en: 'Ruby' },
      level: 37,
      maxLevel: 60,
      group: 1,
      mods: [{ property: 'res-fire', min: 21, max: 30 }],
      includeTypes: ['jewl', 'scha'],
      excludeTypes: [],
    });
  });

  it('reads multiple mods and exclude types', () => {
    const speed = ds.affixes.find((a) => a.nameKey === 'of Speed')!;
    expect(speed.kind).toBe('suffix');
    expect(speed.rare).toBe(false);
    expect(speed.mods.map((m) => m.property)).toEqual(['swing2', 'str']);
    expect(speed.excludeTypes).toEqual(['weap']);
  });
});

describe('stats and properties', () => {
  it('maps a property to multiple stats', () => {
    const resAll = ds.properties.find((p) => p.code === 'res-all')!;
    expect(resAll.stats.map((s) => s.stat)).toEqual([
      'fireresist', 'lightresist', 'coldresist', 'poisonresist',
    ]);
  });

  it('resolves description templates and display groups', () => {
    const fire = ds.stats.find((s) => s.stat === 'fireresist')!;
    expect(fire.id).toBe(39);
    expect(fire.desc).toMatchObject({ posKey: 'ModStr1j', pos: { ko: '화염 저항', en: 'Fire Resist' } });
    expect(fire.group).toMatchObject({
      id: 1,
      func: 4,
      pos: { ko: '모든 저항', en: 'All Resistances' },
    });
    expect(ds.stats.find((s) => s.stat === 'maxhp')!.valShift).toBe(8);
  });
});

describe('property groups', () => {
  it('parses PropertyGroups.txt candidates', () => {
    expect(ds.propertyGroups).toEqual([
      {
        code: 'res-one',
        id: 0,
        pickMode: 2,
        options: [
          { property: 'res-fire', min: 10, max: 15, chance: 1 },
          { property: 'res-all', min: 3, max: 5, chance: 1 },
        ],
      },
    ]);
  });

  it('marks affix mods that point at a property group (no missing-property warning)', () => {
    const prismatic = ds.affixes.find((a) => a.nameKey === 'Prismatic')!;
    expect(prismatic.mods).toEqual([{ property: 'res-one', propertyGroup: true, min: 0, max: 1 }]);
    expect(ds.meta.warnings.some((w) => w.includes('"res-one"'))).toBe(false);
  });

  it('is optional (older patches have no PropertyGroups.txt)', () => {
    const input = loadFixture();
    delete input.excel.propertygroups;
    const built = buildDataset(input);
    expect(built.propertyGroups).toEqual([]);
    expect(built.meta.sources.excel).not.toContain('propertygroups.txt');
    expect(built.meta.warnings).toContain('affixes: p4(Prismatic) 의 속성 "res-one" 없음');
  });
});

describe('skills', () => {
  it('keeps class tree skills only, with tree page and skill-tab param', () => {
    expect(ds.skills).toEqual([
      { id: 36, skill: 'Fire Bolt', name: { ko: '화염탄', en: 'Fire Bolt' }, classCode: 'sor', tree: 1, tabParam: 3, reqLevel: 1 },
      { id: 39, skill: 'Ice Bolt', name: { ko: '얼음 화살', en: 'Ice Bolt' }, classCode: 'sor', tree: 3, tabParam: 5, reqLevel: 1 },
      { id: 376, skill: 'Summon Tainted', name: { ko: '오염된 자 소환', en: 'Summon Tainted' }, classCode: 'war', tree: 1, tabParam: 21, reqLevel: 12 },
    ]);
  });
});

describe('meta & warnings', () => {
  it('records counts, sources, and warns about missing references', () => {
    expect(ds.meta).toMatchObject({ schemaVersion: 1, patch: '2.6' });
    expect(ds.meta.counts).toMatchObject({ itemTypes: 10, bases: 6, affixes: 9, propertyGroups: 1, stats: 9 });
    expect(ds.meta.sources.strings).toEqual([
      'item-names.json', 'item-nameaffixes.json', 'item-modifiers.json', 'skills.json',
    ]);
    const w = ds.meta.warnings;
    // fixture 에 없는 문자열 파일
    expect(w).toContain('strings/item-runes.json 없음 — 해당 이름은 영문으로 대체됨');
    // "of Speed" 는 fixture 의 item-nameaffixes 에 일부러 넣지 않음
    expect(w.some((x) => x.includes('"of Speed"'))).toBe(true);
    expect(w.some((x) => x.includes('"jew" 를 item-modifiers 가 item-names 위에 덮어씀'))).toBe(true);
    expect(w.some((x) => x.startsWith('bases:'))).toBe(false);
    expect(w.some((x) => x.startsWith('properties:'))).toBe(false);
  });

  it('falls back to the English name when a string key is missing', () => {
    expect(ds.affixes.find((a) => a.nameKey === 'of Speed')!.name).toEqual({ ko: '', en: 'of Speed' });
  });
});

describe('validation', () => {
  it('throws MissingSourceError listing missing excel files', () => {
    const input = loadFixture();
    delete input.excel.properties;
    delete input.excel.misc;
    expect(() => buildDataset(input)).toThrow(MissingSourceError);
    try {
      buildDataset(input);
    } catch (e) {
      expect((e as MissingSourceError).missing).toEqual(['excel/misc.txt', 'excel/properties.txt']);
    }
  });

  it('warns on unknown type references and hierarchy cycles', () => {
    const input = loadFixture();
    input.excel.itemtypes = 'ItemType\tCode\tEquiv1\nA\taaa\tbbb\nB\tbbb\taaa\nC\tccc\tzzz\n';
    const { meta, itemTypes } = buildDataset(input);
    expect(meta.warnings).toContain('ItemTypes: "ccc" 의 상위 타입 "zzz" 없음');
    expect(meta.warnings).toContain('ItemTypes: "aaa" 타입 계층에 사이클');
    expect(itemTypes.find((t) => t.code === 'aaa')!.ancestors).toEqual(['bbb']);
    expect(meta.warnings.some((x) => x.includes('bases: "ci0" 의 타입 "circ" 없음'))).toBe(true);
  });
});

describe('automagic', () => {
  it('auto mods become kind "auto" affixes with a-ids', () => {
    const auto = ds.affixes.filter((a) => a.kind === 'auto');
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatchObject({ id: 'a0', nameKey: 'Fine' });
  });
});

describe('uniques (UniqueItems + SetItems)', () => {
  it('reads fixed mods, base and set name; skips separators', () => {
    expect(ds.uniques.map((u) => `${u.kind}:${u.key}:${u.baseCode}`)).toEqual(["unique:Kira's Guardian:ci1", 'set:Test Circlet:ci0']);
    const kira = ds.uniques[0]!;
    expect(kira.mods).toEqual([{ property: 'res-all', min: 50, max: 70 }, { property: 'hp', min: 10, max: 20 }]);
    expect(kira).toMatchObject({ level: 77, levelReq: 67, spawnable: true });
    expect(ds.uniques[1]!.setKey).toBe('Test Set');
    expect(ds.uniques[1]!.setBonus).toEqual([
      { items: 2, mods: [{ property: 'ac%', min: 50, max: 50 }] },
      { items: 3, mods: [{ property: 'res-fire', min: 10, max: 20 }] },
    ]);
    expect(ds.uniques[0]!.setBonus).toBeUndefined();
  });
  it('reads whole-set bonuses (Sets.txt)', () => {
    expect(ds.sets).toEqual([{ key: 'Test Set', partial: [{ items: 2, mods: [{ property: 'res-fire', min: 25, max: 25 }] }], full: [{ property: 'hp', min: 50, max: 50 }] }]);
  });
  it('add func: blank = always on, 1 = with a specific set item', () => {
    const input = loadFixture();
    const rows = input.excel.setitems!.trimEnd().split('\n');
    const col = rows[0]!.split('\t').indexOf('add func');
    const withFunc = (name: string, func: string) => rows[1]!.split('\t').map((x, i) => (i === 0 ? name : i === col ? func : x)).join('\t');
    input.excel.setitems = [rows[0], withFunc('A', ''), withFunc('B', '1'), withFunc('C', '2')].join('\n') + '\n';
    const [a, b, c] = buildDataset(input).uniques.filter((u) => u.kind === 'set');
    expect(a!.setBonus).toBeUndefined();
    expect(a!.mods.map((m) => m.property)).toEqual(['str', 'ac%', 'res-fire']);
    expect(b!.setBonus!.map((x) => x.with)).toEqual(['A', 'C']);
    expect(c!.setBonus!.map((x) => [x.items, x.with])).toEqual([[2, undefined], [3, undefined]]);
  });
});

describe('runewords (Runes.txt)', () => {
  it('complete runewords with runes, item types, mods and patch', () => {
    expect(ds.runewords.map((r) => r.name.en)).toEqual(['Grief', 'Spirit']);
    const spirit = ds.runewords[1]!;
    expect(spirit.runes).toEqual(['r07', 'r10', 'r09', 'r11']);
    expect(spirit.itypes).toEqual(['swor', 'shld']);
    expect(spirit.patchRelease).toBe('Previously Ladder Only');
    expect(spirit.mods[0]).toEqual({ property: 'balance3', min: 55, max: 55 });
  });
});

describe('runes (Gems.txt)', () => {
  it('keeps runes only, with weapon, armor and shield mods', () => {
    expect(ds.runes).toEqual([
      { code: 'r01', weaponMods: [{ property: 'light', min: 1, max: 1 }], armorMods: [{ property: 'hp', min: 1, max: 1 }, { property: 'ac%', min: 15, max: 15 }], shieldMods: [{ property: 'ac%', min: 20, max: 20 }] },
    ]);
  });

  it('warns on unknown properties and is optional', () => {
    const input = loadFixture();
    input.excel.gems = 'name\tletter\tcode\thelmMod1Code\thelmMod1Min\thelmMod1Max\nEl Rune\tr01L\tr01\tzzz\t1\t1\n';
    expect(buildDataset(input).meta.warnings).toContain('runes: r01 의 속성 "zzz" 없음');
    delete input.excel.gems;
    expect(buildDataset(input).runes).toEqual([]);
  });
});

describe('per-level stats (ItemStatCost op)', () => {
  it('keeps op / op param / op base', () => {
    expect(ds.stats.find((s) => s.stat === 'item_tohit_perlevel')).toMatchObject({ op: 2, opParam: 1, opBase: 'level' });
    expect(ds.stats.find((s) => s.stat === 'strength')!.op).toBeUndefined();
  });
});

describe('item skills (not in a class tree)', () => {
  it('keeps only skills that item mods point at', () => {
    expect(ds.itemSkills).toEqual([{ id: 350, skill: 'Test Morph', name: { ko: '시험 변신', en: 'Test Morph' } }]);
    expect(ds.skills.some((s) => s.id === 350)).toBe(false);
  });

  it('warns when a referenced skill does not exist', () => {
    // fixture 룬워드 Grief 의 Venom 은 skills.txt 에 없다
    expect(ds.meta.warnings).toContain('itemSkills: 아이템 옵션의 스킬 "venom" 없음');
  });
});

describe('crafts (CubeMain.txt)', () => {
  it('keeps enabled crafted outputs with inputs, fixed mods and level rule', () => {
    expect(ds.crafts).toEqual([
      {
        id: 'c1',
        description: 'Magic Circlet + Jewel -> Test Helm',
        inputs: [
          { code: 'ci0', qualifiers: ['mag', 'upg'], quantity: 1 },
          { code: 'jew', qualifiers: [], quantity: 1 },
        ],
        levelRatio: { character: 50, item: 50 },
        mods: [
          { property: 'hit-skill', param: '350', min: 5, max: 4 },
          { property: 'hp', min: 3, max: 7, chance: 30 },
        ],
      },
      {
        id: 'c3',
        description: 'Magic Ring + Jewel -> Test Ring',
        inputs: [
          { code: 'ring', qualifiers: ['mag'], quantity: 1 },
          { code: 'jew', qualifiers: [], quantity: 1 },
        ],
        level: 30,
        levelRatio: { character: 0, item: 0 },
        mods: [{ property: 'hp', min: 10, max: 20 }],
      },
    ]);
    expect(ds.meta.warnings.some((w) => w.startsWith('crafts:'))).toBe(false);
  });
});

describe('sunder charms (CubeMain.txt)', () => {
  const build = (rows: string[]) => {
    const input = loadFixture();
    input.excel.uniqueitems = 'index\t*ID\tversion\tspawnable\tcode\nPreCrafted Rift\t1\t100\t1\trin\nCrafted Rift\t2\t100\t\trin\n';
    input.excel.cubemain = ['description\tenabled\tinput 1\tinput 2\tinput 3\toutput', ...rows, ''].join('\n');
    return buildDataset(input);
  };
  it('keeps only enabled unique → unique recipes', () => {
    const built = build(['a\t1\tPreCrafted Rift\trin\tzzz\tCrafted Rift', 'b\t\tPreCrafted Rift\trin\t\tCrafted Rift', 'c\t1\t"rin,mag"\tci0\t\t"useitem,pre=5"']);
    expect(built.sunderCharms).toEqual([{ id: 'c0', input: 'PreCrafted Rift', output: 'Crafted Rift', materials: ['rin', 'zzz'] }]);
    expect(built.meta.warnings).toContain('sunderCharms: c0 의 재료 "zzz" 없음');
  });
});

describe('gamble (Gamble.txt + DifficultyLevels.txt)', () => {
  it('reads the base list and odds, warns on unknown bases', () => {
    expect(ds.gamble.baseCodes).toEqual(['rin', 'ci0', 'zzz']);
    expect(ds.gamble.odds[0]).toEqual({ difficulty: 'Normal', rare: 10000, set: 100, unique: 50, uber: 90, ultra: 33 });
    expect(ds.gamble.odds).toHaveLength(2);
    expect(ds.meta.warnings).toContain('gamble: 베이스 "zzz" 없음');
  });

  it('crafts and gamble are optional', () => {
    const input = loadFixture();
    for (const f of ['cubemain', 'gamble', 'difficultylevels'] as const) delete input.excel[f];
    const built = buildDataset(input);
    expect(built.crafts).toEqual([]);
    expect(built.gamble).toEqual({ baseCodes: [], odds: [] });
  });
});

describe('drops (TreasureClassEx + MonStats + SuperUniques)', () => {
  const input = loadDropFixture();
  // 자동 드롭 표(weap3)는 ItemTypes 의 TreasureClass 열이 있는 종류만
  input.excel.itemtypes = input.excel.itemtypes!.split('\n').map((l, i) => (l ? `${l.replace(/\r$/, '')}\t${i === 0 ? 'Rarity\tTreasureClass' : l.includes('\tweap\t') ? '3\t1' : '1\t'}` : l)).join('\n');
  const { drops, meta, strings } = buildDataset(input);
  const monster = (id: string) => drops.monsters.find((m) => m.id === id)!;

  it('bosses keep their own level and table, quest table only when it differs', () => {
    expect(monster('mephisto')).toEqual({
      id: 'mephisto', kind: 'actBoss', name: { ko: '메피스토', en: 'Mephisto' }, act: 3, area: { ko: '증오의 억류지', en: 'Durance of Hate' },
      levels: [26, 59, 87], treasureClasses: ['Meph', 'Meph', 'Meph'], questTreasureClasses: ['Mephq', 'Mephq', 'Mephq'],
    });
    expect(monster('andariel').questTreasureClasses).toBeUndefined();
  });

  it('super uniques: area level + 3, table climbs the group up to the monster level (not in normal)', () => {
    // 노멀 = MonStats 2 + 3, 나이트메어 = 지역 41 + 3 → 44 인 Super B 까지
    expect(monster('Bishibosh')).toMatchObject({ kind: 'superUnique', levels: [5, 44, 71], treasureClasses: ['Super A', 'Super B (N)', 'Super A (H)'] });
  });

  it('keeps reachable tables only and drops entries whose condition is terror zones', () => {
    expect(Object.keys(drops.treasureClasses).sort()).toEqual(['Meph', 'Mephq', 'Shard', 'Shard Parent', 'Super A', 'Super A (H)', 'Super B (N)']);
    expect(drops.treasureClasses['Shard Parent']).toEqual({ picks: -2, noDrop: 0, items: [['Shard', 1], ['weap3', 1]] });
    expect(drops.treasureClasses['Meph']).toMatchObject({ picks: 7, noDrop: 15, quality: { unique: 983, magic: 1024 }, items: [['gld', 5], ['weap3', 52]] });
    expect(meta.warnings.filter((w) => w.includes('"weap3"'))).toEqual([]);
  });

  it('uses the expansion item ratios, keeps names out of strings.json, and is optional', () => {
    expect(drops.itemRatio).toHaveLength(1);
    expect(drops.itemRatio[0]).toMatchObject({ exceptional: false, unique: { base: 400, divisor: 1, min: 6400 } });
    expect(strings['Mephisto']).toBeUndefined();
    const without = loadFixture();
    delete without.excel.treasureclassex;
    expect(buildDataset(without).drops).toEqual({ monsters: [], treasureClasses: {}, itemRatio: [] });
  });
});
