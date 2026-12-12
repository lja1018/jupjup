import { expandRules } from '../rules/expand';
import type { Rule } from '../rules/rule';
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
  if (query && targetMiss(catalog, t, query)) return false;
  if (t.excludeTypes?.some((x) => types.includes(x))) return false;
  if (t.qualities && !t.qualities.includes(quality as never)) return false;
  if (t.types && !t.types.some((x) => types.includes(x))) return false;
  if (t.slots) {
    const slot = catalog.slotOf(types);
    if (!slot || !t.slots.includes(slot)) return false;
  }
  return true;
}

const TIER_ORDER = { S: 0, A: 1, B: 2 } as const;

export function appraise(catalog: Catalog, rules: Rule[], query: AppraiseQuery): AppraiseResult {
  const possible = possibleAffixes(catalog, query);
  const valuableAffixes = new Map<string, string[]>();
  const valuableSkills = new Map<number, string[]>();
  const push = <K>(m: Map<K, string[]>, k: K, id: string) => {
    const list = m.get(k) ?? [];
    if (!list.includes(id)) list.push(id);
    m.set(k, list);
  };

  const applied: AppraisedRule[] = [];
  for (const rule of expandRules(rules)) {
    if (!ruleApplies(catalog, rule, possible.types, query.quality, query)) continue;
    const check = checkRuleWith(catalog, possible, rule, query);
    applied.push({ rule, check });
    if (!check.ok) continue;
    // 크래프트는 성립하는 종류마다 고정 옵션을 뺀 나머지를 채우는 접사
    const fixedSets = possible.crafts ? possible.crafts.filter((o) => check.crafts?.includes(o.family)).map((o) => o.fixed) : [[]];
    for (const c of effectiveConditions(rule)) {
      for (const src of fixedSets.flatMap((fixed) => conditionSources(possible, c, fixed))) {
        if (src.kind === 'affix') {
          push(valuableAffixes, src.affix.affix.id, rule.id);
          if (src.plus) push(valuableAffixes, src.plus.affix.affix.id, rule.id);
        } else if (src.kind === 'sum') {
          for (const p of src.parts) push(valuableAffixes, p.affix.affix.id, rule.id);
        } else if (src.kind === 'staffMod') push(valuableSkills, src.skillId, rule.id);
      }
    }
  }
  applied.sort(
    (a, b) => Number(b.check.ok) - Number(a.check.ok) || TIER_ORDER[a.rule.tier] - TIER_ORDER[b.rule.tier],
  );
  return { possible, rules: applied, valuableAffixes, valuableSkills };
}
