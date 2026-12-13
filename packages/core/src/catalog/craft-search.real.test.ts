import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { craftInputAmbiguous, craftSlotType, searchCraftRecipes } from './craft-search';
import { craftFamily } from './crafts';

const catalog = bundledCatalog();
const search = (q: string) => {
  const r = searchCraftRecipes(catalog, q);
  return { ...r, recipes: r.recipes.map((x) => `${craftFamily(x)}:${craftSlotType(catalog, x)}`) };
};

describe('craft recipe search (real data)', () => {
  it('every recipe has a distinct family × slot', () => {
    const all = search('크래프트').recipes;
    expect(all).toHaveLength(36);
    expect(new Set(all).size).toBe(36);
    expect(all.join()).not.toContain('undefined');
  });
  it.each(['블러드', '히트파워', '히트 파워', '캐스터', '세이프티', '블러드 크래프트', 'hit power', 'Blood'])('%s → 9 recipes of the family', (q) => {
    const r = search(q);
    expect(r.recipes).toHaveLength(9);
    expect(new Set(r.recipes.map((x) => x.split(':')[0])).size).toBe(1);
    expect(r.exact).toBe(true);
  });
  it.each([
    ['블러드 벨트', 'blood:belt'],
    ['블러드벨트', 'blood:belt'],
    ['벨트 블러드', 'blood:belt'],
    ['크래프트 블러드 장갑', 'blood:glov'],
    ['캐스터 부츠', 'caster:boot'],
    ['캐스터 목걸이', 'caster:amul'],
    ['세이프티 방패', 'safety:shld'],
    ['블러드 무기', 'blood:weap'],
    ['블러드 도끼', 'blood:weap'],
    ['히트 파워 갑옷', 'hitpower:tors'],
    ['hit power gloves', 'hitpower:glov'],
    ['캐스터 뱀파이어팽 벨트', 'caster:belt'], // 엘리트 베이스 이름
  ])('%s → %s', (q, want) => {
    expect(search(q).recipes).toEqual([want]);
  });
  it('크래프트 + 부위 → that slot in all four families, not exact', () => {
    expect(search('크래프트 반지')).toMatchObject({ exact: false, recipes: ['hitpower:ring', 'blood:ring', 'caster:ring', 'safety:ring'] });
  });
  it.each(['블러', 'cas', 'ㅂㄹㄷ'])('typing %s → family, not exact', (q) => {
    expect(search(q)).toMatchObject({ exact: false, recipes: { length: 9 } });
  });
  it.each(['목걸이', '매직 블러드', '블', 'ca', '', '모너크', 'bloodlord skull'])('%s → none', (q) => {
    expect(search(q)).toEqual({ recipes: [], exact: false, missing: false });
  });
  it('known item without a recipe is reported as missing', () => {
    expect(search('블러드 검')).toMatchObject({ recipes: [], missing: true });
    expect(search('블러드 없는말')).toMatchObject({ recipes: [], missing: false });
  });
  it('only the blood weapon input (axe) is ambiguous', () => {
    expect(catalog.data.crafts!.filter((r) => craftInputAmbiguous(catalog, r)).map((r) => r.id)).toEqual(['c81']);
  });
});
