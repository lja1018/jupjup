import type { ItemBaseRecord } from '@jupjup/data';
import { ruleApplies } from '../catalog/appraise';
import type { Catalog } from '../catalog/catalog';
import { possibleAffixes, type AffixQuality } from '../catalog/possible';
import { checkRuleWith } from '../catalog/satisfy';
import { typeLabel } from '../catalog/type-labels';
import { expandRules } from '../rules/expand';
import type { Rule } from '../rules/rule';
import type { FilterRarity, LootFilter, LootFilterRule } from './format';

/**
 * 규칙 → 전리품 필터.
 *
 * 옵션 수치·소켓 수는 필터로 거를 수 없으므로 "베이스 × 등급" 단위로 묶는다:
 * 그 베이스·등급에서 성립할 수 있는 규칙이 하나라도 있으면 보이고, 하나도 없으면 숨긴다.
 *
 * 숨김(hide) 규칙만 만든다 — 조건에 안 걸린 아이템은 게임 기본대로 보이므로
 * 보임/숨김 우선순위(게임에서 미확인)에 기대지 않고, 빠뜨린 것이 있어도 "안 보임"이 아니라 "보임"이 된다.
 */

/** 규칙으로 거르는 등급. 세트·유니크는 규칙이 일부 아이템만 다루므로 거르지 않는다 (항상 보임) */
const FILTER_QUALITIES = ['normal', 'superior', 'magic', 'rare'] as const satisfies readonly AffixQuality[];
type FilterQuality = (typeof FILTER_QUALITIES)[number];

/** 필터 규칙을 나누는 부위 (타입 코드) */
const PARTS = ['weap', 'helm', 'tors', 'shld', 'glov', 'belt', 'boot'] as const;

/**
 * 필터 규칙 하나가 될 등급 묶음 — 묶음의 등급이 모두 값어치 없을 때만 숨긴다.
 * 노멀·상급을 묶는 이유: 상급은 노멀 규칙도 만족하고(뼈대), 에테·소켓 체크(etherealSocketed)가
 * 노멀·상급을 나누지 않아서 한쪽만 숨기면 값어치 있는 에테·소켓 아이템까지 숨을 수 있다.
 */
const GROUPS: { label: string; qualities: FilterQuality[]; rarity: FilterRarity[]; etherealSocketed: boolean }[] = [
  { label: '노멀·상급', qualities: ['normal', 'superior'], rarity: ['normal', 'hiQuality'], etherealSocketed: true },
  { label: '매직', qualities: ['magic'], rarity: ['magic'], etherealSocketed: false },
  { label: '레어', qualities: ['rare'], rarity: ['rare'], etherealSocketed: false },
];

/** 필터로 거를 장비 베이스인가 (퀘스트 아이템·투척 물약·드랍 안 되는 베이스 제외) */
export function isFilterableBase(base: ItemBaseRecord): boolean {
  return base.spawnable && !base.quest && (base.category === 'weapon' || base.category === 'armor') && base.type !== 'tpot';
}

/** 이 베이스에서 성립할 수 있는 규칙이 있는 등급 */
export function valuableQualities(catalog: Catalog, rules: Rule[], baseCode: string): Set<FilterQuality> {
  const expanded = expandRules(rules);
  return new Set(
    FILTER_QUALITIES.filter((quality) => {
      const query = { baseCode, quality };
      const possible = possibleAffixes(catalog, query);
      return expanded.some(
        (r) => ruleApplies(catalog, r, possible.types, quality, query) && checkRuleWith(catalog, possible, r, query).ok,
      );
    }),
  );
}

export function buildLootFilter(catalog: Catalog, rules: Rule[], name = '줍줍'): LootFilter {
  const bases = catalog.data.bases.filter(isFilterableBase).map((base) => {
    const types = catalog.baseTypes(base);
    return { code: base.code, part: PARTS.find((p) => types.has(p)), valuable: valuableQualities(catalog, rules, base.code) };
  });
  const out: LootFilterRule[] = [
    // 하급은 규칙이 다루지 않는 등급 (룬워드·거래 가치 없음)
    { name: '하급', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, equipmentRarity: ['lowQuality'] },
  ];
  for (const g of GROUPS) {
    for (const part of PARTS) {
      const hidden = bases.filter((b) => b.part === part && !g.qualities.some((q) => b.valuable.has(q))).map((b) => b.code);
      // 빈 목록으로 내보내면 "모든 베이스"로 읽힐 수 있으므로 규칙 자체를 만들지 않는다
      if (hidden.length === 0) continue;
      out.push({
        name: `${g.label} ${typeLabel(catalog, part).ko}`,
        enabled: true,
        ruleType: 'hide',
        filterEtherealSocketed: g.etherealSocketed,
        equipmentRarity: [...g.rarity],
        equipmentItemCode: hidden,
      });
    }
  }
  return { name, rules: out };
}

/**
 * 장비 등급과 무관한 규칙인가 (골드·물약·보석·두루마리·투척 물약 …).
 * 줍줍 규칙이 판단하지 않는 것이라 사용자가 게임에서 만든 설정을 그대로 이어 쓴다.
 */
export function isNonEquipmentRule(catalog: Catalog, rule: LootFilterRule): boolean {
  if (rule.equipmentRarity?.length || rule.equipmentQuality?.length || rule.equipmentCategory?.length) return false;
  return (rule.equipmentItemCode ?? []).every((c) => {
    const base = catalog.base(c);
    return base !== undefined && !isFilterableBase(base);
  });
}

/** 쓰던 필터의 장비 외 규칙 + 줍줍이 만든 장비 규칙 */
export function mergeLootFilter(catalog: Catalog, existing: LootFilter, generated: LootFilter): LootFilter {
  return { ...generated, rules: [...existing.rules.filter((r) => isNonEquipmentRule(catalog, r)), ...generated.rules] };
}
