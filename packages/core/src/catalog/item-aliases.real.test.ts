import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { searchCraftRecipes } from './craft-search';
import { pickItems } from './quick';

const catalog = bundledCatalog();

describe('링·아뮬 (반지·목걸이 별칭)', () => {
  it.each([['링', 'ring'], ['아뮬', 'amul']])('%s → 그 종류만', (q, code) => {
    expect(pickItems(catalog, q).map((i) => `${i.kind}:${i.code}`)).toEqual([`type:${code}`]);
  });
  it.each([['블러드 링', 'c80'], ['블러드링', 'c80'], ['캐스터 아뮬', 'c88']])('%s → 조합법', (q, id) => {
    expect(searchCraftRecipes(catalog, q).recipes.map((r) => r.id)).toEqual([id]);
  });
});
