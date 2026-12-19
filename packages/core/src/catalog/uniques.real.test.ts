import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { flattenStats, resolveMod, type StatRange } from './properties';
import { uniqueSplitStats, uniqueStats } from './uniques';

const catalog = bundledCatalog();
const uniques = catalog.data.uniques!;
const unique = (key: string) => uniques.find((u) => u.key === key)!;
const sockets = (stats: StatRange[]) => stats.filter((s) => s.stat === 'item_numsockets').map((s) => [s.min, s.max]);

describe('세트·유니크 소켓 수', () => {
  it.each([
    // 원본 값이 베이스 상한을 넘는 아이템
    ["Aldur's Gauntlet", 2, 3],
    ['Blade of Ali Baba', 2, 2],
    ["Heaven's Light", 1, 2],
    // 상한 안이면 원본 그대로
    ['Runemaster', 3, 5],
    ['Tomb Reaver', 1, 3],
    ['Hone Sundan', 3, 3],
  ])('%s: %i~%i', (key, min, max) => {
    expect(sockets(uniqueStats(catalog, unique(key)))).toEqual([[min, max]]);
    expect(sockets(uniqueSplitStats(catalog, unique(key)).fixed)).toEqual([[min, max]]);
  });

  it('원본과 달라지는 아이템은 상한을 넘는 3개뿐', () => {
    const changed = uniques.filter((u) => {
      const raw = sockets(flattenStats(u.mods.map((m) => resolveMod(catalog, m))));
      return JSON.stringify(raw) !== JSON.stringify(sockets(uniqueStats(catalog, u)));
    });
    expect(changed.map((u) => u.key).sort()).toEqual(["Aldur's Gauntlet", 'Blade of Ali Baba', "Heaven's Light"]);
  });
});
