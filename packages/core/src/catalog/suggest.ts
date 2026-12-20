import { squash } from '../i18n/text';
import { fromEnglishKeys, toJamo, typoDistance } from '../i18n/typo';
import { expandRules } from '../rules/expand';
import type { Rule } from '../rules/rule';
import { searchAppraise, stripPunctuation } from './appraise-search';
import type { Catalog } from './catalog';
import { CRAFT_FAMILIES, CRAFT_FAMILY_NAMES } from './crafts';
import { ETHEREAL_KEYWORDS, parseKeywords, QUALITY_KEYWORDS } from './quick';
import { runeName, runewordAliases } from './runewords';
import { baseAliases, TYPE_ALIASES, TYPE_LABELS_KO, typeLabel } from './type-labels';
import { sunderCharms } from './sunder-charms';
import { uniqueAliases } from './unique-search';

/**
 * 검색 결과가 없을 때 비슷한 이름 제안 ("모나크" · "ahsjzm" → 모너크).
 * 제안만 한다 — 고르기 전에는 그 아이템의 결과를 보여 주지 않는다. 제안한 검색어는 반드시 결과가 있다.
 */

/** 한 번에 보여 줄 제안 수 */
export const MAX_SUGGESTIONS = 3;
/** 결과가 있는지 확인해 볼 이름 수 (입력마다 실행되므로 제한) */
const MAX_CHECKS = 6;
/** 낱자 다섯에 하나까지 틀린 것만. 긴 이름도 둘까지 */
const limitFor = (length: number): number => Math.min(length * 0.2, 2);
/** 이름을 쓰다 만 검색어는 이만큼 길 때만 (짧으면 아무 이름의 앞부분에나 가깝다) */
const PREFIX_MIN = 7;
/** 가장 가까운 이름보다 이만큼 더 먼 것까지 */
const SPREAD = 0.5;

/** 숫자만 ("4솟 인내" → "4") */
const digits = (key: string): string => key.replace(/\D/g, '');

interface Candidate {
  text: string;
  key: string;
  jamo: string;
}

const named = (texts: Iterable<string>): Candidate[] => {
  const byKey = new Map<string, Candidate>();
  for (const raw of texts) {
    const text = raw.replace(/[\s\u00a0]+/g, ' ').trim();
    const key = squash(text);
    if (key && !byKey.has(key)) byKey.set(key, { text, key, jamo: toJamo(key) });
  }
  return [...byKey.values()];
};

const gameNamesMemo = new WeakMap<Catalog, Candidate[]>();
const ruleNamesMemo = new WeakMap<Rule[], Candidate[]>();

/** 검색되는 이름 (정식 이름 먼저, 별칭은 뒤) */
function gameNames(catalog: Catalog): Candidate[] {
  let out = gameNamesMemo.get(catalog);
  if (out) return out;
  const names: string[] = [];
  const aliases: string[] = [];
  // searchItems() 가 찾는 것만 (물약·화살처럼 접사가 붙지 않는 종류는 빼고)
  const affixable = (code: string) => catalog.itemType(code)?.alwaysNormal === false;
  for (const code of Object.keys(TYPE_LABELS_KO).filter(affixable)) {
    const label = typeLabel(catalog, code);
    names.push(label.ko, label.en);
    aliases.push(...(TYPE_ALIASES[code] ?? []));
  }
  for (const b of catalog.data.bases) {
    if (!b.spawnable || b.quest || !affixable(b.type)) continue;
    names.push(b.name.ko, b.name.en);
    aliases.push(...baseAliases(b.code, b.name).filter((a) => a !== b.code));
  }
  for (const r of catalog.data.runes ?? []) {
    const name = runeName(catalog, r.code);
    names.push(name.ko, name.en);
  }
  for (const r of catalog.data.runewords ?? []) {
    names.push(r.name.ko, r.name.en);
    aliases.push(...runewordAliases(r));
  }
  for (const u of catalog.data.uniques ?? []) {
    if (!u.spawnable) continue;
    names.push(u.name.ko, u.name.en, ...(u.setName ? [u.setName.ko, u.setName.en] : []));
    aliases.push(...uniqueAliases(u));
  }
  for (const c of sunderCharms(catalog)) {
    names.push(c.renewed.name.ko, c.renewed.name.en);
    aliases.push('파괴참', ...c.aliases);
  }
  const parts = ['helm', 'tors', 'shld', 'glov', 'belt', 'boot', 'amul', 'ring', 'weap'].flatMap((c) => [TYPE_LABELS_KO[c]!, ...(TYPE_ALIASES[c] ?? [])]);
  for (const f of CRAFT_FAMILIES) {
    const { ko, en } = CRAFT_FAMILY_NAMES[f];
    names.push(ko, en);
    aliases.push(...parts.filter((p) => /[가-힣]/.test(p)).map((p) => `${ko} ${p}`));
  }
  gameNamesMemo.set(catalog, (out = named([...names, ...aliases])));
  return out;
}

/** 규칙 용도에 적힌 이름 ("상악 벨트") */
function ruleNames(rules: Rule[]): Candidate[] {
  let out = ruleNamesMemo.get(rules);
  if (!out) ruleNamesMemo.set(rules, (out = named(expandRules(rules).flatMap((r) => r.use?.split(/\s*[·/]\s*/) ?? []))));
  return out;
}

/** 가까운 이름 (가까운 것 먼저, 같으면 정식 이름 먼저) */
function closeNames(catalog: Catalog, rules: Rule[], text: string): string[] {
  const key = squash(text);
  const query = toJamo(key);
  const number = digits(key);
  const limit = limitFor(query.length);
  if (limit < 0.5) return [];
  const byPrefix = query.length >= PREFIX_MIN;
  const found = new Map<string, { text: string; distance: number }>();
  for (const c of [...gameNames(catalog), ...ruleNames(rules)]) {
    // 길이 차이만으로 넘는 것은 비교하지 않는다 (글자 하나의 최소 비용 0.5)
    const extra = c.jamo.length - query.length;
    if (-extra * 0.5 > limit || (!byPrefix && extra * 0.5 > limit)) continue;
    // 숫자는 오타로 보지 않는다 — 빼거나 바꾸면 다른 뜻이다 ("2소서" 는 소서가 아니라 2스킬 소서)
    if (number && !digits(c.key).startsWith(number)) continue;
    const d = typoDistance(query, c.jamo, limit);
    // 앞부분만 맞은 이름은 전체가 맞은 것 뒤로
    const distance = Math.min(d.full <= limit ? d.full : Infinity, byPrefix && d.prefix <= limit ? d.prefix + SPREAD : Infinity);
    if (distance < Infinity && !found.has(c.key)) found.set(c.key, { text: c.text, distance });
  }
  const sorted = [...found.values()].sort((a, b) => a.distance - b.distance);
  return sorted.filter((x) => x.distance <= sorted[0]!.distance + SPREAD).map((x) => x.text);
}

/** 결과가 없는 검색어 → 대신 찾아볼 검색어 (가까운 것 먼저, 최대 MAX_SUGGESTIONS 개). 등급·에테 단어는 앞에 남긴다 */
export function suggestQueries(catalog: Catalog, rules: Rule[], input: string): string[] {
  const clean = stripPunctuation(input);
  const finds = (q: string) => {
    const { notFound, quick } = searchAppraise(catalog, rules, q);
    return !notFound && !quick.combined && !quick.runewordBase?.miss; // 알아듣기만 하고 결과가 없는 것(맞는 규칙 없음·만들 수 없는 룬워드)은 제안하지 않는다
  };
  const converted = fromEnglishKeys(clean);
  if (converted && finds(converted)) return [converted];

  const typo = (source: string): string[] => {
    const { quality, ethereal, text } = parseKeywords(source);
    const words = [...(quality ? [QUALITY_KEYWORDS[quality][0]!] : []), ...(ethereal ? [ETHEREAL_KEYWORDS[1]!] : [])];
    const out: string[] = [];
    for (const name of closeNames(catalog, rules, text).slice(0, MAX_CHECKS)) {
      // 등급이 없는 이름(룬워드 등)은 등급을 붙이면 못 찾으므로 이름만
      const q = [[...words, name].join(' '), name].find(finds);
      if (q && !out.includes(q)) out.push(q);
      if (out.length === MAX_SUGGESTIONS) break;
    }
    return out;
  };
  const direct = typo(clean);
  return direct.length || !converted ? direct : typo(converted);
}
