import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { craftBases, craftFamily, craftMods, craftRecipesFor } from './crafts';
import { gambleBases } from './gamble';
import { uniqueDefense } from './uniques';

const catalog = bundledCatalog();

describe('crafts (real data)', () => {
  it('36 recipes, 9 per family, every fixed mod resolves', () => {
    const crafts = catalog.data.crafts!;
    const count: Record<string, number> = {};
    for (const r of crafts) {
      count[craftFamily(r) ?? '?'] = (count[craftFamily(r) ?? '?'] ?? 0) + 1;
      expect(craftBases(catalog, r).length, r.description).toBeGreaterThan(0);
      expect(craftMods(catalog, r).every((m) => m.mod.kind === 'stats'), r.description).toBe(true);
      expect(r.levelRatio, r.description).toEqual({ character: 50, item: 50 });
    }
    expect(count).toEqual({ hitpower: 9, blood: 9, caster: 9, safety: 9 });
  });
  it('amulets take all four families, upgraded gloves keep their recipe', () => {
    expect(craftRecipesFor(catalog, 'amu').map(craftFamily).sort()).toEqual(['blood', 'caster', 'hitpower', 'safety']);
    const vgl = catalog.base('vgl')!; // 헤비 글러브 → 블러드 장갑
    expect(craftRecipesFor(catalog, vgl.ultraCode!).map(craftFamily)).toEqual(['blood']);
  });
});

describe('gamble (real data)', () => {
  it('every listed code is a known base', () => {
    expect(gambleBases(catalog)).toHaveLength(catalog.data.gamble!.baseCodes.length);
  });
});

describe('set bonus enhanced defense → base max + 1 (real data)', () => {
  it.each([
    ["Immortal King's Soul Cage", 1001],
    ["Immortal King's Detail", 89],
    ["Milabrega's Orb", 44],
    ["Milabrega's Robe", 234],
  ])('%s = %i', (key, defense) => {
    const u = catalog.data.uniques!.find((x) => x.key === key)!;
    expect(uniqueDefense(catalog, u)).toMatchObject({ min: defense, max: defense });
  });
});
