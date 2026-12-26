import type { CraftRecipeRecord } from '@jupjup/data';
import { includesChoseong, isMixedChoseong, toChoseong } from '../i18n/search';
import { squash } from '../i18n/text';
import type { CraftFamily } from '../model/item';
import type { Catalog } from './catalog';
import { CRAFT_FAMILIES, CRAFT_FAMILY_NAMES, craftBases, craftFamily, craftRecipesFor, splitCraftFamily } from './crafts';
import { parseKeywords, pickItems, type QuickResult } from './quick';

/**
 * 크래프트 조합법 검색 ("블러드", "캐스터 목걸이", "크래프트 반지").
 * 조합법은 사실 정보라 규칙(가치)과 무관하게 전부 찾는다. 줄임말(상악벨트 등)의 조합법은 aliasCraftRecipes().
 */

/** 입력 중인 계열 이름 ("블러", "cas", "ㅂㄹㄷ") — 앞부분 일치. 짧은 글자로 아무 때나 걸리지 않게 한글 2자, 그 외 3자부터 */
function partialFamilies(text: string): CraftFamily[] {
  const q = squash(text);
  if (q.length < (/^[가-힣]+$/.test(q) ? 2 : 3)) return [];
  return CRAFT_FAMILIES.filter((f) => {
    const name = CRAFT_FAMILY_NAMES[f];
    return [name.ko, name.en, toChoseong(name.ko)].some((n) => squash(n).startsWith(q)) || (isMixedChoseong(q) && includesChoseong(name.ko.slice(0, q.length), q));
  });
}

export interface CraftSearchResult {
  recipes: CraftRecipeRecord[];
  /** 계열 이름을 다 썼는지 (조합법을 찾는 것이 분명함 → 화면 맨 앞) */
  exact: boolean;
  /** 계열(또는 "크래프트")과 아이템은 알아들었지만 그 조합법이 없음 ("블러드 검", "크래프트 써클릿") */
  missing: boolean;
}

export function searchCraftRecipes(catalog: Catalog, input: string): CraftSearchResult {
  const none: CraftSearchResult = { recipes: [], exact: false, missing: false };
  const all = catalog.data.crafts ?? [];
  const query = parseKeywords(input);
  if (!all.length || (query.quality && query.quality !== 'crafted')) return none;

  const { family, rest } = splitCraftFamily(query.text);
  if (!family) {
    const partial = partialFamilies(query.text);
    if (partial.length) return { ...none, recipes: all.filter((r) => partial.includes(craftFamily(r)!)) };
    // 계열 없이 부위만 쓰면 "크래프트" 라고 밝힌 경우에만 (일반 아이템 검색마다 조합법이 뜨지 않게)
    if (query.quality !== 'crafted') return none;
  }
  const inFamily = family ? all.filter((r) => craftFamily(r) === family) : all;
  if (!rest) return { recipes: inFamily, exact: !!family, missing: false };

  const items = pickItems(catalog, rest, Infinity);
  const recipes = inFamily.filter((r) =>
    craftBases(catalog, r).some((b) => items.some((i) => (i.kind === 'base' ? b.code === i.code : catalog.baseTypes(b).has(i.code)))),
  );
  return { recipes, exact: !!family, missing: items.length > 0 && !recipes.length };
}

/**
 * 줄임말로 찾은 크래프트 규칙("상악 벨트")을 만드는 조합법: 규칙의 계열(target.crafts) × 그 아이템.
 * 계열을 안 적은 규칙은 어느 조합법인지 정할 수 없어 뺀다.
 */
export function aliasCraftRecipes(catalog: Catalog, quick: QuickResult): CraftRecipeRecord[] {
  const wanted = new Set(
    quick.groups
      .filter((g) => g.alias && g.quality === 'crafted')
      .flatMap((g) => {
        const families = new Set(g.hits.flatMap((h) => h.rule.target.crafts ?? []));
        const recipes =
          g.item.kind === 'base'
            ? craftRecipesFor(catalog, g.item.code)
            : (catalog.data.crafts ?? []).filter((r) => craftBases(catalog, r).some((b) => catalog.baseTypes(b).has(g.item.code)));
        return recipes.filter((r) => families.has(craftFamily(r)!));
      }),
  );
  return (catalog.data.crafts ?? []).filter((r) => wanted.has(r));
}

const SLOT_TYPES = ['helm', 'tors', 'shld', 'glov', 'belt', 'boot', 'amul', 'ring', 'weap'];

/** 결과 아이템의 부위 (아이템 종류 코드, 무기는 'weap') */
export function craftSlotType(catalog: Catalog, recipe: CraftRecipeRecord): string | undefined {
  const base = craftBases(catalog, recipe)[0];
  return base && SLOT_TYPES.find((t) => catalog.baseTypes(base).has(t));
}

/** 첫 재료 코드가 종류·베이스 양쪽에 있어 어느 쪽인지 모르는 레시피 (블러드 무기 axe — 게임 확인 전, TODO.md) */
export function craftInputAmbiguous(catalog: Catalog, recipe: CraftRecipeRecord): boolean {
  const input = recipe.inputs[0];
  return !!input && !input.qualifiers.includes('upg') && !!catalog.itemType(input.code) && !!catalog.base(input.code);
}
