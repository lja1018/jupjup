import type { UniqueItemRecord } from '@jupjup/data';
import { expandRules, originId } from '../rules/expand';
import { searchUniques } from './unique-search';
import type { ModCondition, Rule } from '../rules/rule';
import { appraise, type AppraisedRule } from './appraise';
import type { Catalog } from './catalog';
import type { ItemQuality } from './possible';
import { searchItems, typeLabel, TYPE_ALIASES, TYPE_LABELS_KO, baseAliases, type ItemSearchResult } from './type-labels';
import { squash } from '../i18n/text';
import { ITEM_QUALITIES, searchRuleNames } from './alias-search';
import { combinedGluedSearch, combinedSearch, partialBaseSearch } from './combined-search';
import { searchCraftRecipes } from './craft-search';
import { splitCraftFamily } from './crafts';
import { searchRunewordBase, type RunewordBase } from './runeword-base-search';
import { isRunewordName, searchRunewords } from './runewords';
import { matchesQuery } from '../i18n/search';

/**
 * 키워드 한 줄 감정 ("매직 모너크", "에테 콜블", "유니크 장갑").
 * 등급·에테 단어를 떼어 내고 나머지로 아이템을 찾은 뒤, 성립하는 규칙(쓸모있는 옵션)만 모은다.
 */

/** 등급 단어 (앞 단어부터 비교, 소문자) */
export const QUALITY_KEYWORDS: Record<ItemQuality, string[]> = {
  magic: ['매직', 'magic'],
  rare: ['레어', 'rare'],
  crafted: ['크래프트', '크래프티드', '크랩', '제작', 'crafted', 'craft'],
  normal: ['노멀', '노말', '일반', 'normal'],
  superior: ['상급', '슈페리어', 'superior', 'sup'],
  set: ['세트', '셋트', '셋', 'set'],
  unique: ['유니크', '유닉', 'unique'],
};
export const ETHEREAL_KEYWORDS = ['에테리얼', '에테', 'ethereal', 'eth'];

export interface KeywordQuery {
  quality?: ItemQuality;
  /** "에테" 라고 썼는지 (검색어에서 떼어 낼 뿐, 에테 조건 규칙은 안 써도 보인다) */
  ethereal: boolean;
  /** 아이템 검색어 (등급·에테 단어 제외) */
  text: string;
}

const lower = (s: string) => s.toLowerCase();

export function parseKeywords(input: string): KeywordQuery {
  let quality: ItemQuality | undefined;
  let ethereal = false;
  const rest: string[] = [];
  const qualityWords = Object.entries(QUALITY_KEYWORDS).flatMap(([q, ws]) => ws.map((w) => [w, q as ItemQuality] as const));
  // 긴 단어 먼저 ("에테리얼" 이 "에테" 보다 먼저)
  qualityWords.sort((a, b) => b[0].length - a[0].length);
  const eth = [...ETHEREAL_KEYWORDS].sort((a, b) => b.length - a.length);
  for (const raw of input.trim().split(/\s+/).filter(Boolean)) {
    let tok = raw;
    // 붙여 쓴 경우도 떼어 낸다 ("매직모너크", "에테콜블") — 한글 단어만, 영문은 단어 전체 일치
    for (let changed = true; changed && tok; ) {
      changed = false;
      const e = eth.find((w) => lower(tok) === w || (/[가-힣]/.test(w) && tok.startsWith(w) && tok.length > w.length));
      if (e && !ethereal) {
        ethereal = true;
        tok = tok.slice(e.length);
        changed = true;
        continue;
      }
      const q = qualityWords.find(([w]) => lower(tok) === w || (/[가-힣]/.test(w) && w.length >= 2 && tok.startsWith(w) && tok.length > w.length));
      if (q && !quality) {
        quality = q[1];
        tok = tok.slice(q[0].length);
        changed = true;
      }
    }
    if (tok) rest.push(tok);
  }
  return { ...(quality ? { quality } : {}), ethereal, text: rest.join(' ') };
}


/** 검색어가 아이템 이름(또는 별칭)·코드와 정확히 같은지 */
const isExactItem = (f: ItemSearchResult, text: string): boolean => squash(f.code) === squash(text) || isNamedItem(f, text);

/** 검색어가 아이템 이름(또는 별칭)과 정확히 같은지. 베이스 별칭에 섞여 있는 코드는 이름으로 치지 않는다 */
export function isNamedItem(f: ItemSearchResult, text: string): boolean {
  const q = squash(text);
  return (
    squash(f.label.ko) === q || squash(f.label.en) === q || (f.kind === 'type' && (TYPE_ALIASES[f.code] ?? []).some((a) => squash(a) === q)) ||
      (f.kind === 'base' && baseAliases(f.code, f.label).some((a) => a !== f.code && squash(a) === q))
  );
}

/** 종류 이름이 아니라 약어로만 잡힌 종류 ("액스" = 도끼, "스피어" = 창) */
const isAliasType = (f: ItemSearchResult, text: string): boolean => f.kind === 'type' && !matchesQuery(f.label, text, [f.code]);

/**
 * 검색어와 이름(또는 별칭)이 정확히 같은 항목이 있으면 그것만, 없으면 앞에서부터 limit 개.
 * 약어로만 잡힌 종류("액스" = 도끼, "소드" = 검)는 맨 앞에 두고, 그 종류에 속하면서 이름이 맞는 베이스는 가리지 않는다
 * ("액스" → 도끼 + 베이스 액스, "소드" → 검 + 숏 소드…). 약어로만 맞은 베이스("링" = 반지 베이스)는 전처럼 종류에 가려진다 (2026-12-17)
 */
export function pickItems(catalog: Catalog, text: string, limit = 6): ItemSearchResult[] {
  const found = searchItems(catalog, text, 200);
  const partialAliasTypes = found.filter((f) => isAliasType(f, text));
  const exactAliasTypes = partialAliasTypes.filter((f) => isExactItem(f, text));
  const aliasTypes = exactAliasTypes.length ? exactAliasTypes : partialAliasTypes;
  const viaAlias = new Set(partialAliasTypes.map((f) => f.code));
  // 약어 종류 때문에 딸려 온 베이스는 빼고, 베이스 이름이 맞는 것만 남긴다
  const ownName = (f: ItemSearchResult) => squash(f.code) === squash(text) || matchesQuery(f.label, text);
  let others = found.filter((f) => !partialAliasTypes.includes(f) && (f.kind === 'type' || !viaAlias.has(f.typeCode!) || ownName(f)));
  // 약어가 종류를 정확히 가리키면 다른 종류의 일부 일치는 빼고 그 종류의 베이스만 ("링" → 링 메일은 빼고)
  if (exactAliasTypes.length) {
    const within = (f: ItemSearchResult) => f.kind === 'base' && exactAliasTypes.some((t) => catalog.baseTypes(catalog.base(f.code)!).has(t.code));
    others = others.filter((f) => isExactItem(f, text) || within(f));
  }
  const exact = others.filter((f) => isExactItem(f, text));
  const picked = exact.length ? exact : others;
  // 종류 이름이 잡히면 그 종류에 속한 베이스는 중복 ("반지" 종류 + "반지" 베이스)
  const types = new Set(picked.filter((f) => f.kind === 'type').map((f) => f.code));
  return [...aliasTypes, ...picked.filter((f) => f.kind === 'type' || !types.has(f.typeCode!)).slice(0, limit)];
}

/**
 * 하위 종류로 나눠 보여 주는 종류: 상위 종류로만 판정하면 하위 종류의 규칙이 안 걸리는 것. 적은 순서대로 보인다.
 * "부적" 은 크기마다 붙는 옵션과 최대치가 다르고, "방패" 는 일반·팔라딘·부두 머리·마도서, "투창" 은 아마존 투창에 규칙이 있다.
 * "투구"·"활"·"창" 은 자기 규칙도 있지만 하위 종류의 규칙도 함께 보여 준다 (사용자 2026-12-24).
 * 투창은 게임 데이터에서 창의 하위지만 다른 무기라 "창" 에 넣지 않는다 (사용자 2026-12-31).
 * 검색어가 종류 이름과 같은지(isExactItem)는 나누기 전의 이름으로 봐야 해서 pickItems 가 아니라 그 뒤에 나눈다
 */
const SPLIT_TYPES: Record<string, string[]> = {
  char: ['scha', 'mcha', 'lcha'],
  shld: ['shie', 'ashd', 'head', 'grim'],
  jave: ['jave', 'ajav'],
  helm: ['helm', 'phlm', 'pelt', 'circ'],
  bow: ['bow', 'abow'],
  spea: ['spea', 'aspe'],
};

/** 자기 자신도 한 묶음으로 보이는 나눈 종류인지 ("투구" → 투구 · 바바리안 투구 …. "방패" 는 일반 방패 shie 로 바뀐다) */
const keepsItself = (code: string): boolean => !!SPLIT_TYPES[code]?.includes(code);

/** 나눈 하위 종류의 이름. 한글 이름이 없으면(일반 방패 shie) 나누기 전 종류의 한글 이름으로 */
const partLabel = (catalog: Catalog, code: string, parent: ItemSearchResult) => {
  const label = typeLabel(catalog, code);
  return label.ko ? label : { ...label, ko: parent.label.ko };
};

export function splitTypes(catalog: Catalog, items: ItemSearchResult[]): ItemSearchResult[] {
  const out = items.flatMap((i): ItemSearchResult[] =>
    (i.kind === 'type' && SPLIT_TYPES[i.code]?.map((code) => ({ kind: 'type' as const, code, label: partLabel(catalog, code, i) }))) || [i],
  );
  return [...new Map(out.map((i) => [`${i.kind}:${i.code}`, i])).values()];
}

const MELEE = 'mele';

/** 그 종류이거나 하위 종류인지. 투창은 창의 하위로 치지 않는다 (사용자 2026-12-31) */
function isWithin(catalog: Catalog, code: string, top: string): boolean {
  const chain = catalog.typeChain(code);
  return chain.includes(top) && !(top === 'spea' && chain.includes('jave'));
}

/**
 * 규칙이 성립하는 하위 종류를 검색할 수 있는 이름으로 ("방어구" → 투구·갑옷·방패…).
 * 그 종류 자체에는 규칙이 없을 때 "규칙이 없다" 대신 어디에 있는지 알려 주는 용도. 바로 아래 단계의 이름만 (팔라딘 방패가 아니라 방패).
 * 근접 무기는 검·도끼 …를 가리지 않고 그 앞에 함께 적는다 (사용자 2026-12-28)
 */
export function subtypesWithRules(catalog: Catalog, rules: Rule[], typeCode: string, qualities: ItemQuality[] = ITEM_QUALITIES): ItemSearchResult[] {
  const below = (code: string, top: string) => code !== top && isWithin(catalog, code, top);
  const named = Object.keys(TYPE_LABELS_KO).filter((c) => c !== MELEE && below(c, typeCode));
  const outer = named.filter((c) => !named.some((o) => below(c, o)));
  const hasHit = (code: string) => qualities.some((quality) => appraise(catalog, rules, { typeCode: code, quality }).rules.some((r) => r.check.ok));
  const within = (top: string) => catalog.data.itemTypes.filter((t) => isWithin(catalog, t.code, top));
  const found = outer.filter((c) => within(c).some((t) => hasHit(t.code)));
  return [...(below(MELEE, typeCode) && hasHit(MELEE) ? [MELEE] : []), ...found].map((code) => ({ kind: 'type', code, label: typeLabel(catalog, code) }));
}

/**
 * 이름이 같은 종류(클로 h2h·h2h2)는 등급마다 한 묶음으로 — 같은 제목이 두 번 나오지 않게. 좁은 종류를 남기고 규칙은 합친다.
 * 좁은 종류에만 규칙이 있는 등급도 등급 순서대로 (매직이 레어 뒤로 밀리지 않게). 넣을 자리를 찾아 넣었으면 true
 */
export function mergeSameName(catalog: Catalog, groups: QuickGroup[], g: QuickGroup): boolean {
  const sameName = (o: QuickGroup) => o.item.kind === 'type' && g.item.kind === 'type' && !!o.item.label.ko && o.item.label.ko === g.item.label.ko;
  const i = groups.findIndex((o) => sameName(o) && o.quality === g.quality);
  if (i < 0) {
    const later = groups.findIndex((o) => sameName(o) && ITEM_QUALITIES.indexOf(o.quality) > ITEM_QUALITIES.indexOf(g.quality));
    if (later < 0) return false;
    groups.splice(later, 0, g);
    return true;
  }
  const old = groups[i]!;
  const [narrow, wide] = catalog.typeChain(g.item.code).includes(old.item.code) ? [g, old] : [old, g];
  const ids = new Set(narrow.hits.map((h) => h.rule.id));
  groups[i] = { ...narrow, hits: [...narrow.hits, ...wide.hits.filter((h) => !ids.has(h.rule.id))], ruleCount: Math.max(narrow.ruleCount, wide.ruleCount) };
  return true;
}

/**
 * 등급을 쓴 검색에서 나눈 종류의 빈 묶음 정리.
 * - 어느 하위 종류에도 성립하는 규칙이 없고 사정이 같으면 나누기 전 종류 하나로 ("크래프트 방패" → 같은 안내가 네 번 나오지 않게)
 * - 하위 종류에 결과가 있으면 그 상위의 빈 묶음은 뺀다 ("매직 투창" → 아마존 투창만)
 * - 자기 자신도 보이는 종류는 결과가 있는 묶음만, 하나도 없으면 자기 묶음만 ("크래프트 투구" → 빈 바바리안 투구·써클릿 없이)
 */
function tidyParts(catalog: Catalog, rules: Rule[], groups: QuickGroup[], parent: ItemSearchResult, quality: ItemQuality): QuickGroup[] {
  const codes = parent.kind === 'type' ? SPLIT_TYPES[parent.code] : undefined;
  const parts = groups.filter((g) => g.item.kind === 'type' && codes?.includes(g.item.code));
  if (!parts.length) return groups;
  const found = parts.filter((g) => g.hits.length);
  if (keepsItself(parent.code)) return groups.filter((g) => !parts.includes(g) || (found.length ? g.hits.length > 0 : g.item.code === parent.code));
  if (found.length) return groups.filter((g) => !parts.includes(g) || g.hits.length || !found.some((f) => catalog.typeChain(f.item.code).includes(g.item.code)));
  const res = appraise(catalog, rules, { typeCode: parent.code, quality });
  if (parts.some((g) => g.ruleCount !== res.rules.length)) return groups;
  const whole: QuickGroup = { item: parent, quality, hits: [], ruleCount: res.rules.length, types: res.possible.types };
  return groups.flatMap((g) => (g === parts[0] ? [whole] : parts.includes(g) ? [] : [g]));
}

/** 그 베이스로 나오는 유니크 전부. 종류("반지")는 넓히지 않는다 */
function uniquesOfBases(catalog: Catalog, items: ItemSearchResult[]): UniqueItemRecord[] {
  const codes = new Set(items.filter((i) => i.kind === 'base').map((i) => i.code));
  return codes.size ? (catalog.data.uniques ?? []).filter((u) => u.kind === 'unique' && u.spawnable && codes.has(u.baseCode)) : [];
}

/** 앞의 것 먼저, 같은 아이템은 하나만 (무지개 단면처럼 여러 행인 유니크 포함) */
const mergeUniques = (...lists: UniqueItemRecord[][]): UniqueItemRecord[] => {
  const byKey = new Map<string, UniqueItemRecord>();
  for (const u of lists.flat()) if (!byKey.has(`${u.kind}:${u.key}`)) byKey.set(`${u.kind}:${u.key}`, u);
  return [...byKey.values()];
};

interface FoundUniques {
  uniques: UniqueItemRecord[];
  /** 찾아볼 등급 (검색어에 쓴 등급만. 세트·유니크가 아닌 등급을 썼으면 빈 목록) */
  fixedKinds: ('set' | 'unique')[];
  /** 검색어로 잡힌 베이스·종류 */
  picked: ItemSearchResult[];
  /** 그중 이름·약어·코드가 정확히 맞은 것 (약어로만 잡힌 종류 제외) */
  exactItems: ItemSearchResult[];
}

/** 세트·유니크 이름·약어 또는 그 베이스 이름·약어 → 세트·유니크 (감정·방어력 계산기 공용) */
function findUniques(catalog: Catalog, query: KeywordQuery, itemLimit?: number): FoundUniques {
  const fixedKinds: FoundUniques['fixedKinds'] = query.quality === 'set' || query.quality === 'unique' ? [query.quality] : query.quality ? [] : ['set', 'unique'];
  // 정확히 맞는 이름·은어가 먼저. 일부만 맞은 이름은 부르는 쪽에서 본다
  let uniques = fixedKinds.length ? searchUniques(catalog, query.text, fixedKinds, { exactOnly: true }) : [];
  const picked = pickItems(catalog, query.text, itemLimit);
  // 베이스 이름·약어로도 그 베이스의 유니크를 찾는다 ("샤코" · "유닉 샤코" → 할리퀸 관모). 유니크마다 약어를 등록하지 않는다 (사용자 2026-12-16).
  // 베이스 코드("amu" — 입력하다 만 amulet)로는 넓히지 않는다
  // 약어로만 잡힌 종류는 "이름이 맞았다" 로 치지 않는다 — 일부만 맞은 유니크·규칙 이름 결과를 그대로 둔다 ("유닉 소드", "자벨")
  const exactItems = picked.filter((i) => isExactItem(i, query.text) && !isAliasType(i, query.text));
  if (!query.quality || query.quality === 'unique') uniques = mergeUniques(uniques, uniquesOfBases(catalog, exactItems.filter((i) => isNamedItem(i, query.text))));
  // "유니크" 를 썼는데 정확히 맞는 것이 없으면 일부만 맞은 유니크 이름과 베이스까지 ("유닉 그리폰" · "유닉 메쉬").
  // 등급이 없으면 넓히지 않는다 — 짧은 검색어에 유니크가 쏟아진다
  if (query.quality === 'unique' && !uniques.length && !exactItems.length) uniques = mergeUniques(searchUniques(catalog, query.text, ['unique']), uniquesOfBases(catalog, picked));
  return { uniques, fixedKinds, picked, exactItems };
}

/**
 * 키워드 → 세트·유니크만 ("샤코", "유니크 샤코", "에테 마수"). 규칙을 안 쓰는 화면(방어력 계산기)용.
 * 베이스로 넓히는 조건은 감정과 같다. 정확히 맞는 세트·유니크 이름이 없으면 이름 일부만 맞은 것도 뒤에 붙인다
 * ("부츠" → 베이스 부츠의 다혈질, 그 뒤에 물나그네(워터워크 부츠)…).
 */
export function quickUniques(catalog: Catalog, input: string): UniqueItemRecord[] {
  const query = parseKeywords(input);
  if (!query.text) return [];
  const { uniques, fixedKinds } = findUniques(catalog, query);
  return fixedKinds.length ? mergeUniques(uniques, searchUniques(catalog, query.text, fixedKinds)) : [];
}

export interface QuickGroup {
  item: ItemSearchResult;
  quality: ItemQuality;
  /** 성립하는 규칙 (S → A → B) */
  hits: AppraisedRule[];
  /** 이 아이템·등급에 해당하는 규칙 수 (성립 안 하는 것 포함) */
  ruleCount: number;
  types: string[];
  /** 세트·유니크 이름으로 찾은 경우 그 아이템 (고정 옵션 표시용) */
  unique?: UniqueItemRecord;
  /** 줄임말로 찾은 묶음 (규칙 전체가 아니라 이름이 맞는 규칙만) */
  alias?: true;
}

export interface QuickResult {
  query: KeywordQuery;
  items: ItemSearchResult[];
  groups: QuickGroup[];
  /** 조건 + 아이템으로 알아들었지만 맞는 규칙이 없음 ("6솟 모너크"): items = 그 아이템, conditions = 알아들은 조건 낱말 */
  combined?: { conditions: string[] };
  /** 룬워드 + 베이스로 알아들음 ("수수 아칸"): groups = 그 베이스에서 그 룬워드에 쓰는 규칙 (없으면 빈 묶음, 만들 수 없으면 없음) */
  runewordBase?: RunewordBase;
}

/**
 * 키워드 → 아이템 × 등급별 성립 규칙.
 * 등급을 안 쓰면 모든 등급을 보고 쓸모있는 것이 있는 등급만 남긴다. 등급을 쓰면 없어도 빈 그룹을 남긴다.
 * 세트·유니크 이름·약어가 베이스·종류에도 맞으면 세트·유니크 먼저, 그 뒤에 베이스·종류.
 * 베이스 이름·약어면 그 베이스의 유니크도 먼저 보인다 ("샤코" → 할리퀸 관모 + 베이스 샤코, "유니크 샤코" → 할리퀸 관모만).
 * 아이템 이름이 아니면 줄임말("상악벨트")로 보고 그 이름이 적힌 규칙만 모은다 (alias-search.ts).
 * "에테" 는 검색어에서 떼어 낼 뿐 결과는 같다 — 에테도 옵션의 하나라 안 써도 에테 조건 규칙을 보여 준다 (조건에 "+ 에테" 로 표시).
 */
export function quickAppraise(catalog: Catalog, rules: Rule[], input: string, opts: { itemLimit?: number } = {}): QuickResult {
  const direct = searchDirect(catalog, rules, input, opts);
  // 아무것도 못 찾은 검색어만 조건 + 아이템으로 나눠 본다 ("쌍패 모너크", "콜블 6솟"). 룬워드·크래프트 조합법이 나오는 검색어는 그대로
  if (direct.groups.length || direct.items.length || searchRunewords(catalog, input).length) return direct;
  const crafts = searchCraftRecipes(catalog, input);
  if (crafts.recipes.length || crafts.missing) return direct;
  const searchItem = (text: string) => searchDirect(catalog, rules, text, opts);
  const combined = combinedSearch(catalog, rules, direct.query, searchItem);
  if (combined?.groups.length) return combined;
  // 룬워드 + 베이스 ("수수 아칸"). 옵션 은어이기도 한 룬워드("힘")는 맞는 규칙이 있을 때만 조건 안내보다 먼저
  const runeword = searchRunewordBase(catalog, rules, direct.query, searchItem);
  if (runeword?.groups.some((g) => g.hits.length)) return runeword;
  // 띄어 쓴 대로도 룬워드로도 못 알아들었으면 붙여 쓴 조건 + 아이템 ("쌍패모너크", "콜블6솟"), 끝으로 베이스 이름 일부 + 소켓 수 ("버서커 6솟")
  return combined ?? runeword ?? combinedGluedSearch(catalog, rules, direct.query, searchItem) ?? partialBaseSearch(catalog, direct.query, searchItem) ?? direct;
}

/** 검색어 전체를 아이템·세트·유니크·규칙 이름 하나로 보는 검색 */
function searchDirect(catalog: Catalog, rules: Rule[], input: string, opts: { itemLimit?: number }): QuickResult {
  const query = parseKeywords(input);
  if (!query.text) return { query, items: [], groups: [] };
  let groups: QuickGroup[] = [];
  // 세트·유니크 이름·은어 ("마수", "트랑장", "트랑") → 그 아이템 하나씩 (규칙은 그 아이템을 대상으로 한 것만).
  // 같은 약어가 베이스·종류도 가리키면 ("샤코" = 할리퀸 관모 · 베이스 샤코) 둘 다 — 결과는 세트·유니크가 먼저 (사용자 2026-12-16)
  const found = findUniques(catalog, query, opts.itemLimit);
  const { fixedKinds, picked, exactItems } = found;
  let { uniques } = found;
  const items = splitTypes(catalog, picked);
  // 줄임말 ("상악벨트", "강타장") → 규칙 용도(use)에 그 이름이 있는 규칙만. 아이템·룬워드 이름과 똑같은 검색어면 그 결과로 충분
  // 룬워드는 이름·약어가 정확히 같거나 이름 일부가 맞을 때만. 약어 일부만 맞은 것("번개" → 신성한 번개)으로 다른 결과를 가리지 않는다
  const runewordNamed = searchRunewords(catalog, input).some((r) => matchesQuery(r.name, input) || isRunewordName(r, input));
  const named = uniques.length > 0 || exactItems.length > 0 || runewordNamed;
  let aliases = named ? [] : searchRuleNames(catalog, rules, query.text, 'strong', query.quality);
  // 초성만 쓴 검색어는 아이템(베이스 약어의 초성 등)이 잡혀도 세트·유니크와 규칙 이름의 초성 결과를 함께 본다 ("크랩 ㅅㅇㅂㅌ" → 상악 벨트 먼저, 스웹벨트와 초성이 같음)
  const choseong = /^[ㄱ-ㅎ\s]+$/.test(query.text);
  if (!uniques.length && (!items.length || choseong) && fixedKinds.length) uniques = searchUniques(catalog, query.text, [...fixedKinds]);
  const aliasTypeCodes = splitTypes(catalog, picked.filter((i) => isAliasType(i, query.text))).map((i) => i.code);
  const nameItems = items.filter((i) => !aliasTypeCodes.includes(i.code));
  if (!named && (choseong || !nameItems.length) && !uniques.length && !aliases.length) aliases = searchRuleNames(catalog, rules, query.text, 'weak', query.quality);
  // 약어로 잡힌 종류 안의 규칙 이름 결과는 그 종류 묶음과 겹치므로 뺀다 ("벨트" → 상악 벨트는 허리띠 묶음에 이미 있음). 다른 종류는 그대로 ("자벨" → 자벨마 장갑)
  const inAliasType = (i: ItemSearchResult) => (i.kind === 'type' ? catalog.typeChain(i.code) : [...catalog.baseTypes(catalog.base(i.code)!)]).some((c) => aliasTypeCodes.includes(c));
  if (aliasTypeCodes.length) aliases = aliases.filter((a) => !inAliasType(a.item));
  // 크래프트 계열을 붙여 쓴 줄임말 ("블러드 강타장"). 계열 + 부위("블러드 벨트")는 조합법 검색(craft-search.ts) 몫
  if (!named && !items.length && !uniques.length && !aliases.length && (!query.quality || query.quality === 'crafted')) {
    const { family, rest } = splitCraftFamily(query.text);
    if (family && rest && !pickItems(catalog, rest).some((i) => isExactItem(i, rest))) {
      const ofFamily = rules.filter((r) => r.target.crafts?.includes(family));
      aliases = searchRuleNames(catalog, ofFamily, rest, 'strong', 'crafted');
    }
  }
  // 규칙(값어치 정보)이 등록된 아이템 먼저 ("그리스" → 그리스월드의 명예가 맨 위)
  // 개수는 정렬 전에 한 번씩만 센다 (비교할 때마다 규칙 전체를 훑지 않게)
  const expanded = expandRules(rules);
  const counts = new Map(uniques.map((u) => [u, expanded.filter((r) => r.target.items?.includes(u.key) && (!r.target.qualities || r.target.qualities.includes(u.kind))).length]));
  uniques = [...uniques].sort((a, b) => counts.get(b)! - counts.get(a)!);
  const aliasGroups: QuickGroup[] = aliases.flatMap((a) => {
    const res = appraise(catalog, a.rules, { ...(a.item.kind === 'base' ? { baseCode: a.item.code } : { typeCode: a.item.code }), quality: a.quality });
    const hits = res.rules.filter((r) => r.check.ok);
    return hits.length ? [{ item: a.item, quality: a.quality, hits, ruleCount: res.rules.length, types: res.possible.types, alias: true as const }] : [];
  });
  for (const u of uniques.slice(0, 8)) {
    const base = catalog.base(u.baseCode);
    const item: ItemSearchResult = { kind: 'base', code: u.baseCode, label: u.name, ...(base ? { typeCode: base.type } : {}) };
    const res = appraise(catalog, rules, { baseCode: u.baseCode, quality: u.kind });
    const applicable = res.rules.filter((r) => r.rule.target.items?.includes(u.key) || !r.rule.target.items?.length);
    groups.push({ item, quality: u.kind, hits: applicable.filter((r) => r.check.ok), ruleCount: applicable.length, types: res.possible.types, unique: u });
  }
  // 위에서 세트·유니크로 이미 보인 규칙은 그 베이스에서 되풀이하지 않는다
  const shown = new Set(groups.flatMap((g) => g.hits.map((h) => `${g.quality}:${h.rule.id}`)));
  const qualities = query.quality ? [query.quality] : ITEM_QUALITIES;
  for (const item of items) {
    // "유니크 툼 원드" = 그 베이스의 유니크만. 다른 베이스의 유니크(뼈그늘)를 노린 규칙은 덧붙이지 않는다
    if (query.quality === 'unique' && item.kind === 'base' && uniques.some((u) => u.kind === 'unique' && u.baseCode === item.code)) continue;
    for (const quality of qualities) {
      const res = appraise(catalog, rules, { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });
      // 에테도 옵션의 하나: "에테" 를 안 써도 에테 조건 규칙을 보여 준다 (조건에 "+ 에테" 로 표시)
      const applicable = res.rules;
      const ok = applicable.filter((r) => r.check.ok && !shown.has(`${quality}:${r.rule.id}`));
      // 같은 조건의 일반 규칙(엘리트 무기 에테 6솟)과 특정 베이스 규칙(콜블 에테 6솟 · 죽숨)이 함께 걸리면 특정 쪽만
      const specific = (r: AppraisedRule) => (r.rule.target.bases?.length || r.rule.target.items?.length ? 1 : 0) + (r.rule.use ? 1 : 0);
      const sameKey = (r: AppraisedRule) => conditionSignature(r.rule);
      const best = ok.filter((r) => !ok.some((o) => o !== r && sameKey(o) === sameKey(r) && specific(o) > specific(r)));
      // 나눈 상위 종류에 이미 보인 규칙은 하위 종류에서 되풀이하지 않는다 ("레어 활" → 아마존 활에도 똑같은 규칙뿐)
      const above = groups.filter((g) => g.quality === quality && g.item.kind === 'type' && item.kind === 'type' && g.item.code !== item.code && keepsItself(g.item.code) && SPLIT_TYPES[g.item.code]!.includes(item.code));
      const hits = best.filter((r) => !above.some((g) => g.hits.some((h) => h.rule.id === r.rule.id)));
      // 등급을 썼으면 없어도 빈 묶음으로 알려 준다. 세트·유니크를 이미 찾았으면 필요 없음 ("유니크 샤코" → 할리퀸 관모만)
      // 약어로 잡은 종류는 세트·유니크를 찾았어도 빈 묶음을 남긴다 ("유닉 뚜껑" → 투구 묶음 + 이름에 뚜껑이 든 유니크)
      if (hits.length || (query.quality && (!uniques.length || aliasTypeCodes.includes(item.code)))) {
        const group: QuickGroup = { item, quality, hits, ruleCount: applicable.length, types: res.possible.types };
        if (!mergeSameName(catalog, groups, group)) groups.push(group);
      }
    }
  }
  // 종류의 별칭과 베이스 이름이 같은 말이면("벨트" = 허리띠 · 베이스 벨트) 종류 묶음에 이미 있는 내용을 베이스로 되풀이하지 않는다 (사용자 2026-12-24).
  // 이름 일부만 맞은 베이스("보우" → 롱보우)와 그 베이스만의 규칙이 있는 묶음은 그대로
  const inType = (g: QuickGroup) => {
    if (g.unique || g.item.kind !== 'base' || !isNamedItem(g.item, query.text)) return false;
    const types = catalog.baseTypes(catalog.base(g.item.code)!);
    // 이름이 같은 종류(클로 h2h·h2h2)는 좁은 쪽 하나로 합쳐져 있어서 이름으로도 본다 ("매직 클러" → 베이스 클러의 빈 묶음 없이)
    const names = new Set([...types].map((c) => typeLabel(catalog, c).ko).filter(Boolean));
    return groups.some((o) => o.item.kind === 'type' && o.quality === g.quality && (types.has(o.item.code) || names.has(o.item.label.ko)) && g.hits.every((h) => o.hits.some((x) => x.rule.id === h.rule.id)));
  };
  groups = groups.filter((g) => !inType(g));
  if (query.quality) for (const parent of picked) groups = tidyParts(catalog, rules, groups, parent, query.quality);
  // 이름 일부만 맞은 아이템이 있으면 그 뒤에 (같은 아이템 × 등급이 이미 있으면 생략), 일부만 맞은 세트·유니크보다는 앞에
  const key = (g: QuickGroup) => `${g.item.kind}:${g.item.code}:${g.quality}`;
  const listed = new Set(groups.filter((g) => !g.unique).map(key));
  const added = aliasGroups.filter((g) => !listed.has(key(g)));
  if (!added.length) return { query, items, groups };
  const aliasItems = [...new Map(added.map((g) => [`${g.item.kind}:${g.item.code}`, g.item])).values()];
  return { query, items: items.length ? items : aliasItems, groups: items.length && !choseong ? [...groups, ...added] : [...added, ...groups] };
}

/**
 * 비슷한 규칙 묶음: 핵심 조합(가장 작은 규칙) + 거기에 옵션을 더한 변형들.
 * 예) 패캐마흡링 = 패캐 10 + 마흡 4 / 변형: +올레, +파레, +마나 …
 */
export interface HitFamily {
  /** 묶음 대표 규칙 (조건이 가장 적은 것). 없으면 공통 조건만 묶은 것 — 공통 조건 단독으로는 규칙 아님 */
  root?: AppraisedRule;
  /** root 가 있으면 root 에 조건을 더한 규칙들, 없으면 공통 조건 + 각자 하나씩 더한 규칙들 (좋은 것 먼저) */
  variants: AppraisedRule[];
}

const TIER_RANK = { S: 0, A: 1, B: 2 } as const;

/**
 * 옵션 조건 하나의 비교용 키. 최대치(best)도 넣는다 — 수치 무관(min 1) 조건은 best 로만 구분된다
 * (작은 부적 파레 11 과 올레 5 의 파레는 다른 접두라 한 아이템에 같이 붙지 않는다)
 * 색 조건(colored)도 구분한다 — 색 이름이 붙어 문구가 달라, 같은 조건으로 묶으면 공통 조건을 제목으로 못 쓴다 (함성검 공속 40)
 */
export const conditionKey = (w: ModCondition): string => JSON.stringify([w.stat, w.param, w.min, w.max, w.best, w.sumStats, w.sumMinCount, w.chance, w.colored]);

const keysMemo = new WeakMap<Rule, Set<string>>();
const signatureMemo = new WeakMap<Rule, string>();

/** 규칙 조건을 비교용 키 집합으로 (옵션 + 소켓·에테·방어·대상 아이템). 규칙마다 한 번만 만든다 — 결과는 고쳐 쓰지 않는다 */
function conditionKeys(r: Rule): Set<string> {
  let keys = keysMemo.get(r);
  if (!keys) keysMemo.set(r, (keys = makeConditionKeys(r)));
  return keys;
}

/** 조건이 같은 규칙인지 비교하는 문자열 (키 집합을 정렬해 이은 것) */
function conditionSignature(r: Rule): string {
  let sig = signatureMemo.get(r);
  if (sig === undefined) signatureMemo.set(r, (sig = [...conditionKeys(r)].sort().join('|')));
  return sig;
}

function makeConditionKeys(r: Rule): Set<string> {
  const keys = r.wanted.map(conditionKey);
  if (r.sockets) keys.push(`sockets:${r.sockets.min}-${r.sockets.max}${r.sockets.orNone ? ':none' : ''}`);
  if (r.target.ethereal) keys.push('eth');
  if (r.target.crafts) keys.push(`crafts:${[...r.target.crafts].sort().join(',')}`);
  if (r.defense) keys.push(`def:${r.defense.min}:${r.defense.upgraded ?? ''}`);
  if (r.target.items) keys.push(`items:${r.target.items.join(',')}`);
  return new Set(keys);
}

const isSubset = (a: Set<string>, b: Set<string>) => a.size <= b.size && [...a].every((k) => b.has(k));

/**
 * 따로 쓴 규칙 h 가 대표 root 의 추가 옵션을 더 높은 수치로 필수로 요구하는지 (root 의 선호 "허리케인" ↔ h 의 필수 "허리케인 3").
 * 한 묶음에 넣으면 같은 옵션이 수치만 달리 두 번 보이고, h 의 추가 옵션이 h 의 필수와 함께라는 것도 안 보인다
 */
function raisesExtra(h: AppraisedRule, root: AppraisedRule, hits: AppraisedRule[]): boolean {
  const origin = originId(root.rule.id);
  if (originId(h.rule.id) === origin) return false;
  const base = conditionKeys(root.rule);
  const added = (r: Rule) => r.wanted.filter((w) => !w.sumStats && !base.has(conditionKey(w)));
  const extras = hits.filter((o) => o !== root && originId(o.rule.id) === origin && isSubset(base, conditionKeys(o.rule))).flatMap((o) => added(o.rule));
  return added(h.rule).some((w) => extras.some((e) => e.stat === w.stat && e.param === w.param && (w.min ?? 0) > (e.min ?? 0)));
}

/**
 * 성립 규칙을 묶음으로. 용도(use 의 첫 단어)가 같고, 조건이 다른 규칙의 부분집합이면 그 규칙의 변형으로 본다.
 * 단, 그 규칙의 추가 옵션을 더 높은 수치로 요구하는 별도 규칙은 자기 묶음의 대표가 된다 (raisesExtra).
 * 묶음 순서는 원래 순서(좋은 것 먼저)의 첫 등장 기준.
 */
export function groupHits(hits: AppraisedRule[]): HitFamily[] {
  const useKey = (h: AppraisedRule) => (h.rule.use ?? '').split(' · ')[0]!;
  const keys = new Map(hits.map((h) => [h, conditionKeys(h.rule)]));
  const roots = hits.filter(
    (h) => !hits.some((o) => o !== h && useKey(o) === useKey(h) && isSubset(keys.get(o)!, keys.get(h)!) && keys.get(o)!.size < keys.get(h)!.size),
  );
  const raised = hits.filter((h) => !roots.includes(h) && roots.some((r) => useKey(r) === useKey(h) && isSubset(keys.get(r)!, keys.get(h)!) && raisesExtra(h, r, hits)));
  // 그중 조건이 가장 적은 것만 대표로 (나머지는 아래에서 그 대표의 변형이 된다)
  roots.push(...raised.filter((h) => !raised.some((o) => o !== h && useKey(o) === useKey(h) && isSubset(keys.get(o)!, keys.get(h)!) && keys.get(o)!.size < keys.get(h)!.size)));
  const families = new Map(roots.map((r) => [r, [] as AppraisedRule[]]));
  for (const h of hits) {
    if (families.has(h)) continue;
    // 가장 큰(구체적인) 대표에 붙인다
    const root = roots
      .filter((r) => useKey(r) === useKey(h) && isSubset(keys.get(r)!, keys.get(h)!))
      .sort((a, b) => keys.get(b)!.size - keys.get(a)!.size)[0]!;
    families.get(root)!.push(h);
  }
  const order = (h: AppraisedRule) => hits.indexOf(h);
  const byTier = (a: AppraisedRule, b: AppraisedRule) => TIER_RANK[a.rule.tier] - TIER_RANK[b.rule.tier] || order(a) - order(b);
  const out: HitFamily[] = [];
  // 변형 없는 단독 규칙끼리는 공통 조건이 있으면 한 묶음으로 ("4소켓 + 쌍패 / 피 60 / 패힛 …")
  const clusters: { use: string; core: Set<string>; members: AppraisedRule[] }[] = [];
  for (const [root, variants] of families) {
    if (variants.length) {
      out.push({ root, variants: variants.sort(byTier) });
      continue;
    }
    const k = keys.get(root)!;
    const c = clusters.find((x) => x.use === useKey(root) && [...x.core].some((y) => k.has(y)));
    if (c) {
      c.core = new Set([...c.core].filter((y) => k.has(y)));
      c.members.push(root);
    } else clusters.push({ use: useKey(root), core: new Set(k), members: [root] });
  }
  for (const c of clusters) out.push(c.members.length === 1 ? { root: c.members[0]!, variants: [] } : { variants: c.members.sort(byTier) });
  const first = (f: HitFamily) => Math.min(...(f.root ? [order(f.root)] : []), ...f.variants.map(order));
  return out.sort((a, b) => first(a) - first(b));
}
