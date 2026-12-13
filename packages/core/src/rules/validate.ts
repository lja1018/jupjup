import type { Catalog } from '../catalog/catalog';
import { possibleAffixes, type AffixQuality } from '../catalog/possible';
import { flattenStats } from '../catalog/properties';
import { allowedCrafts, conditionSources, targetMiss } from '../catalog/satisfy';
import { checkUniqueItem, type FixedQuality } from '../catalog/uniques';
import { expandRule } from './expand';
import type { ModCondition, Rule } from './rule';

/**
 * 규칙을 게임 데이터(카탈로그)와 대조하는 의미 검증.
 * - error: 규칙이 성립하지 않음 (없는 스탯·타입·스킬 등)
 * - warning: 성립은 하지만 의심스러움 (대상 아이템에 붙을 수 없는 조건, 다른 패치 기준 등)
 *
 * 조건마다 "대상 타입 중 하나에라도 붙을 수 있는가" 만 본다. 여러 조건을 한 아이템에 동시에
 * 만족할 수 있는지(접두·접미 개수, 그룹 충돌)는 아직 보지 않는다 — TODO.md
 */
export interface RuleIssue {
  ruleId: string;
  level: 'error' | 'warning';
  /** 예: "wanted.1.param" */
  path: string;
  message: string;
}

const AFFIX_QUALITIES: AffixQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior'];

/** 숨긴 규칙(hidden)도 검증한다 */
export function validateRules(catalog: Catalog, rules: Rule[]): RuleIssue[] {
  return rules.flatMap(expandRule).flatMap((r) => validateRule(catalog, r));
}

export function validateRule(catalog: Catalog, rule: Rule): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const add = (level: RuleIssue['level'], path: string, message: string) =>
    issues.push({ ruleId: rule.id, level, path, message });

  if (rule.patch && catalog.patch && rule.patch !== catalog.patch) {
    add('warning', 'patch', `규칙 기준 패치 ${rule.patch} ≠ 현재 데이터 ${catalog.patch}`);
  }

  const types = rule.target.types ?? [];
  types.forEach((t, i) => {
    if (!catalog.itemType(t)) add('error', `target.types.${i}`, `없는 아이템 타입 "${t}"`);
  });
  (rule.target.bases ?? []).forEach((b, i) => {
    if (!catalog.base(b)) add('error', `target.bases.${i}`, `없는 베이스 "${b}"`);
  });
  (rule.target.excludeTypes ?? []).forEach((t, i) => {
    if (!catalog.itemType(t)) add('error', `target.excludeTypes.${i}`, `없는 아이템 타입 "${t}"`);
  });

  // 크래프트 종류: 크래프트 등급 대상인지, 대상 종류로 만들 수 있는지
  if (rule.target.crafts) {
    if (rule.target.qualities && !rule.target.qualities.includes('crafted')) add('warning', 'target.crafts', '크래프트 등급 대상이 아니라 종류 지정이 쓰이지 않음');
    types.forEach((t, i) => {
      if (catalog.itemType(t) && targetMiss(catalog, rule.target, { typeCode: t, quality: 'crafted' }) === 'craft') add('warning', `target.types.${i}`, `"${t}" 로는 지정한 크래프트를 만들 수 없음`);
    });
  }

  // 세트/유니크: 아이템 이름이 실제로 있는지, 조건·방어력이 그 아이템 범위 안인지
  const fixedKinds = (rule.target.qualities ?? []).filter((q): q is FixedQuality => q === 'set' || q === 'unique');
  const fixedItems = (catalog.data.uniques ?? []).filter(
    (u) => fixedKinds.includes(u.kind) && (!rule.target.items?.length || rule.target.items.includes(u.key)),
  );
  (rule.target.items ?? []).forEach((k, i) => {
    if (!(catalog.data.uniques ?? []).some((u) => u.key === k)) add('error', `target.items.${i}`, `없는 세트/유니크 "${k}"`);
  });
  if (fixedKinds.length > 0 && rule.target.items?.length) {
    const checks = fixedItems.map((u) => checkUniqueItem(catalog, rule, u));
    rule.wanted.forEach((_, i) => {
      if (checks.every((c) => c.unmet.includes(i))) add('warning', `wanted.${i}`, '대상 세트/유니크의 옵션 범위로 채울 수 없음');
    });
    if (rule.defense && !checks.some((c) => c.defenseOk)) add('warning', 'defense', '대상 세트/유니크의 방어력 범위로 채울 수 없음');
  }

  rule.wanted.forEach((c, i) => {
    const path = `wanted.${i}`;
    const stat = catalog.stat(c.stat);
    if (!stat) {
      add('error', `${path}.stat`, `없는 스탯 "${c.stat}"`);
      return;
    }
    const takesParam = (stat.saveParamBits ?? 0) > 0;
    if (c.param !== undefined && !takesParam) {
      add('warning', `${path}.param`, `"${c.stat}" 는 param 을 쓰지 않음 (무시됨)`);
    }
    if (c.param !== undefined && takesParam) {
      const p = Number(c.param);
      if (c.stat === 'item_addskill_tab' && !(catalog.data.skillTabs ?? []).some((t) => t.param === p)) {
        add('error', `${path}.param`, `없는 스킬 트리 번호 ${c.param}`);
      }
      if (c.stat === 'item_singleskill' && !catalog.skill(p)?.classCode) {
        add('error', `${path}.param`, `없는 스킬 ID ${c.param}`);
      }
    }
    // 대상 타입이 명시된 경우만: 이 조건이 붙을 수 있는 아이템인지
    const validTypes = types.filter((t) => catalog.itemType(t));
    // param 을 쓰지 않는 스탯이면 param 은 무시하고 본다
    const cond: ModCondition = takesParam || c.sumStats ? c : { stat: c.stat, min: c.min, max: c.max, ...(c.chance !== undefined ? { chance: c.chance } : {}) };
    if (validTypes.length > 0 && !reachable(catalog, cond, validTypes, rule)) {
      add('warning', path, `대상 타입(${validTypes.join(', ')})·등급에 이 조건을 만족하는 옵션이 붙지 않음`);
    }
  });
  return issues;
}

function qualitiesOf(rule: Rule): AffixQuality[] {
  const q = rule.target.qualities;
  if (!q) return AFFIX_QUALITIES;
  return AFFIX_QUALITIES.filter((x) => q.includes(x));
}

function overlaps(min: number, max: number, c: ModCondition): boolean {
  return (c.min === undefined || max >= c.min) && (c.max === undefined || min <= c.max);
}

function sameParam(a: string | number | undefined, c: ModCondition): boolean {
  return c.param === undefined || String(a) === String(c.param);
}

function reachable(catalog: Catalog, c: ModCondition, types: string[], rule: Rule): boolean {
  const qualities = qualitiesOf(rule);
  // 매직/레어/크래프트 외 등급(유니크·세트·룬워드)만 대상이면 아직 판단 불가 → 통과
  if (qualities.length === 0) return true;
  for (const typeCode of types) {
    for (const quality of qualities) {
      const res = possibleAffixes(catalog, { typeCode, quality });
      const crafts = allowedCrafts(res.crafts, rule.target);
      if (crafts) {
        if (crafts.some((o) => conditionSources(res, c, o.fixed).length > 0)) return true;
        continue;
      }
      const fromAffix = [...res.prefixes, ...res.suffixes, ...res.autoMods].some((p) =>
        flattenStats(p.mods).some((s) => s.stat === c.stat && sameParam(s.param, c) && overlaps(s.min, s.max, c)),
      );
      if (fromAffix && !c.colored) return true;
      // 합산(일반 접사 + 오토 모드)·스태프 모드까지 포함한 판정과 같은 기준
      if (conditionSources(res, c).length > 0) return true;
      const sm = res.staffMods;
      if (
        sm &&
        c.stat === sm.stat &&
        (c.param === undefined || sm.skills.some((s) => String(s.id) === String(c.param))) &&
        overlaps(sm.level.min, sm.level.max, c)
      ) {
        return true;
      }
    }
  }
  return false;
}
