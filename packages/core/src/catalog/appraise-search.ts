import type { RunewordRecord } from '@jupjup/data';
import { isMixedChoseong } from '../i18n/search';
import type { Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { searchCraftRecipes, type CraftSearchResult } from './craft-search';
import { parseKeywords, quickAppraise, type QuickResult } from './quick';
import { searchRunes, type RuneSearchResult } from './rune-search';
import { searchRunewords } from './runewords';

/** 감정 화면이 쓰는 검색 전부 (아이템·룬워드·룬·크래프트 조합법) */
export interface AppraiseSearch {
  /** 실제로 찾은 검색어 (문장 부호를 떼고 찾았으면 뗀 것) */
  input: string;
  quick: QuickResult;
  runewords: RunewordRecord[];
  crafts: CraftSearchResult;
  /** 검색어가 룬 이름이면 그 룬과 룬워드 */
  runes?: RuneSearchResult;
  /** 아무것도 찾지 못함 ("규칙 없음"·"조합법 없음" 은 아이템을 알아들은 것이라 해당 없음) */
  notFound: boolean;
}

function searchOnce(catalog: Catalog, rules: Rule[], input: string): AppraiseSearch {
  const crafts = searchCraftRecipes(catalog, input);
  // "블러드 ㅂㅌ" 처럼 계열 이름 + 초성 부위로 조합법을 찾았으면 그것만. 초성이 섞인 이름("블러드 스피릿")까지 덧붙이지 않는다
  if (crafts.exact && crafts.recipes.length && isMixedChoseong(input)) {
    return { input, quick: { query: parseKeywords(input), items: [], groups: [] }, runewords: [], crafts, notFound: false };
  }
  const quick = quickAppraise(catalog, rules, input);
  // 만들 수 없는 룬워드 + 베이스는 이유만 알리고 룬워드는 보이지 않는다
  const runewords = quick.runewordBase ? (quick.runewordBase.miss ? [] : quick.runewordBase.runewords) : searchRunewords(catalog, input);
  const runes = searchRunes(catalog, input);
  const notFound = !runes && !quick.groups.length && !quick.items.length && !runewords.length && !crafts.recipes.length && !crafts.missing;
  return { input, quick, runewords, crafts, ...(runes ? { runes } : {}), notFound };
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
