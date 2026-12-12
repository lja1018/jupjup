import type { CraftRecipeRecord, ItemBaseRecord } from '@jupjup/data';
import type { Catalog } from './catalog';
import { MAX_LEVEL } from './item-level';
import { resolveMod, type ResolvedMod } from './properties';

export type CraftFamily = 'hitpower' | 'blood' | 'caster' | 'safety';

/** 종류는 완벽한 보석으로 갈린다: 사파이어 / 루비 / 자수정 / 에메랄드 */
const FAMILY_BY_GEM: Record<string, CraftFamily> = { gpb: 'hitpower', gpr: 'blood', gpv: 'caster', gpg: 'safety' };

export function craftFamily(recipe: CraftRecipeRecord): CraftFamily | undefined {
  for (const i of recipe.inputs) {
    const f = FAMILY_BY_GEM[i.code];
    if (f) return f;
  }
  return undefined;
}

/**
 * 이 레시피의 첫 재료로 쓸 수 있는 베이스.
 * - upg 가 있으면 그 베이스와 익셉셔널·엘리트 단계
 * - 없으면 아이템 종류 전체. 코드가 종류·베이스 양쪽에 있으면(axe) 종류로 본다 (TODO.md 검증 대상)
 */
export function craftBases(catalog: Catalog, recipe: CraftRecipeRecord): ItemBaseRecord[] {
  const input = recipe.inputs[0];
  if (!input) return [];
  const bases = catalog.data.bases.filter((b) => b.spawnable);
  if (input.qualifiers.includes('upg')) return bases.filter((b) => b.code === input.code || b.normCode === input.code);
  if (catalog.itemType(input.code)) return bases.filter((b) => catalog.baseTypes(b).has(input.code));
  return bases.filter((b) => b.code === input.code);
}

/** 이 베이스로 만들 수 있는 크래프트 레시피 */
export function craftRecipesFor(catalog: Catalog, baseCode: string): CraftRecipeRecord[] {
  return (catalog.data.crafts ?? []).filter((r) => craftBases(catalog, r).some((b) => b.code === baseCode));
}

/** 레시피의 고정 옵션 (굴림 범위 포함). chance 가 있으면 그 확률로만 붙는다 */
export function craftMods(catalog: Catalog, recipe: CraftRecipeRecord): { mod: ResolvedMod; chance?: number }[] {
  return recipe.mods.map((m) => ({ mod: resolveMod(catalog, m), ...(m.chance !== undefined ? { chance: m.chance } : {}) }));
}

/** 레시피 데이터(lvl / plvl / ilvl)로 계산한 결과 ilvl. plvl=ilvl=50 이면 craftedItemLevel() 과 같다 */
export function craftResultLevel(recipe: CraftRecipeRecord, characterLevel: number, inputItemLevel: number, qlvl: number): number {
  const { character, item } = recipe.levelRatio;
  const ilvl = recipe.level ?? Math.floor((characterLevel * character) / 100) + Math.floor((inputItemLevel * item) / 100);
  return Math.max(Math.min(ilvl, MAX_LEVEL), qlvl);
}
