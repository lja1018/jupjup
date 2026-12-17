import type { UniqueItemRecord } from '@jupjup/data';
import { expandRules } from '../rules/expand';
import { searchUniques } from './unique-search';
import type { ModCondition, Rule } from '../rules/rule';
import { appraise, type AppraisedRule } from './appraise';
import type { Catalog } from './catalog';
import type { ItemQuality } from './possible';
import { searchItems, typeLabel, TYPE_ALIASES, baseAliases, type ItemSearchResult } from './type-labels';
import { squash } from '../i18n/text';
import { ITEM_QUALITIES, searchRuleNames } from './alias-search';
import { splitCraftFamily } from './crafts';
import { searchRunewords } from './runewords';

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


/** 검색어가 아이템 이름(또는 별칭)과 정확히 같은지 */
function isExactItem(f: ItemSearchResult, text: string): boolean {
  const q = squash(text);
  return (
    squash(f.label.ko) === q || squash(f.label.en) === q || squash(f.code) === q || (f.kind === 'type' && (TYPE_ALIASES[f.code] ?? []).some((a) => squash(a) === q)) ||
      (f.kind === 'base' && baseAliases(f.code, f.label).some((a) => squash(a) === q))
  );
}

/** 검색어와 이름(또는 별칭)이 정확히 같은 항목이 있으면 그것만, 없으면 앞에서부터 limit 개 */
export function pickItems(catalog: Catalog, text: string, limit = 6): ItemSearchResult[] {
  const found = searchItems(catalog, text, 200);
  const exact = found.filter((f) => isExactItem(f, text));
  const picked = exact.length ? exact : found;
  // 종류가 잡히면 그 종류에 속한 베이스는 중복 ("반지" 종류 + "반지" 베이스)
  const types = new Set(picked.filter((f) => f.kind === 'type').map((f) => f.code));
  return picked.filter((f) => f.kind === 'type' || !types.has(f.typeCode!)).slice(0, limit);
}

/**
 * 하위 종류로 나눠 보여 주는 종류: "부적" 은 크기마다 붙는 옵션과 최대치가 달라 규칙이 모두 하위 종류(작은·큰·거대)에 있다.
 * 검색어가 종류 이름과 같은지(isExactItem)는 나누기 전의 이름으로 봐야 해서 pickItems 가 아니라 그 뒤에 나눈다
 */
const SPLIT_TYPES: Record<string, string[]> = { char: ['scha', 'mcha', 'lcha'] };

export function splitTypes(catalog: Catalog, items: ItemSearchResult[]): ItemSearchResult[] {
  const out = items.flatMap((i): ItemSearchResult[] =>
    (i.kind === 'type' && SPLIT_TYPES[i.code]?.map((code) => ({ kind: 'type' as const, code, label: typeLabel(catalog, code) }))) || [i],
  );
  return [...new Map(out.map((i) => [`${i.kind}:${i.code}`, i])).values()];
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
}

/**
 * 키워드 → 아이템 × 등급별 성립 규칙.
 * 등급을 안 쓰면 모든 등급을 보고 쓸모있는 것이 있는 등급만 남긴다. 등급을 쓰면 없어도 빈 그룹을 남긴다.
 * 아이템 이름이 아니면 줄임말("상악벨트")로 보고 그 이름이 적힌 규칙만 모은다 (alias-search.ts).
 * "에테" 는 검색어에서 떼어 낼 뿐 결과는 같다 — 에테도 옵션의 하나라 안 써도 에테 조건 규칙을 보여 준다 (조건에 "+ 에테" 로 표시).
 */
export function quickAppraise(catalog: Catalog, rules: Rule[], input: string, opts: { itemLimit?: number } = {}): QuickResult {
  const query = parseKeywords(input);
  if (!query.text) return { query, items: [], groups: [] };
  const groups: QuickGroup[] = [];
  // 세트·유니크 이름·은어 ("마수", "트랑장", "트랑") → 그 아이템 하나씩 (규칙은 그 아이템을 대상으로 한 것만)
  const fixedKinds = query.quality === 'set' || query.quality === 'unique' ? [query.quality] : query.quality ? [] : (['set', 'unique'] as const);
  // 정확히 맞는 이름·은어가 먼저, 베이스·종류도 안 잡히면 부분 일치 ("트래그" → 트래그울 세트)
  let uniques = fixedKinds.length ? searchUniques(catalog, query.text, [...fixedKinds], { exactOnly: true }) : [];
  const picked = uniques.length ? [] : pickItems(catalog, query.text, opts.itemLimit ?? 6);
  const items = splitTypes(catalog, picked);
  // 줄임말 ("상악벨트", "강타장") → 규칙 용도(use)에 그 이름이 있는 규칙만. 아이템·룬워드 이름과 똑같은 검색어면 그 결과로 충분
  const named = uniques.length > 0 || picked.some((i) => isExactItem(i, query.text)) || searchRunewords(catalog, input).length > 0;
  let aliases = named ? [] : searchRuleNames(catalog, rules, query.text, 'strong', query.quality);
  if (!uniques.length && !items.length && fixedKinds.length) uniques = searchUniques(catalog, query.text, [...fixedKinds]);
  if (!named && !items.length && !uniques.length && !aliases.length) aliases = searchRuleNames(catalog, rules, query.text, 'weak', query.quality);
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
  const qualities = query.quality ? [query.quality] : ITEM_QUALITIES;
  for (const item of items) {
    for (const quality of qualities) {
      const res = appraise(catalog, rules, { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });
      // 에테도 옵션의 하나: "에테" 를 안 써도 에테 조건 규칙을 보여 준다 (조건에 "+ 에테" 로 표시)
      const applicable = res.rules;
      const ok = applicable.filter((r) => r.check.ok);
      // 같은 조건의 일반 규칙(엘리트 무기 에테 6솟)과 특정 베이스 규칙(콜블 에테 6솟 · 죽숨)이 함께 걸리면 특정 쪽만
      const specific = (r: AppraisedRule) => (r.rule.target.bases?.length || r.rule.target.items?.length ? 1 : 0) + (r.rule.use ? 1 : 0);
      const sameKey = (r: AppraisedRule) => conditionSignature(r.rule);
      const hits = ok.filter((r) => !ok.some((o) => o !== r && sameKey(o) === sameKey(r) && specific(o) > specific(r)));
      if (hits.length || query.quality) groups.push({ item, quality, hits, ruleCount: applicable.length, types: res.possible.types });
    }
  }
  // 이름 일부만 맞은 아이템이 있으면 그 뒤에 (같은 아이템 × 등급이 이미 있으면 생략), 일부만 맞은 세트·유니크보다는 앞에
  const key = (g: QuickGroup) => `${g.item.kind}:${g.item.code}:${g.quality}`;
  const shown = new Set(groups.filter((g) => !g.unique).map(key));
  const added = aliasGroups.filter((g) => !shown.has(key(g)));
  if (!added.length) return { query, items, groups };
  const aliasItems = [...new Map(added.map((g) => [`${g.item.kind}:${g.item.code}`, g.item])).values()];
  return { query, items: items.length ? items : aliasItems, groups: items.length ? [...groups, ...added] : [...added, ...groups] };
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
 */
export const conditionKey = (w: ModCondition): string => JSON.stringify([w.stat, w.param, w.min, w.max, w.best, w.sumStats, w.sumMinCount, w.chance]);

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
 * 성립 규칙을 묶음으로. 용도(use 의 첫 단어)가 같고, 조건이 다른 규칙의 부분집합이면 그 규칙의 변형으로 본다.
 * 묶음 순서는 원래 순서(좋은 것 먼저)의 첫 등장 기준.
 */
export function groupHits(hits: AppraisedRule[]): HitFamily[] {
  const useKey = (h: AppraisedRule) => (h.rule.use ?? '').split(' · ')[0]!;
  const keys = new Map(hits.map((h) => [h, conditionKeys(h.rule)]));
  const roots = hits.filter(
    (h) => !hits.some((o) => o !== h && useKey(o) === useKey(h) && isSubset(keys.get(o)!, keys.get(h)!) && keys.get(o)!.size < keys.get(h)!.size),
  );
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
