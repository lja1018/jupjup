import type { CraftRecipeRecord, GambleOdds, ItemBaseRecord, ItemTypeRecord } from '@jupjup/data';
import { describe, expect, it } from 'vitest';
import { createCatalog, type CatalogData } from './catalog';
import { craftBases, craftFamily, craftMods, craftRecipesFor, craftResultLevel } from './crafts';
import { gambleBases, gambleItemLevels, gambleQualityChances, gambleTierChances } from './gamble';
import { craftedItemLevel } from './possible';
import { perLevelValue } from './properties';

const type = (code: string, ancestors: string[] = []) => ({ code, ancestors }) as unknown as ItemTypeRecord;
const base = (code: string, typeCode: string, level: number, chain: [string, string, string]) =>
  ({ code, type: typeCode, level, spawnable: true, normCode: chain[0], uberCode: chain[1], ultraCode: chain[2] }) as unknown as ItemBaseRecord;
const recipe = (id: string, first: string, qualifiers: string[], gem: string, extra: Partial<CraftRecipeRecord> = {}): CraftRecipeRecord => ({
  id, description: id,
  inputs: [{ code: first, qualifiers, quantity: 1 }, { code: 'jew', qualifiers: [], quantity: 1 }, { code: gem, qualifiers: [], quantity: 1 }],
  levelRatio: { character: 50, item: 50 }, mods: [], ...extra,
});

const helm = recipe('helm', 'fhl', ['mag', 'upg'], 'gpb', { mods: [{ property: 'hp', min: 10, max: 20 }, { property: 'hp', min: 1, max: 1, chance: 30 }] });
const weapon = recipe('weapon', 'axe', ['mag'], 'gpr');
const odds: GambleOdds = { difficulty: 'Normal', rare: 10000, set: 100, unique: 50, uber: 90, ultra: 33 };

const catalog = createCatalog({
  itemTypes: [type('helm'), type('weap'), type('axe', ['weap'])],
  bases: [
    base('fhl', 'helm', 15, ['fhl', 'xhl', 'uhl']), base('xhl', 'helm', 45, ['fhl', 'xhl', 'uhl']), base('uhl', 'helm', 84, ['fhl', 'xhl', 'uhl']),
    base('axe', 'axe', 7, ['axe', '9ax', '7ax']), base('hax', 'axe', 3, ['hax', '9ha', '7ha']),
  ],
  affixes: [], propertyGroups: [], strings: {},
  properties: [{ code: 'hp', stats: [{ func: 1, stat: 'maxhp' }] }],
  stats: [
    { stat: 'maxhp', id: 7, signed: true },
    { stat: 'item_tohit_perlevel', id: 224, signed: false, op: 2, opParam: 1, opBase: 'level' },
    { stat: 'item_hp_perlevel', id: 216, signed: false, op: 2, opParam: 3, opBase: 'level' },
  ],
  skills: [{ id: 36, skill: 'Fire Bolt', name: { ko: '화염탄', en: 'Fire Bolt' }, classCode: 'sor', tree: 1, tabParam: 3, reqLevel: 1 }],
  itemSkills: [{ id: 350, skill: 'Delerium Change', name: { ko: '착란', en: 'Delirium' } }],
  crafts: [helm, weapon],
  gamble: { baseCodes: ['fhl', 'gone'], odds: [odds] },
} as CatalogData);

describe('crafts', () => {
  it('family comes from the perfect gem', () => {
    expect([craftFamily(helm), craftFamily(weapon)]).toEqual(['hitpower', 'blood']);
  });
  it('upg covers the higher tiers, a type code covers the whole type', () => {
    expect(craftBases(catalog, helm).map((b) => b.code)).toEqual(['fhl', 'xhl', 'uhl']);
    expect(craftBases(catalog, weapon).map((b) => b.code)).toEqual(['axe', 'hax']);
    expect(craftRecipesFor(catalog, 'uhl').map((r) => r.id)).toEqual(['helm']);
  });
  it('resolves fixed mods and keeps the chance', () => {
    expect(craftMods(catalog, helm)).toEqual([
      { mod: { kind: 'stats', property: 'hp', stats: [{ stat: 'maxhp', min: 10, max: 20 }] } },
      { mod: { kind: 'stats', property: 'hp', stats: [{ stat: 'maxhp', min: 1, max: 1 }] }, chance: 30 },
    ]);
  });
  it('50/50 recipes agree with craftedItemLevel, lvl overrides', () => {
    for (const [c, i, q] of [[78, 85, 86], [99, 99, 1], [33, 40, 5]] as const) expect(craftResultLevel(helm, c, i, q)).toBe(craftedItemLevel(c, i, q));
    expect(craftResultLevel({ ...helm, level: 30 }, 99, 99, 1)).toBe(30);
  });
});

describe('gamble', () => {
  it('item level range and base list', () => {
    expect(gambleItemLevels(90)).toEqual({ min: 85, max: 94 });
    expect(gambleItemLevels(3)).toEqual({ min: 5, max: 7 });
    expect(gambleItemLevels(99)).toEqual({ min: 94, max: 99 });
    expect(gambleBases(catalog).map((b) => b.code)).toEqual(['fhl']);
  });
  it('quality chances sum to 1', () => {
    const q = gambleQualityChances(odds);
    expect(q).toMatchObject({ unique: 1 / 2000, set: 1 / 1000, rare: 0.1 });
    expect(q.unique + q.set + q.rare + q.magic).toBeCloseTo(1);
  });
  it('tier chances need ilvl ≥ target qlvl', () => {
    const fhl = catalog.base('fhl')!;
    expect(gambleTierChances(catalog, odds, fhl, 44)).toEqual({ normal: 1, exceptional: 0, elite: 0 });
    expect(gambleTierChances(catalog, odds, fhl, 45).exceptional).toBeCloseTo(0.0001);
    const t = gambleTierChances(catalog, odds, fhl, 94);
    expect(t.exceptional + t.elite).toBeCloseTo((49 * 90 + 1) / 10000);
    expect(t.elite).toBeCloseTo(((49 * 90 + 1) / 10000) * ((10 * 33 + 1) / 10000));
  });
});

describe('per-level divisor and item skills', () => {
  it('divisor = 2^op param', () => {
    expect(perLevelValue(catalog, 'item_tohit_perlevel', 33)).toBe(16.5);
    expect(perLevelValue(catalog, 'item_hp_perlevel', 12)).toBe(1.5);
    expect(perLevelValue(catalog, 'maxhp', 12)).toBeUndefined();
  });
  it('item-only skills are found but are not class skills', () => {
    expect(catalog.skill(350)?.name.ko).toBe('착란');
    expect(catalog.skillByName('delerium change')?.id).toBe(350);
    expect(catalog.skill(350)?.classCode).toBeUndefined();
    expect(catalog.classSkills('sor').map((s) => s.id)).toEqual([36]);
  });
});
