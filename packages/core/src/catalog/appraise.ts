import { expandRules, originId } from '../rules/expand';
import type { ModCondition, Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { possibleAffixes, type PossibleAffixesResult, type PossibleAffixQuery } from './possible';
import { checkRuleWith, conditionSources, effectiveConditions, targetMiss, type RuleCheck } from './satisfy';

/** 감정 입력 = "어떤 아이템인가" (UI 가 아닌 데이터) */
export type AppraiseQuery = PossibleAffixQuery;

export interface AppraisedRule {
  rule: Rule;
  check: RuleCheck;
}

export interface AppraiseResult {
  possible: PossibleAffixesResult;
  /** 이 아이템(타입·부위·등급)에 해당하는 규칙과 성립 여부 (성립 가능한 것 먼저, 등급순) */
  rules: AppraisedRule[];
  /** 성립 가능한 규칙의 조건을 채울 수 있는 접사 id → 관련 규칙 id */
  valuableAffixes: Map<string, string[]>;
  /** 성립 가능한 규칙의 조건을 채울 수 있는 스태프 모드 스킬 id → 관련 규칙 id */
  valuableSkills: Map<number, string[]>;
}

/** 규칙 대상이 이 아이템에 해당하는가 */
export function ruleApplies(catalog: Catalog, rule: Rule, types: string[], quality: string, query?: AppraiseQuery): boolean {
  const t = rule.target;
  if (t.excludeTypes?.some((x) => types.includes(x))) return false;
  if (t.qualities && !t.qualities.includes(quality as never)) return false;
  if (t.types && !t.types.some((x) => types.includes(x))) return false;
  if (t.slots) {
    const slot = catalog.slotOf(types);
    if (!slot || !t.slots.includes(slot)) return false;
  }
  // 베이스마다 따져 보는 검사라 가장 무겁다 — 값싼 검사를 모두 통과한 규칙만
  if (query && targetMiss(catalog, t, query)) return false;
  return true;
}

const TIER_ORDER = { S: 0, A: 1, B: 2 } as const;

/** 같은 카탈로그·규칙 배열·질의의 감정 결과 (입력마다 아이템 × 등급을 다시 판정하지 않게). 규칙 배열은 바꾸지 않고 새로 만든다는 전제 — expandRules 와 같음 */
const memo = new WeakMap<Catalog, WeakMap<Rule[], Map<string, AppraiseResult>>>();
/** 규칙 배열 하나당 기억할 질의 수 (넘으면 비운다 — 아이템 레벨까지 바꿔 보는 데스크톱 화면 대비) */
const MEMO_LIMIT = 5000;

const queryKey = (q: AppraiseQuery) => JSON.stringify([q.baseCode, q.typeCode, q.quality, q.itemLevel, q.includeUnspawnable]);

/** 감정. 결과는 같은 입력끼리 공유하므로 고쳐 쓰지 않는다 */
export function appraise(catalog: Catalog, rules: Rule[], query: AppraiseQuery): AppraiseResult {
  let byRules = memo.get(catalog);
  if (!byRules) memo.set(catalog, (byRules = new WeakMap()));
  let byQuery = byRules.get(rules);
  if (!byQuery) byRules.set(rules, (byQuery = new Map()));
  const key = queryKey(query);
  const hit = byQuery.get(key);
  if (hit) return hit;
  if (byQuery.size >= MEMO_LIMIT) byQuery.clear();
  const res = appraiseUncached(catalog, rules, query);
  byQuery.set(key, res);
  return res;
}

function appraiseUncached(catalog: Catalog, rules: Rule[], query: AppraiseQuery): AppraiseResult {
  const possible = possibleAffixes(catalog, query);
  const applied: AppraisedRule[] = [];
  for (const rule of expandRules(rules)) {
    if (!ruleApplies(catalog, rule, possible.types, query.quality, query)) continue;
    const check = checkRuleWith(catalog, possible, rule, query);
    applied.push({ rule, check: check.conflict ? (spareStaffPick(catalog, possible, rule, query) ?? check) : check });
  }
  // 값어치 있는 접사·스킬은 전체 옵션 화면만 쓴다 — 판정 시간의 절반이라 처음 읽을 때 계산 (규칙 순서는 정렬 전 그대로)
  const ok = applied.filter((a) => a.check.ok);
  let valuable: { affixes: Map<string, string[]>; skills: Map<number, string[]> } | undefined;
  const getValuable = () => (valuable ??= valuableSources(possible, ok));
  applied.sort(
    (a, b) => Number(b.check.ok) - Number(a.check.ok) || TIER_ORDER[a.rule.tier] - TIER_ORDER[b.rule.tier],
  );
  return {
    possible,
    rules: applied,
    get valuableAffixes() {
      return getValuable().affixes;
    },
    get valuableSkills() {
      return getValuable().skills;
    },
  };
}

/**
 * 필수 스킬만으로 스태프 모드 자리(3개)가 찬 규칙의 선호 스킬: 필수와 한 아이템에 같이 붙지는 않지만, 사용자가 선호로 적은 것이라 숨기지 않고 보여 준다 (레어 오브, 사용자 2027-01-02).
 * 선호 스킬 하나를 뺀 나머지가 성립할 때만. 해당하지 않으면 undefined
 */
function spareStaffPick(catalog: Catalog, possible: PossibleAffixesResult, rule: Rule, query: AppraiseQuery): RuleCheck | undefined {
  const staff = possible.staffMods;
  const pick = rule.wanted.at(-1);
  if (!staff || !pick || originId(rule.id) === rule.id) return undefined;
  const onlyStaff = (c: ModCondition) => {
    const sources = conditionSources(possible, c);
    return sources.length > 0 && sources.every((s) => s.kind === 'staffMod');
  };
  const rest = rule.wanted.slice(0, -1);
  if (!onlyStaff(pick) || rest.filter(onlyStaff).length !== staff.maxCount) return undefined;
  const check = checkRuleWith(catalog, possible, { ...rule, wanted: rest }, query);
  if (!check.ok || !check.assignment) return undefined;
  // 출처 순서 = 조건 순서, 소켓은 맨 뒤
  return { ...check, assignment: [...check.assignment.slice(0, rest.length), conditionSources(possible, pick)[0]!, ...check.assignment.slice(rest.length)] };
}

/** 성립하는 규칙의 조건을 채울 수 있는 접사 id·스태프 모드 스킬 id → 관련 규칙 id */
function valuableSources(possible: PossibleAffixesResult, ok: AppraisedRule[]): { affixes: Map<string, string[]>; skills: Map<number, string[]> } {
  const affixes = new Map<string, string[]>();
  const skills = new Map<number, string[]>();
  const push = <K>(m: Map<K, string[]>, k: K, id: string) => {
    const list = m.get(k) ?? [];
    if (!list.includes(id)) list.push(id);
    m.set(k, list);
  };
  for (const { rule, check } of ok) {
    // 크래프트는 성립하는 종류마다 고정 옵션을 뺀 나머지를 채우는 접사
    const fixedSets = possible.crafts ? possible.crafts.filter((o) => check.crafts?.includes(o.family)).map((o) => o.fixed) : [[]];
    for (const c of effectiveConditions(rule)) {
      for (const src of fixedSets.flatMap((fixed) => conditionSources(possible, c, fixed))) {
        if (src.kind === 'affix') {
          push(affixes, src.affix.affix.id, rule.id);
          if (src.plus) push(affixes, src.plus.affix.affix.id, rule.id);
        } else if (src.kind === 'sum') {
          for (const p of src.parts) push(affixes, p.affix.affix.id, rule.id);
        } else if (src.kind === 'staffMod') push(skills, src.skillId, rule.id);
      }
    }
  }
  return { affixes, skills };
}
