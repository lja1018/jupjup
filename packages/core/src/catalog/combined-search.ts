import { squash } from '../i18n/text';
import { expandRules } from '../rules/expand';
import { GLOSSARY } from '../rules/glossary';
import type { Rule } from '../rules/rule';
import { ITEM_QUALITIES, ruleItems, searchRuleNames, termMatcher, type AliasMatch, type RuleMatch } from './alias-search';
import { appraise } from './appraise';
import type { Catalog } from './catalog';
import type { ItemQuality } from './possible';
import { isNamedItem, mergeSameName, pickItems, QUALITY_KEYWORDS, type KeywordQuery, type QuickGroup, type QuickResult } from './quick';
import { checkRule } from './satisfy';
import { type ItemSearchResult } from './type-labels';

/**
 * 조건과 아이템을 섞은 검색 ("쌍패 모너크", "콜블 6솟", "링 올레").
 * 띄어 쓴 낱말을 [옵션 은어·소켓 수 하나 이상] + [종류 또는 베이스 이름] 으로 나누고 (순서 무관), 그 아이템의 규칙 중 조건이 모두 맞는 것만 모은다.
 * 다른 검색으로 아무것도 못 찾은 검색어에만 쓴다 — quickAppraise() 가 마지막에 부른다.
 */

/** 나눌 낱말 수 상한 (긴 문장을 붙여 넣었을 때 모든 자리를 맞춰 보지 않게) */
const MAX_WORDS = 8;
/** 나눠 볼 붙여 쓴 낱말의 길이 상한 (글자) */
const MAX_GLUED = 16;

/** "4솟" · "4소켓" · "4 솟" */
const SOCKETS = /^([1-6])(?:솟|소켓)$/;

/** "4 솟" 처럼 숫자와 띄어 쓴 소켓 수를 한 낱말로 */
export const joinSocketWords = (text: string): string => text.replace(/(^|\s)([1-6])\s+(?=(?:솟|소켓)(?:\s|$))/g, '$1$2');

/** 알아들은 조건 묶음 */
export interface Conditions {
  /** 규칙이 요구하는 옵션 */
  matches: RuleMatch[];
  sockets?: number;
}

/** 조건일 수 있는 낱말 (아이템을 찾기 전에 빨리 거른다) */
export const isConditionWord = (w: string): boolean => SOCKETS.test(w) || GLOSSARY.some((g) => squash(g.term) === squash(w));

/** 띄어 쓴 두 낱말이 합쳐야 옵션 용어면 한 낱말로 ("막기 속도" → 막기속도). 따로도 뜻이 있는 낱말은 그대로 둔다 */
const joinTermWords = (words: string[]): string[] =>
  words.reduce<string[]>((out, w) => {
    const last = out.at(-1);
    if (last !== undefined && !(isConditionWord(last) && isConditionWord(w)) && isConditionWord(last + w)) return [...out.slice(0, -1), last + w];
    return [...out, w];
  }, []);

/** 붙여 쓴 소켓 수("버서커6솟")를 떼어 낸 낱말들 */
const splitSocketWords = (text: string): string[] => joinSocketWords(text.replace(/([1-6](?:솟|소켓))/g, ' $1 ')).split(/\s+/).filter(Boolean);

/** 붙여 쓴 낱말을 나누는 방법: 소켓 수("5솟")는 앞뒤를 떼고, 그다음 한 낱말을 두 조각으로 (조각은 두 글자부터) */
export function* gluedSplits(words: string[]): Generator<string[]> {
  const unglued = splitSocketWords(words.join(' '));
  const base = unglued.length !== words.length ? unglued : words;
  if (base !== words) yield base;
  if (base.length >= MAX_WORDS) return;
  for (let i = 0; i < base.length; i++) {
    const w = base[i]!;
    if (w.length < 4 || w.length > MAX_GLUED) continue;
    for (let cut = 2; cut <= w.length - 2; cut++) yield [...base.slice(0, i), w.slice(0, cut), w.slice(cut), ...base.slice(i + 1)];
  }
}

/** 낱말이 모두 옵션 은어·소켓 수일 때만. 소켓 수는 하나만. types = 함께 쓴 아이템 종류 */
export function parseConditions(catalog: Catalog, words: string[], types: string[]): Conditions | undefined {
  const out: Conditions = { matches: [] };
  for (const w of words) {
    const n = SOCKETS.exec(w)?.[1];
    if (n) {
      if (out.sockets !== undefined) return undefined;
      out.sockets = Number(n);
      continue;
    }
    const term = termMatcher(catalog, w, types.length ? types : undefined);
    if (!term) return undefined;
    out.matches.push(term);
  }
  return out;
}

/** 소켓 조건이 이 개수를 받아들이는지 ("2개 이상" 은 3·4 도 맞음) */
const socketsMatch = (r: Rule, n: number): boolean => !!r.sockets && n >= (r.sockets.min ?? 0) && n <= (r.sockets.max ?? Infinity);

/** 조건에 모두 맞는 규칙 (안 맞으면 빈 목록) */
const matchRule = (r: Rule, c: Conditions): Rule[] =>
  c.sockets !== undefined && !socketsMatch(r, c.sockets) ? [] : c.matches.reduce<Rule[]>((rs, m) => rs.flatMap(m), [r]);

const itemQuery = (item: ItemSearchResult, quality: ItemQuality) => ({ ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });

/** 묶음에서 조건이 맞는 규칙만. "2소켓 이상" 규칙은 이 아이템이 그 소켓 수까지 나올 때만 (매직 투구는 4소켓이 없다) */
export function narrow(catalog: Catalog, group: QuickGroup, c: Conditions): QuickGroup[] {
  const { sockets } = c;
  const feasible = (rule: Rule) =>
    sockets === undefined || checkRule(catalog, { ...rule, sockets: { min: sockets, max: sockets } }, itemQuery(group.item, group.quality)).ok;
  const hits = group.hits.filter((h) => matchRule(h.rule, c).length > 0 && feasible(h.rule));
  return hits.length ? [{ ...group, hits }] : [];
}

/** 이름으로 찾은 규칙 → 성립하는 것만 묶음으로 */
function toGroup(catalog: Catalog, a: AliasMatch): QuickGroup[] {
  const res = appraise(catalog, a.rules, itemQuery(a.item, a.quality));
  const hits = res.rules.filter((r) => r.check.ok);
  return hits.length ? [{ item: a.item, quality: a.quality, hits, ruleCount: res.rules.length, types: res.possible.types, alias: true }] : [];
}

/** 종류로 찾을 때: 규칙 대상마다 묶는다 ("3솟 갑옷" → 갑옷 · 대상 베이스). 줄임말 검색("올레 링")과 같은 방식 */
function inTypes(catalog: Catalog, rules: Rule[], types: string[], c: Conditions, quality?: ItemQuality): QuickGroup[] {
  const found = new Map<string, AliasMatch>();
  for (const rule of expandRules(rules).flatMap((r) => matchRule(r, c))) {
    const qualities = ITEM_QUALITIES.filter((q) => (!quality || q === quality) && (!rule.target.qualities || rule.target.qualities.includes(q)));
    for (const item of ruleItems(catalog, rule, types)) {
      for (const q of qualities) {
        const key = `${item.kind}:${item.code}:${q}`;
        const hit = found.get(key);
        if (hit) hit.rules.push(rule);
        else found.set(key, { item, quality: q, rules: [rule] });
      }
    }
  }
  const out: QuickGroup[] = [];
  for (const g of [...found.values()].flatMap((a) => toGroup(catalog, a)).flatMap((x) => narrow(catalog, x, c))) if (!mergeSameName(catalog, out, g)) out.push(g);
  return out;
}

const uniqueItems = (items: ItemSearchResult[]): ItemSearchResult[] => [...new Map(items.map((i) => [`${i.kind}:${i.code}`, i])).values()];

/**
 * 조건 + 아이템으로 나뉘면 결과, 안 나뉘면 undefined.
 * 나뉘었지만 맞는 규칙이 없으면 groups 가 비고 items = 알아들은 아이템, combined = 알아들은 조건 (안내 문구용).
 * searchItem = 아이템 이름만으로 찾는 원래 검색 (베이스는 그 결과에서 조건이 맞는 규칙만 남긴다)
 */
export function combinedSearch(catalog: Catalog, rules: Rule[], query: KeywordQuery, searchItem: (text: string) => QuickResult): QuickResult | undefined {
  return searchWords(catalog, rules, query, searchItem, joinSocketWords(query.text).split(/\s+/).filter(Boolean), false);
}

/**
 * 붙여 쓴 조건 + 아이템 ("쌍패모너크", "콜블6솟", "모너크쌍패"). 나눈 것이 띄어 쓴 것과 같은 결과를 낸다.
 * 아이템 이름·약어와 조건이 모두 정확히 맞을 때만 나눈다. 조건 낱말이 없는 나누기는 아이템을 찾기 전에 거른다 (입력마다 도는 코드)
 */
export function combinedGluedSearch(catalog: Catalog, rules: Rule[], query: KeywordQuery, searchItem: (text: string) => QuickResult): QuickResult | undefined {
  let understood: QuickResult | undefined;
  for (const words of gluedSplits(joinSocketWords(query.text).split(/\s+/).filter(Boolean))) {
    if (!words.some(isConditionWord)) continue;
    const found = searchWords(catalog, rules, query, searchItem, words, true);
    if (found?.groups.length) return found;
    understood ??= found;
  }
  return understood;
}

/**
 * 베이스 이름 일부 + 소켓 수 ("버서커 6솟", "더스크 4솟"). 이름은 두 글자부터, 소켓 수가 있을 때만 — 룬워드 + 베이스("슬픔 버서커")와 같은 방식.
 * 여러 베이스에 맞으면 조건에 맞는 규칙이 있는 것을 모두 보인다 (가장 많은 "플레이트 2솟" 이 13개 — 앞에서 자르면 아콘 플레이트가 빠진다). 맞는 규칙이 없다는 안내는 베이스가 하나로 정해질 때만
 */
export function partialBaseSearch(catalog: Catalog, query: KeywordQuery, searchItem: (text: string) => QuickResult): QuickResult | undefined {
  const words = splitSocketWords(query.text);
  if (words.length < 2 || words.length > MAX_WORDS || !words.some((w) => SOCKETS.test(w))) return undefined;
  let understood: QuickResult | undefined;
  for (let len = words.length - 1; len >= 1; len--) {
    for (let start = 0; start + len <= words.length; start++) {
      const name = words.slice(start, start + len).join(' ');
      const rest = joinTermWords([...words.slice(0, start), ...words.slice(start + len)]);
      if (squash(name).length < 2 || !rest.every(isConditionWord)) continue;
      const conditions = parseConditions(catalog, rest, []);
      if (conditions?.sockets === undefined) continue;
      const bases = pickItems(catalog, name, Infinity).filter((i) => i.kind === 'base');
      const found = bases
        .map((item) => {
          const { groups } = searchItem(query.quality ? `${QUALITY_KEYWORDS[query.quality][0]} ${item.label.ko}` : item.label.ko);
          return { item, groups: groups.filter((g) => g.item.kind === 'base' && g.item.code === item.code).flatMap((g) => narrow(catalog, g, conditions)) };
        })
        .filter((x) => x.groups.length);
      if (found.length) return { query, items: found.map((x) => x.item), groups: found.flatMap((x) => x.groups) };
      if (bases.length === 1) understood ??= { query, items: bases, groups: [], combined: { conditions: rest } };
    }
  }
  return understood;
}

/** 낱말을 [조건] + [아이템] 으로 나눠 찾는다. exact = 붙여 쓴 낱말을 나눈 것 (조건으로 못 읽는 말이 있으면 찾지 않는다) */
function searchWords(catalog: Catalog, rules: Rule[], query: KeywordQuery, searchItem: (text: string) => QuickResult, words: string[], exact: boolean): QuickResult | undefined {
  if (words.length < 2 || words.length > MAX_WORDS) return undefined;
  let understood: QuickResult | undefined;
  // 아이템 이름은 이어진 낱말. 긴 이름 먼저 ("콜로서스 블레이드 6솟")
  for (let len = words.length - 1; len >= 1; len--) {
    for (let start = 0; start + len <= words.length; start++) {
      const name = words.slice(start, start + len).join(' ');
      const rest = joinTermWords([...words.slice(0, start), ...words.slice(start + len)]);
      // 조건으로 못 읽는 말은 아이템을 뒤로 돌려 규칙 이름("마나 신발")으로만 찾는다
      if ((exact || start !== 0) && !rest.every(isConditionWord)) continue;
      const items = pickItems(catalog, name).filter((i) => isNamedItem(i, name));
      if (!items.length) continue;
      // 종류로 잡히면 그 종류의 베이스("액스" = 도끼 · 베이스 액스)는 따로 보지 않는다
      const typeItems = items.filter((i) => i.kind === 'type');
      const types = typeItems.map((i) => i.code);
      const conditions = parseConditions(catalog, rest, types);
      if (!conditions && (exact || start !== 0)) continue;

      let groups: QuickGroup[] = [];
      if (types.length && start === 0 && conditions?.sockets === undefined) {
        // 어순만 반대면 바로 쓴 검색어와 같은 결과 ("링 올레" = "올레 링"). 소켓 수는 이름으로 찾지 않는다 — 용도 문구의 "4솟 인내" 에 걸린다
        const text = [...rest, name].join(' ');
        const strong = searchRuleNames(catalog, rules, text, 'strong', query.quality);
        groups = (strong.length ? strong : searchRuleNames(catalog, rules, text, 'weak', query.quality)).flatMap((a) => toGroup(catalog, a));
      }
      if (!groups.length && conditions) {
        groups = types.length
          ? inTypes(catalog, rules, types, conditions, query.quality)
          : searchItem(query.quality ? `${QUALITY_KEYWORDS[query.quality][0]} ${name}` : name).groups.flatMap((g) => narrow(catalog, g, conditions));
      }
      if (groups.length) return { query, items: types.length ? uniqueItems(groups.map((g) => g.item)) : items, groups };
      if (conditions) understood ??= { query, items: types.length ? typeItems : items, groups: [], combined: { conditions: rest } };
    }
  }
  return understood;
}
