import type { RunewordRecord } from '@jupjup/data';
import { isMixedChoseong } from '../i18n/search';
import type { Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { searchCraftRecipes, type CraftSearchResult } from './craft-search';
import { parseKeywords, quickAppraise, type QuickResult } from './quick';
import { searchRunewords } from './runewords';

/** 감정 화면이 쓰는 검색 전부 (아이템·룬워드·크래프트 조합법) */
export interface AppraiseSearch {
  quick: QuickResult;
  runewords: RunewordRecord[];
  crafts: CraftSearchResult;
  /** 아무것도 찾지 못함 ("규칙 없음"·"조합법 없음" 은 아이템을 알아들은 것이라 해당 없음) */
  notFound: boolean;
}

function searchOnce(catalog: Catalog, rules: Rule[], input: string): AppraiseSearch {
  const crafts = searchCraftRecipes(catalog, input);
  // "블러드 ㅂㅌ" 처럼 계열 이름 + 초성 부위로 조합법을 찾았으면 그것만. 초성이 섞인 이름("블러드 스피릿")까지 덧붙이지 않는다
  if (crafts.exact && crafts.recipes.length && isMixedChoseong(input)) {
    return { quick: { query: parseKeywords(input), items: [], groups: [] }, runewords: [], crafts, notFound: false };
  }
  const quick = quickAppraise(catalog, rules, input);
  const runewords = searchRunewords(catalog, input);
  const notFound = !quick.groups.length && !quick.items.length && !runewords.length && !crafts.recipes.length && !crafts.missing;
  return { quick, runewords, crafts, notFound };
}

/** 낱말마다 앞뒤 문장 부호를 뗀다 (`"매직 모너크"` → 매직 모너크). 낱말 안의 것(Griswold's)은 둔다 */
export function stripPunctuation(input: string): string {
  return input
    .split(/\s+/)
    .map((w) => w.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
    .filter(Boolean)
    .join(' ');
}

/** 감정 검색. 쓴 그대로 찾아 아무것도 없을 때만 문장 부호를 떼고 다시 찾는다 — 결과가 있던 검색어의 결과는 그대로 */
export function searchAppraise(catalog: Catalog, rules: Rule[], input: string): AppraiseSearch {
  const found = searchOnce(catalog, rules, input);
  if (!found.notFound) return found;
  const stripped = stripPunctuation(input);
  if (!stripped || stripped === input.trim()) return found;
  const again = searchOnce(catalog, rules, stripped);
  return again.notFound ? found : again;
}
