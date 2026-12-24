import type { RunewordRecord } from '@jupjup/data';
import { includesChoseong } from '../i18n/search';
import { squash } from '../i18n/text';
import type { Rule } from '../rules/rule';
import { appraise } from './appraise';
import type { Catalog } from './catalog';
import type { ItemQuality } from './possible';
import { isConditionWord, joinSocketWords, narrow, parseConditions } from './combined-search';
import { isNamedItem, pickItems, type KeywordQuery, type QuickGroup, type QuickResult } from './quick';
import { isRunewordName, runewordAliases, runewordMisfit, runewordUsePattern, searchRunewords, startsRunewordName, type RunewordMisfit } from './runewords';
import type { ItemSearchResult } from './type-labels';

/**
 * 룬워드 + 베이스 검색 ("수수 아칸", "콜블 죽숨", "ㅅㅅㄲㄲ 아칸"). 띄어 쓴 낱말을 [룬워드] + [베이스·종류] 로 나눈다 (순서 무관).
 * 그 베이스의 규칙 중 용도(use)에 룬워드 이름이 있는 것만 모은다. 만들 수 없는 조합이면 이유를 돌려준다.
 * 다른 검색으로 아무것도 못 찾은 검색어에만 쓴다 — quickAppraise() 가 부른다.
 */
export interface RunewordBase {
  /** 알아들은 룬워드 (만들 수 없으면 miss 의 룬워드 하나) */
  runewords: RunewordRecord[];
  /** 만들 수 없는 조합 */
  miss?: RunewordMiss;
}

export interface RunewordMiss {
  runeword: RunewordRecord;
  item: ItemSearchResult;
  /** quality = 노멀·상급이 아닌 등급을 씀 */
  reason: RunewordMisfit | { kind: 'quality' };
}

/** 나눌 낱말 수 상한 (combined-search.ts 와 같은 이유) */
const MAX_WORDS = 8;
/** 나눠 볼 붙여 쓴 낱말의 길이 상한 (글자) */
const MAX_GLUED = 16;
/** 이름 일부만 맞은 베이스를 보여 줄 개수 (pickItems 의 기본값과 같음) */
const MAX_PARTIAL = 6;
/** 종류와 함께 찾아볼 룬워드 수 (초성이 여럿에 맞을 때 — 하나마다 규칙 이름을 다시 찾는다) */
const MAX_TYPE_RUNEWORDS = 3;

const RUNEWORD_QUALITIES: ItemQuality[] = ['normal', 'superior'];

/** 이름·약어 전체 또는 정식 이름의 앞부분(두 글자부터). 초성은 이름·약어의 앞부분. 정확히 맞으면 searchRunewords() 가 그것만 준다 */
function findRunewords(catalog: Catalog, name: string): RunewordRecord[] {
  const q = squash(name);
  const startsChoseong = (r: RunewordRecord) => q.length >= 2 && [r.name.ko, ...runewordAliases(r)].some((n) => includesChoseong(squash(n).slice(0, q.length), q));
  return searchRunewords(catalog, name).filter((r) => isRunewordName(r, name) || startsRunewordName(r, name) || startsChoseong(r));
}

/** 이 베이스(종류면 그 종류의 베이스 하나라도)에 만들 수 없는 이유. 만들 수 있으면 undefined */
function itemMisfit(catalog: Catalog, rw: RunewordRecord, item: ItemSearchResult): RunewordMisfit | undefined {
  const bases = item.kind === 'base' ? [catalog.base(item.code)!] : catalog.data.bases.filter((b) => b.spawnable && !b.quest && catalog.baseTypes(b).has(item.code));
  let nearest: RunewordMisfit = { kind: 'type' };
  for (const b of bases) {
    const misfit = runewordMisfit(catalog, rw, b);
    if (!misfit) return undefined;
    if (misfit.kind === 'sockets' && (nearest.kind === 'type' || misfit.max > nearest.max)) nearest = misfit;
  }
  return nearest;
}

/**
 * 룬워드 + 베이스로 나뉘면 결과, 안 나뉘면 undefined.
 * searchItem = 원래 검색. 종류는 "수수께끼 갑옷" 으로 바꿔 찾아 바로 쓴 검색어와 같은 결과를 낸다.
 * 띄어 쓴 대로 못 찾았으면 붙여 쓴 낱말을 나눠 본다 ("수수아칸", "콜블5솟슬픔") — 이때는 아이템 이름·약어가 정확히 맞고, 룬워드는 이름·약어 전체나 정식 이름의 앞부분일 때만 (초성 X)
 */
export function searchRunewordBase(catalog: Catalog, rules: Rule[], query: KeywordQuery, searchItem: (text: string) => QuickResult): QuickResult | undefined {
  const words = joinSocketWords(query.text).split(/\s+/).filter(Boolean);
  const spaced = searchWords(catalog, rules, query, searchItem, words, false);
  if (spaced?.groups.some((g) => g.hits.length)) return spaced;
  for (const glued of gluedSplits(words)) {
    const found = searchWords(catalog, rules, query, searchItem, glued, true);
    // 띄어 쓴 대로 알아들은 것(규칙 없음·만들 수 없음)이 있으면 나눈 쪽은 규칙이 있을 때만
    if (found && (!spaced || found.groups.some((g) => g.hits.length))) return found;
  }
  return spaced;
}

/** 붙여 쓴 낱말을 나누는 방법: 소켓 수("5솟")는 앞뒤를 떼고, 그다음 한 낱말을 두 조각으로 (조각은 두 글자부터) */
function* gluedSplits(words: string[]): Generator<string[]> {
  const unglued = joinSocketWords(words.join(' ').replace(/([1-6](?:솟|소켓))/g, ' $1 ')).split(/\s+/).filter(Boolean);
  const base = unglued.length !== words.length ? unglued : words;
  if (base !== words) yield base;
  if (base.length >= MAX_WORDS) return;
  for (let i = 0; i < base.length; i++) {
    const w = base[i]!;
    if (w.length < 4 || w.length > MAX_GLUED) continue;
    for (let cut = 2; cut <= w.length - 2; cut++) yield [...base.slice(0, i), w.slice(0, cut), w.slice(cut), ...base.slice(i + 1)];
  }
}

/** 낱말을 [룬워드] + [아이템] (+ 조건) 으로 나눠 찾는다. exact = 붙여 쓴 낱말을 나눈 것 (searchRunewordBase 의 조건) */
function searchWords(catalog: Catalog, rules: Rule[], query: KeywordQuery, searchItem: (text: string) => QuickResult, words: string[], exact: boolean): QuickResult | undefined {
  if (words.length < 2 || words.length > MAX_WORDS) return undefined;
  const qualities = RUNEWORD_QUALITIES.filter((q) => !query.quality || q === query.quality);
  const plain = splitWords(catalog, rules, query, searchItem, qualities, words, [], exact);
  if (plain?.groups.length) return plain;
  // 그대로 못 나누면 조건(소켓 수·옵션 은어)을 어디에 썼든 떼어 본다 ("콜블 5솟 슬픔", "5솟 슬픔 콜블")
  const conditionWords = words.filter(isConditionWord);
  const rest = words.filter((w) => !isConditionWord(w));
  const withConditions = conditionWords.length && rest.length >= 2 ? splitWords(catalog, rules, query, searchItem, qualities, rest, conditionWords, exact) : undefined;
  return withConditions?.groups.length ? withConditions : (plain ?? withConditions);
}

function splitWords(
  catalog: Catalog,
  rules: Rule[],
  query: KeywordQuery,
  searchItem: (text: string) => QuickResult,
  qualities: ItemQuality[],
  words: string[],
  conditionWords: string[],
  exact: boolean,
): QuickResult | undefined {
  let missed: QuickResult | undefined;
  for (const [name, itemText] of splits(words)) {
    const runewords = findRunewords(catalog, name).filter((r) => !exact || isRunewordName(r, name) || startsRunewordName(r, name));
    if (!runewords.length) continue;
    const found = searchSplit(catalog, rules, query, searchItem, qualities, runewords, itemText, exact);
    if (!found) continue;
    if (!conditionWords.length) {
      if (found.groups.length) return found;
      missed ??= found;
      continue;
    }
    // 조건은 룬워드 규칙을 찾은 뒤에 거른다. 하나도 안 맞으면 '조건에 맞는 규칙 없음' (룬워드 이름도 조건으로 알린다)
    const conditions = parseConditions(catalog, conditionWords, found.items.filter((i) => i.kind === 'type').map((i) => i.code));
    if (!conditions || !found.groups.some((g) => g.hits.length)) continue;
    const groups = found.groups.flatMap((g) => narrow(catalog, g, conditions));
    if (groups.length) return { ...found, items: found.items.filter((i) => groups.some((g) => g.item.kind === i.kind && g.item.code === i.code)), groups };
    missed ??= { query, items: found.items, groups: [], combined: { conditions: [name, ...conditionWords] } };
  }
  return missed;
}

/** 룬워드 + 아이템 이름 하나로 찾기. 규칙이 있으면 groups, 만들 수는 있지만 규칙이 없으면 빈 묶음, 만들 수 없으면 miss. 아이템을 못 찾으면 undefined */
function searchSplit(
  catalog: Catalog,
  rules: Rule[],
  query: KeywordQuery,
  searchItem: (text: string) => QuickResult,
  qualities: ItemQuality[],
  runewords: RunewordRecord[],
  itemText: string,
  exact: boolean,
): QuickResult | undefined {
  const picked = pickItems(catalog, itemText, Infinity);
  const named = picked.filter((i) => isNamedItem(i, itemText));
  // 일부만 맞은 이름은 베이스만, 두 글자부터
  const items = named.length ? named : !exact && squash(itemText).length >= 2 ? picked.filter((i) => i.kind === 'base') : [];
  if (!items.length) return undefined;
  // 규칙이 없거나 만들 수 없다는 안내는 룬워드와 아이템이 하나로 정해질 때만
  const only = runewords.length === 1 && (named.length > 0 || items.length === 1) ? runewords[0]! : undefined;

  const groups: QuickGroup[] = [];
  const used = new Set<RunewordRecord>();
  const add = (g: QuickGroup) => {
    const i = groups.findIndex((o) => o.item.kind === g.item.kind && o.item.code === g.item.code && o.quality === g.quality);
    if (i < 0) groups.push(g);
    else groups[i] = { ...groups[i]!, hits: [...new Set([...groups[i]!.hits, ...g.hits])] };
  };
  const addBase = (item: ItemSearchResult, r: RunewordRecord) => {
    const pattern = runewordUsePattern(r);
    for (const quality of qualities) {
      const res = appraise(catalog, rules, { baseCode: item.code, quality });
      const hits = res.rules.filter(({ rule, check }) => check.ok && !!rule.use && pattern.test(rule.use));
      if (!hits.length) continue;
      add({ item, quality, hits, ruleCount: res.rules.length, types: res.possible.types });
      used.add(r);
    }
  };
  const buildable = qualities.length ? items.map((item) => ({ item, runewords: runewords.filter((r) => !itemMisfit(catalog, r, item)) })).filter((x) => x.runewords.length) : [];
  for (const { item, runewords: fits } of buildable) {
    if (item.kind === 'base') {
      for (const r of fits) addBase(item, r);
      continue;
    }
    for (const r of fits.slice(0, MAX_TYPE_RUNEWORDS)) {
      const found = searchItem(`${r.name.ko} ${item.label.ko || item.label.en}`).groups.filter((g) => g.alias && qualities.includes(g.quality));
      found.forEach(add);
      if (found.length) used.add(r);
    }
  }
  if (groups.length) {
    const all = [...new Map(groups.map((g) => [`${g.item.kind}:${g.item.code}`, g.item])).values()];
    const shown = named.length ? all : all.slice(0, MAX_PARTIAL);
    return { query, items: shown, groups: groups.filter((g) => shown.some((i) => i.kind === g.item.kind && i.code === g.item.code)), runewordBase: { runewords: runewords.filter((r) => used.has(r)) } };
  }
  if (!only) return undefined;
  // 만들 수는 있지만 그 룬워드로 적어 둔 규칙이 없음 → 빈 묶음
  if (buildable.length) {
    const empty = buildable.map(({ item }): QuickGroup => {
      const quality = qualities[0]!;
      const res = appraise(catalog, rules, { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });
      return { item, quality, hits: [], ruleCount: res.rules.length, types: res.possible.types };
    });
    return { query, items: buildable.map((x) => x.item), groups: empty, runewordBase: { runewords: [only] } };
  }
  const item = items[0]!;
  const reason = qualities.length ? itemMisfit(catalog, only, item)! : { kind: 'quality' as const };
  return { query, items: [item], groups: [], runewordBase: { runewords: [only], miss: { runeword: only, item, reason } } };
}

/** [룬워드, 아이템] 으로 나누는 방법. 긴 룬워드 이름 먼저, 같은 길이면 쓴 순서 먼저 */
function* splits(words: string[]): Generator<[string, string]> {
  const join = (w: string[]) => w.join(' ');
  for (let n = words.length - 1; n > 0; n--) {
    yield [join(words.slice(0, n)), join(words.slice(n))];
    yield [join(words.slice(-n)), join(words.slice(0, -n))];
  }
}
