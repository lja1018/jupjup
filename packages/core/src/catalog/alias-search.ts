import { toChoseong } from '../i18n/search';
import { squash } from '../i18n/text';
import { expandRules } from '../rules/expand';
import { GLOSSARY } from '../rules/glossary';
import type { Rule } from '../rules/rule';
import { SHORT_COMBOS } from '../rules/short-labels';
import type { Catalog } from './catalog';
import type { ItemQuality } from './possible';
import { isRunewordName, runewordAliases, runewordBaseRules } from './runewords';
import { TYPE_ALIASES, TYPE_LABELS_KO, typeLabel, type ItemSearchResult } from './type-labels';

/**
 * 줄임말 검색 ("상악벨트", "강타장", "넉백장"): 규칙의 용도(use)·용어집에 적힌 이름 → 그 규칙과 대상 아이템.
 * 이름을 따로 등록하지 않고 규칙 use 를 그대로 찾으므로, 규칙에 이름을 적으면 바로 검색된다.
 */

/** 감정하는 등급 전체 (표시 순서) */
export const ITEM_QUALITIES: ItemQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior', 'set', 'unique'];

/** 줄임말로 찾은 아이템 × 등급 하나와 그 이름에 맞는 규칙들 (펼친 조합) */
export interface AliasMatch {
  item: ItemSearchResult;
  quality: ItemQuality;
  rules: Rule[];
}

/** 맞는 정도 (작을수록 정확): 이름 전체 → 단어 → 일부 */
const EXACT = 0;
const WORD = 1;
const PARTIAL = 2;

const DELIMITER = /\s*[·/]\s*/;

/** 검색어가 용도 문구의 이름과 얼마나 맞는지. "마쟁 신발 · 마나 신발" 은 이름 두 개 */
function useMatch(use: string, text: string): number | undefined {
  const q = squash(text);
  if (!q) return undefined;
  if (squash(use) === q || use.split(DELIMITER).some((n) => squash(n) === q)) return EXACT;
  const words = use.split(/[\s·/]+/).filter(Boolean).map(squash);
  // 단어 첫머리부터 이어서 맞으면 ("상악" → 상악 벨트, "극뎀방패" → 사냥 독넥 극뎀 방패). 한 글자는 단어 전체만 ("삥" → 삥 벨트)
  const fromWord = (t: string) => words.some((w, i) => w === t || (t.length >= 2 && words.slice(i).join('').startsWith(t)));
  // 띄어 쓴 검색어는 순서·구분 기호가 달라도 단어가 모두 있으면 ("네크 광패아뮬" → 광패아뮬 · 네크)
  if (fromWord(q) || text.split(/\s+/).filter(Boolean).every((t) => fromWord(squash(t)))) return WORD;
  if (q.length < 2) return undefined;
  const all = words.join('');
  return all.includes(q) || (/^[ㄱ-ㅎ]+$/.test(q) && toChoseong(all).includes(q)) ? PARTIAL : undefined;
}

/**
 * 검색어가 룬워드 이름·약어면 그 룬워드의 뼈대 규칙 용도(use) → 맞는 정도.
 * use 에는 정식 이름(영혼)이나 은어(무공) 중 하나만 적혀 있어서, 같은 룬워드의 다른 이름(스피릿·무한)으로도 찾게 한다
 */
function runewordUses(catalog: Catalog, rules: Rule[], text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const rw of (catalog.data.runewords ?? []).filter((r) => isRunewordName(r, text))) {
    const names = [rw.name.ko, ...runewordAliases(rw)];
    for (const use of new Set(runewordBaseRules(rw, rules).map((r) => r.use!))) {
      out.set(use, Math.min(out.get(use) ?? WORD, ...names.map((n) => useMatch(use, n) ?? WORD)));
    }
  }
  return out;
}

/** 검색어 끝의 아이템 종류 이름을 뗀다 ("상악 클러" → 상악 + 클로, "강타장갑" → 강타 + 장갑) */
function splitType(catalog: Catalog, text: string): { head: string; types: string[] }[] {
  const q = squash(text);
  const out = new Map<string, string[]>();
  for (const code of Object.keys(TYPE_LABELS_KO)) {
    const label = typeLabel(catalog, code);
    for (const name of new Set([label.ko, label.en, ...(TYPE_ALIASES[code] ?? [])].map(squash))) {
      if (!name || !q.endsWith(name) || q.length === name.length) continue;
      const head = q.slice(0, -name.length);
      out.set(head, [...(out.get(head) ?? []), code]);
    }
  }
  return [...out].map(([head, types]) => ({ head, types }));
}

/** 용어집의 옵션 은어가 가리키는 옵션을 규칙이 모두 요구하는지 ("지증속" → 증뎀 + 공속) */
function termMatcher(text: string): ((r: Rule) => boolean) | undefined {
  const q = squash(text);
  const terms = GLOSSARY.filter(
    (g) =>
      squash(g.term) === q &&
      g.stats.length > 0 &&
      // 띄어 쓴 용어(크루얼 퀴크니스)는 아이템 이름이고 stats 는 대표 옵션뿐이라 그것만으로 찾으면 엉뚱한 규칙이 섞인다
      !/\s/.test(g.term) &&
      // 셋 이상은 "이 중 하나"(단일저항)·합계(레지합)라는 뜻. 모두 붙는 묶음은 combos 에 있는 것(올레)뿐
      (g.stats.length <= 2 || SHORT_COMBOS.some((c) => c.label === g.term)),
  );
  if (!terms.length) return undefined;
  return (r) =>
    terms.some((g) => g.stats.every((s) => r.wanted.some((w) => w.stat === s.stat && !w.sumStats && (s.param === undefined || String(w.param) === String(s.param)))));
}

/** 규칙 대상 → 화면에 보일 아이템. 베이스가 하나면 그 베이스, 아니면 종류. within = 이 종류(하위 포함)로 좁힘 */
function ruleItems(catalog: Catalog, rule: Rule, within?: string[]): ItemSearchResult[] {
  const { bases, types = [] } = rule.target;
  const only = bases?.length === 1 ? catalog.base(bases[0]!) : undefined;
  if (only) {
    if (within && !within.some((t) => catalog.baseTypes(only).has(t))) return [];
    return [{ kind: 'base', code: only.code, label: only.name, typeCode: only.type }];
  }
  const codes = !within
    ? types
    : types.flatMap((t) => (within.some((w) => catalog.typeChain(t).includes(w)) ? [t] : within.filter((w) => catalog.typeChain(w).includes(t))));
  // 한글 이름이 없는 종류(일반 방패·근접 무기)는 이름이 있는 상위 종류로 부른다 (방패·무기)
  const named = (code: string) => typeLabel(catalog, catalog.typeChain(code).find((c) => TYPE_LABELS_KO[c]) ?? code);
  return [...new Set(codes)].map((code) => ({ kind: 'type', code, label: named(code) }));
}

/**
 * 줄임말 → 아이템 × 등급별 규칙 (정확한 이름 먼저).
 * - strong: 이름 전체·단어가 맞거나, 뒤에 붙은 종류 이름을 떼면 맞는 것. 다른 검색 결과와 함께 보여도 되는 정도
 * - weak: 이름 일부·초성, 그것도 없으면 용어집의 옵션 은어. 다른 결과가 하나도 없을 때만 쓴다
 */
export function searchRuleNames(catalog: Catalog, rules: Rule[], text: string, strength: 'strong' | 'weak', quality?: ItemQuality): AliasMatch[] {
  const all = expandRules(rules).filter((r) => !quality || !r.target.qualities || r.target.qualities.includes(quality));
  const splits = splitType(catalog, text);
  const found = new Map<string, AliasMatch & { level: number }>();
  const collect = (match: (r: Rule) => number | undefined, within?: string[]) => {
    for (const rule of all) {
      const level = match(rule);
      if (level === undefined) continue;
      for (const item of ruleItems(catalog, rule, within)) {
        for (const q of quality ? [quality] : ITEM_QUALITIES.filter((x) => !rule.target.qualities || rule.target.qualities.includes(x))) {
          const key = `${item.kind}:${item.code}:${q}`;
          const hit = found.get(key);
          if (!hit) found.set(key, { item, quality: q, rules: [rule], level });
          else {
            if (!hit.rules.includes(rule)) hit.rules.push(rule);
            hit.level = Math.min(hit.level, level);
          }
        }
      }
    }
  };
  const byUse = (t: string, max: number) => {
    const cache = new Map<string, number | undefined>(runewordUses(catalog, all, t));
    return (r: Rule) => {
      if (!r.use) return undefined;
      if (!cache.has(r.use)) cache.set(r.use, useMatch(r.use, t));
      const level = cache.get(r.use);
      return level !== undefined && level <= max ? level : undefined;
    };
  };
  if (strength === 'strong') {
    collect(byUse(text, WORD));
    for (const s of splits) collect(byUse(s.head, WORD), s.types);
  } else {
    collect(byUse(text, PARTIAL));
    if (!found.size) {
      for (const [t, within] of [[text, undefined], ...splits.map((s) => [s.head, s.types] as const)] as const) {
        const term = termMatcher(t);
        if (term) collect((r) => (term(r) ? WORD : undefined), within);
      }
    }
  }
  // 이름이 맞은 규칙은 원래 순서대로 (splits 로 나중에 더해진 것 포함)
  const order = new Map(all.map((r, i) => [r, i]));
  return [...found.values()]
    .sort((a, b) => a.level - b.level)
    .map(({ item, quality: q, rules: rs }) => ({ item, quality: q, rules: rs.sort((a, b) => order.get(a)! - order.get(b)!) }));
}
