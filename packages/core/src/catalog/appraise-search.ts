import type { RunewordRecord } from '@jupjup/data';
import { isMixedChoseong } from '../i18n/search';
import type { Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { expandClassItem } from './class-item';
import { searchCraftRecipes, type CraftSearchResult } from './craft-search';
import { parseKeywords, quickAppraise, QUALITY_KEYWORDS, type QuickGroup, type QuickResult } from './quick';
import { searchRunes, type RuneSearchResult } from './rune-search';
import { searchRunewords } from './runewords';
import { uniqueCanBeEthereal } from './defense';
import { searchSunderCharms, type SunderSearchResult } from './sunder-charms';

/** 감정 화면이 쓰는 검색 전부 (아이템·룬워드·룬·크래프트 조합법·파괴참 조합법) */
export interface AppraiseSearch {
  /** 실제로 찾은 검색어 (문장 부호를 떼거나 직업 이름을 풀어 찾았으면 그 검색어) */
  input: string;
  quick: QuickResult;
  runewords: RunewordRecord[];
  crafts: CraftSearchResult;
  sunders: SunderSearchResult;
  /** 검색어가 룬 이름이면 그 룬과 룬워드 */
  runes?: RuneSearchResult;
  /** 아무것도 찾지 못함 ("규칙 없음"·"조합법 없음" 은 아이템을 알아들은 것이라 해당 없음) */
  notFound: boolean;
}

/** "에테 콜블" 에 에테가 될 수 없는 세트·유니크(한아비: 파괴 불가)는 보이지 않는다. 그것만 찾았으면("에테 한아비") 그대로 둔다 */
function dropNeverEthereal(catalog: Catalog, found: QuickResult): QuickResult {
  if (!found.query.ethereal) return found;
  const groups = found.groups.filter((g) => !g.unique || uniqueCanBeEthereal(catalog, g.unique));
  return groups.length ? { ...found, groups } : found;
}

function searchOnce(catalog: Catalog, rules: Rule[], input: string): AppraiseSearch {
  const crafts = searchCraftRecipes(catalog, input);
  // "블러드 ㅂㅌ" 처럼 계열 이름 + 초성 부위로 조합법을 찾았으면 그것만. 초성이 섞인 이름("블러드 스피릿")까지 덧붙이지 않는다
  if (crafts.exact && crafts.recipes.length && isMixedChoseong(input)) {
    return { input, quick: { query: parseKeywords(input), items: [], groups: [] }, runewords: [], crafts, sunders: { charms: [], exact: false }, notFound: false };
  }
  const found = dropNeverEthereal(catalog, quickAppraise(catalog, rules, input));
  const named = searchSunderCharms(catalog, input);
  // 파괴참은 조합법 쪽에 옵션까지 있으므로, 규칙 없는 '잠복하는 …' 유니크 묶음은 겹쳐 보이지 않게 뺀다
  const isSunder = (g: QuickGroup) => !g.ruleCount && named.charms.some((c) => c.latent === g.unique);
  // 이름·별칭을 다 썼으면 파괴참만 찾는 것이다 ("매직 파괴참" 을 매직 등급 + 아이템으로 읽은 결과 등은 뺀다)
  let quick: QuickResult = named.exact
    ? { query: found.query, items: [], groups: found.groups.filter((g) => !isSunder(g) && g.hits.length > 0) }
    : { ...found, groups: found.groups.filter((g) => !isSunder(g)) };
  // 만들 수 없는 룬워드 + 베이스는 이유만 알리고 룬워드는 보이지 않는다
  const runewords = quick.runewordBase ? (quick.runewordBase.miss ? [] : quick.runewordBase.runewords) : searchRunewords(catalog, input);
  // 만들 수 없는 크래프트("크래프트 서클릿")는 빈 묶음('기준 없음') 대신 조합법이 없다고 알린다 ("블러드 서클릿" 과 같게)
  if (crafts.missing && !runewords.length && !quick.groups.some((g) => g.hits.length)) quick = { query: quick.query, items: [], groups: [] };
  const runes = searchRunes(catalog, input);
  // 이름 일부만 맞은 것은 유니크 검색과 같은 조건으로: 유니크 결과에 있었거나 다른 결과가 없을 때만
  const others = quick.groups.length || quick.items.length || runewords.length || crafts.recipes.length || runes;
  const sunders = named.exact || !others || quick.groups.length < found.groups.length ? named : { charms: [], exact: false };
  const notFound = !sunders.charms.length && !runes && !quick.groups.length && !quick.items.length && !runewords.length && !crafts.recipes.length && !crafts.missing;
  return { input, quick, runewords, crafts, sunders, ...(runes ? { runes } : {}), notFound };
}

/** 낱말마다 앞뒤 문장 부호를 뗀다 (`"매직 모너크"` → 매직 모너크). 낱말 안의 것(Griswold's)은 둔다 */
export function stripPunctuation(input: string): string {
  return input
    .split(/\s+/)
    .map((w) => w.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
    .filter(Boolean)
    .join(' ');
}

/**
 * 아직 검색할 것이 없는 검색어: 빈칸, 또는 초성 한 글자("ㅁ" — 한글을 치는 중간이라 결과가 길기만 하다).
 * 플러그인은 이때 빈 검색 화면(즐겨찾기·최근 검색)을 보인다. 완성된 한 글자("마", 룬 "엘")는 검색한다 (사용자 2026-12-24)
 */
export function isBlankQuery(input: string): boolean {
  const q = input.trim();
  return !q || /^[ㄱ-ㅎ]$/.test(q);
}

/**
 * 업그레이드를 뜻하는 "업"·"업업" 을 뗀 검색어 ("업구교복" → 구교복, "에테 업 듀리엘" → 에테 듀리엘). 뗄 것이 없으면 undefined.
 * 붙여 쓴 것은 뒤에 두 글자 이상 남을 때만 뗀다
 */
export function stripUpgrade(input: string): string | undefined {
  const { quality, ethereal, text } = parseKeywords(input);
  const words = text.split(/\s+/).filter(Boolean);
  const rest = words.map((w) => (/^업{1,2}$/.test(w) ? '' : w.replace(/^업{1,2}(?=[^업].)/, ''))).filter(Boolean);
  if (!rest.length || rest.join(' ') === words.join(' ')) return undefined;
  return [...(quality ? [QUALITY_KEYWORDS[quality][0]] : []), ...(ethereal ? ['에테'] : []), ...rest].join(' ');
}

/** 감정 검색. 쓴 그대로 찾아 아무것도 없을 때만 문장 부호를, 그래도 없으면 "업" 을 떼고, 끝으로 직업 이름을 풀어("팔라 방패") 다시 찾는다 — 결과가 있던 검색어의 결과는 그대로 */
export function searchAppraise(catalog: Catalog, rules: Rule[], input: string): AppraiseSearch {
  if (isBlankQuery(input)) return { input, quick: { query: parseKeywords(input), items: [], groups: [] }, runewords: [], crafts: { recipes: [], exact: false, missing: false }, sunders: { charms: [], exact: false }, notFound: false };
  const found = searchOnce(catalog, rules, input);
  if (!found.notFound) return found;
  const stripped = stripPunctuation(input);
  for (const text of [stripped === input.trim() ? undefined : stripped, stripUpgrade(stripped), expandClassItem(catalog, stripped)]) {
    const again = text ? searchOnce(catalog, rules, text) : undefined;
    if (again && !again.notFound) return again;
  }
  return found;
}
