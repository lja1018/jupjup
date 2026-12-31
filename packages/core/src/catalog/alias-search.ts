import { includesChoseong } from '../i18n/search';
import { squash } from '../i18n/text';
import { expandRules } from '../rules/expand';
import { FCR } from '../rules/fcr';
import { GLOSSARY, type GlossaryTerm } from '../rules/glossary';
import type { Rule } from '../rules/rule';
import { SHORT_COMBOS } from '../rules/short-labels';
import { TERMS } from '../rules/terms';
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

/** 맞는 정도 (작을수록 정확): 이름 전체 → 단어 → 참고에 적힌 빌드 이름 → 일부 */
const EXACT = 0;
const WORD = 1;
const NOTE = 2;
const PARTIAL = 3;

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
  return all.includes(q) || includesChoseong(all, q) ? PARTIAL : undefined;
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

/** 직업 순번(CLASS_NAMES 의 키) → 게임 데이터의 직업 코드 (classCode·staffMods) */
export const CLASS_CODES = ['ama', 'sor', 'nec', 'pal', 'bar', 'dru', 'ass', 'war'];

/** 용도에 직업 이름만 적은 것 (써클릿의 '소서') → 직업 코드. 악술은 광패(fcr.json)에서 '워록' 이라 따로 */
const CLASS_USES = new Map([...FCR.classes.map((c): [string, string] => [c.short, CLASS_CODES[c.class]!]), ['악술', 'war']]);

/** 옵션 은어 전체 (띄어쓰기 없이). 검색마다 규칙 수만큼 다시 만들면 느려서 한 번만 */
const TERM_NAMES = new Set(GLOSSARY.map((g) => squash(g.term)));

/**
 * 용도가 직업 이름뿐인 규칙('PK 바바' 처럼 PK 만 붙은 것도 — 검색어에 PK 를 쓰지 않았을 때)이 더 맞는 결과를 가리는지. 그 아이템 이름을 쓰면("바바 써클릿") 가리지 않는다
 * - "바바 헬멧": 그 직업 전용 투구가 있다 (class-item.ts 가 찾는다)
 * - "악술": 같은 글자의 옵션 은어(악마 기술)가 있다
 */
function hidesBetter(catalog: Catalog, r: Rule, text: string, within?: string[]): boolean {
  const cls = r.use && CLASS_USES.get(/pk/i.test(text) ? r.use : r.use.replace(/^PK /, ''));
  if (!cls || within?.some((w) => r.target.types?.includes(w))) return false;
  return !!within?.some((w) => catalog.data.itemTypes.some((t) => t.classCode === cls && t.parents.includes(w))) || TERM_NAMES.has(squash(text));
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

/** 괄호 설명과 띄어쓰기를 뺀 참고 문구 ("3솟엔 주로 렘(Um) 작" → "3솟엔주로렘작") */
const plainNote = (note: string): string => squash(note.replace(/\([^)]*\)/g, ''));

/** 빌드·룬 작업 이름("질딘", "조폭넥", "렘작")이면 참고(note)에 그 이름이 적힌 규칙. 빌드 이름이 아닌 말로는 참고를 찾지 않는다 (사용자 2026-12-18) */
function buildNotes(text: string): ((r: Rule) => number | undefined) | undefined {
  const name = TERMS.builds.find((b) => squash(b) === squash(text));
  return name ? (r) => (r.note && (r.note.includes(name) || plainNote(r.note).includes(squash(name))) ? NOTE : undefined) : undefined;
}

/** 용도의 검색 별칭("신뢰마")이면 그 용도가 적힌 규칙. 화면의 용도에는 별칭이 보이지 않는다 (사용자 2026-12-25) */
function aliasedUses(text: string): ((r: Rule) => number | undefined) | undefined {
  const uses = Object.keys(TERMS.uses).filter((u) => TERMS.uses[u]!.some((a) => squash(a) === squash(text)));
  return uses.length ? (r) => (uses.some((u) => r.use?.split(DELIMITER).includes(u)) ? EXACT : undefined) : undefined;
}

/** 조건에 맞는 규칙들. 안 맞으면 빈 목록 — 보통은 그 규칙 하나이고, 기술 트리를 정하지 않은 규칙은 찾은 트리로 바꾼 것 */
export type RuleMatch = (r: Rule) => Rule[];

const ANY_TREE = 'item_addskill_tab';
const treeMemo = new WeakMap<Rule, Map<number, Rule>>();

/** 직업을 붙인 트리 이름 ("네크 소환"). 트리 번호는 직업마다 셋씩 */
function treeUse(catalog: Catalog, param: number): string | undefined {
  const cls = FCR.classes.find((c) => c.class === Math.floor(param / 3))?.short;
  const tree = catalog.data.skillTabs?.find((t) => t.param === param)?.name.ko.replace(/ 기술$/, '');
  return cls && tree && `${cls} ${tree}`;
}

/**
 * "기술 트리 아무거나 +1" 규칙(거대 부적)을 찾은 트리로 좁힌 것. 같은 규칙·트리면 같은 객체.
 * use = 은어 하나가 여러 직업의 트리를 가리킬 때 구분할 용도 ("네크 소환" · "드루 소환" — 게임의 트리 이름은 둘 다 "소환 기술")
 */
function withTree(rule: Rule, param: number, use?: string): Rule {
  let byParam = treeMemo.get(rule);
  if (!byParam) treeMemo.set(rule, (byParam = new Map()));
  let out = byParam.get(param);
  if (!out || out.use !== (use ?? rule.use)) {
    out = { ...rule, ...(use ? { use } : {}), id: `${rule.id}@tab${param}`, wanted: rule.wanted.map((w) => (w.stat === ANY_TREE && w.param === undefined ? { ...w, param } : w)) };
    byParam.set(param, out);
  }
  return out;
}

/** 규칙이 이 은어의 조건을 요구하는지 (맞추는 법은 GlossaryTerm 의 match·quality·sockets) */
export function requiresTerm(catalog: Catalog, r: Rule, g: GlossaryTerm): boolean {
  if (g.quality && !r.target.qualities?.includes(g.quality)) return false;
  if (g.sockets) {
    const { min, byType = {} } = g.sockets;
    const chain = (r.target.types ?? []).flatMap((t) => catalog.typeChain(t));
    const special = Object.entries(byType).find(([t]) => chain.includes(t))?.[1];
    return (r.sockets?.min ?? 0) >= (special ?? min);
  }
  if (g.match === 'sum') return r.wanted.some((w) => !!w.sumStats?.length && w.sumStats.every((s) => g.stats.some((x) => x.stat === s)));
  const wants = (s: GlossaryTerm['stats'][number]) => r.wanted.some((w) => w.stat === s.stat && !w.sumStats && (s.param === undefined || String(w.param) === String(s.param)) && (s.min === undefined || Math.max(w.min ?? 0, w.best ?? 0) >= s.min));
  return g.match === 'any' ? g.stats.some(wants) : g.stats.every(wants);
}

/**
 * 용어집의 옵션 은어가 가리키는 옵션을 규칙이 모두 요구하는지 ("지증속" → 증뎀 + 공속).
 * within = 함께 쓴 아이템 종류 ("함성참" 의 참). 종류를 썼을 때만 기술 트리를 정하지 않은 규칙도 그 트리로 찾고, 종류가 정해진 은어(types)를 쓴다
 */
export function termMatcher(catalog: Catalog, text: string, within?: string[]): RuleMatch | undefined {
  const q = squash(text);
  const terms = GLOSSARY.filter(
    (g) =>
      squash(g.term) === q &&
      g.stats.length > 0 &&
      (!g.types || !!within?.some((w) => g.types!.some((t) => catalog.typeChain(w).includes(t)))) &&
      // 띄어 쓴 용어(레지 부츠)는 아이템 이름이고 stats 는 대표 옵션뿐이라 그것만으로 찾으면 엉뚱한 규칙이 섞인다. 등급까지 적은 것(크루얼 퀴크니스)은 조건이 다 있다
      (!/\s/.test(g.term) || !!g.quality) &&
      // 맞추는 법을 적지 않은 셋 이상은 찾지 않는다 (올스탯). 모두 붙는 묶음은 combos 에 있는 것(올레)뿐
      (g.stats.length <= 2 || !!g.match || SHORT_COMBOS.some((c) => c.label === g.term)),
  );
  if (!terms.length) return undefined;
  return (r) => {
    if (terms.some((g) => requiresTerm(catalog, r, g))) return [r];
    if (!within || !r.wanted.some((w) => w.stat === ANY_TREE && w.param === undefined)) return [];
    const trees = terms.flatMap((g) => (g.stats.length === 1 && g.stats[0]!.stat === ANY_TREE && g.stats[0]!.param !== undefined ? [g.stats[0]!.param] : []));
    return [...new Set(trees)].map((t, _, all) => withTree(r, t, all.length > 1 ? treeUse(catalog, t) : undefined));
  };
}

/** 규칙 대상 → 화면에 보일 아이템. 베이스가 하나면 그 베이스, 아니면 종류. within = 이 종류(하위 포함)로 좁힘 */
export function ruleItems(catalog: Catalog, rule: Rule, within?: string[]): ItemSearchResult[] {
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
  // 원래 순서 (찾은 트리로 바꾼 규칙은 원래 규칙의 자리)
  const order = new Map<Rule, number>();
  const collect = (match: (r: Rule) => number | undefined, within?: string[], narrow: RuleMatch = (r) => [r]) => {
    for (const [i, rule] of all.flatMap((r, n) => narrow(r).map((x) => [n, x] as const))) {
      order.set(rule, i);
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
  const unhidden = (r: Rule, level: number | undefined, t: string, within?: string[]) => (level !== undefined && hidesBetter(catalog, r, t, within) ? undefined : level);
  if (strength === 'strong') {
    for (const [t, within] of [[text, undefined], ...splits.map((s) => [s.head, s.types] as const)] as const) {
      const uses = byUse(t, WORD);
      collect((r) => unhidden(r, uses(r), t, within), within);
      const notes = buildNotes(t);
      if (notes) collect(notes, within);
      const aliased = aliasedUses(t);
      if (aliased) collect(aliased, within);
    }
  } else {
    const uses = byUse(text, PARTIAL);
    collect((r) => unhidden(r, uses(r), text));
    if (!found.size) {
      for (const [t, within] of [[text, undefined], ...splits.map((s) => [s.head, s.types] as const)] as const) {
        const term = termMatcher(catalog, t, within);
        if (term) collect(() => WORD, within, term);
      }
    }
  }
  // 이름이 맞은 규칙은 원래 순서대로 (splits 로 나중에 더해진 것 포함)
  return [...found.values()]
    .sort((a, b) => a.level - b.level)
    .map(({ item, quality: q, rules: rs }) => ({ item, quality: q, rules: rs.sort((a, b) => order.get(a)! - order.get(b)!) }));
}
