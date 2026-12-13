import type { CraftRecipeRecord } from '@jupjup/data';
import { toChoseong } from '../i18n/search';
import { squash, type LocalizedText } from '../i18n/text';
import type { CraftFamily } from '../model/item';
import type { Catalog } from './catalog';
import { craftBases, craftFamily } from './crafts';
import { parseKeywords, pickItems } from './quick';

/**
 * 크래프트 조합법 검색 ("블러드", "캐스터 목걸이", "크래프트 반지").
 * 조합법은 사실 정보라 규칙(가치)과 무관하게 전부 찾는다. 줄임말(상악벨트 등)은 여기서 다루지 않는다.
 */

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
const FAMILIES = Object.keys(FAMILY_PATTERN) as CraftFamily[];

/** 입력 중인 계열 이름 ("블러", "cas", "ㅂㄹㄷ") — 앞부분 일치. 짧은 글자로 아무 때나 걸리지 않게 한글 2자, 그 외 3자부터 */
function partialFamilies(text: string): CraftFamily[] {
  const q = squash(text);
  if (q.length < (/^[가-힣]+$/.test(q) ? 2 : 3)) return [];
  return FAMILIES.filter((f) => {
    const name = CRAFT_FAMILY_NAMES[f];
    return [name.ko, name.en, toChoseong(name.ko)].some((n) => squash(n).startsWith(q));
  });
}

export interface CraftSearchResult {
  recipes: CraftRecipeRecord[];
  /** 계열 이름을 다 썼는지 (조합법을 찾는 것이 분명함 → 화면 맨 앞) */
  exact: boolean;
  /** 계열과 아이템은 알아들었지만 그 조합법이 없음 ("블러드 검") */
  missing: boolean;
}

export function searchCraftRecipes(catalog: Catalog, input: string): CraftSearchResult {
  const none: CraftSearchResult = { recipes: [], exact: false, missing: false };
  const all = catalog.data.crafts ?? [];
  const query = parseKeywords(input);
  if (!all.length || (query.quality && query.quality !== 'crafted')) return none;

  const family = FAMILIES.find((f) => FAMILY_PATTERN[f].test(query.text));
  if (!family) {
    const partial = partialFamilies(query.text);
    if (partial.length) return { ...none, recipes: all.filter((r) => partial.includes(craftFamily(r)!)) };
    // 계열 없이 부위만 쓰면 "크래프트" 라고 밝힌 경우에만 (일반 아이템 검색마다 조합법이 뜨지 않게)
    if (query.quality !== 'crafted') return none;
  }
  const inFamily = family ? all.filter((r) => craftFamily(r) === family) : all;
  const rest = family ? query.text.replace(FAMILY_PATTERN[family], ' ').trim() : query.text;
  if (!rest) return { recipes: inFamily, exact: !!family, missing: false };

  const items = pickItems(catalog, rest, Infinity);
  const recipes = inFamily.filter((r) =>
    craftBases(catalog, r).some((b) => items.some((i) => (i.kind === 'base' ? b.code === i.code : catalog.baseTypes(b).has(i.code)))),
  );
  return { recipes, exact: !!family, missing: !!family && items.length > 0 && !recipes.length };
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
