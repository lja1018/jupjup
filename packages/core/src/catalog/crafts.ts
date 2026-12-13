import type { CraftRecipeRecord, ItemBaseRecord } from '@jupjup/data';
import type { LocalizedText } from '../i18n/text';
import type { CraftFamily } from '../model/item';
import type { Catalog } from './catalog';
import { MAX_LEVEL } from './item-level';
import { flattenStats, resolveMod, type ResolvedMod, type StatRange } from './properties';

/** 종류는 완벽한 보석으로 갈린다: 사파이어 / 루비 / 자수정 / 에메랄드 */
const FAMILY_BY_GEM: Record<string, CraftFamily> = { gpb: 'hitpower', gpr: 'blood', gpv: 'caster', gpg: 'safety' };

export const CRAFT_FAMILY_NAMES: Record<CraftFamily, LocalizedText> = {
  hitpower: { ko: '히트파워', en: 'Hit Power' },
  blood: { ko: '블러드', en: 'Blood' },
  caster: { ko: '캐스터', en: 'Caster' },
  safety: { ko: '세이프티', en: 'Safety' },
};

/** 계열 이름을 다 쓴 경우. 한글은 부위를 붙여 써도 되고("블러드벨트"), 영문은 단어 단위 */
const FAMILY_PATTERN: Record<CraftFamily, RegExp> = {
  hitpower: /(^|\s)(히트\s*파워|hit\s*power(?=\s|$))/i,
  blood: /(^|\s)(블러드|blood(?=\s|$))/i,
  caster: /(^|\s)(캐스터|caster(?=\s|$))/i,
  safety: /(^|\s)(세이프티|safety(?=\s|$))/i,
};
export const CRAFT_FAMILIES = Object.keys(FAMILY_PATTERN) as CraftFamily[];

/** 검색어에서 계열 이름을 뗀다 ("블러드 강타장" → blood + "강타장") */
export function splitCraftFamily(text: string): { family?: CraftFamily; rest: string } {
  const family = CRAFT_FAMILIES.find((f) => FAMILY_PATTERN[f].test(text));
  return family ? { family, rest: text.replace(FAMILY_PATTERN[family], ' ').trim() } : { rest: text };
}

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

/** 크래프트 한 가지로 만들 때: 종류 + 만들 수 있는 베이스 + 반드시 붙는 고정 옵션 */
export interface CraftOption {
  recipeId: string;
  family: CraftFamily;
  baseCodes: ReadonlySet<string>;
  /** 고정 옵션 범위 (접두·접미 자리를 쓰지 않고, 같은 스탯의 랜덤 접사와 더해진다) */
  fixed: StatRange[];
}

const optionCache = new WeakMap<Catalog, CraftOption[]>();

/** 레시피 전체. 레시피 데이터가 없는 카탈로그(이전 패치 등)면 undefined */
export function craftOptions(catalog: Catalog): CraftOption[] | undefined {
  if (!catalog.data.crafts?.length) return undefined;
  let all = optionCache.get(catalog);
  if (!all) {
    all = catalog.data.crafts.flatMap((r) => {
      const family = craftFamily(r);
      if (!family) return [];
      const fixed = flattenStats(craftMods(catalog, r).map((m) => m.mod));
      return [{ recipeId: r.id, family, baseCodes: new Set(craftBases(catalog, r).map((b) => b.code)), fixed }];
    });
    optionCache.set(catalog, all);
  }
  return all;
}

/** 이 베이스(또는 종류에 속한 베이스)로 만들 수 있는 크래프트. 레시피 데이터가 없으면 undefined */
export function craftOptionsFor(catalog: Catalog, query: { baseCode?: string; typeCode?: string }): CraftOption[] | undefined {
  const inQuery = (code: string) => {
    if (query.baseCode !== undefined) return code === query.baseCode;
    const b = catalog.base(code);
    return !!b && query.typeCode !== undefined && catalog.baseTypes(b).has(query.typeCode);
  };
  return craftOptions(catalog)?.filter((o) => [...o.baseCodes].some(inQuery));
}

/** 레시피 데이터(lvl / plvl / ilvl)로 계산한 결과 ilvl. plvl=ilvl=50 이면 craftedItemLevel() 과 같다 */
export function craftResultLevel(recipe: CraftRecipeRecord, characterLevel: number, inputItemLevel: number, qlvl: number): number {
  const { character, item } = recipe.levelRatio;
  const ilvl = recipe.level ?? Math.floor((characterLevel * character) / 100) + Math.floor((inputItemLevel * item) / 100);
  return Math.max(Math.min(ilvl, MAX_LEVEL), qlvl);
}
