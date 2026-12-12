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
 * - 규칙이 없는 유형(그 등급에서 성립하는 베이스가 하나도 없는 유형, 예: 레어 오브)은 모두 보인다 — 아직 정보를 안 넣은 것일 수 있다 (사용자 결정 2026-12-12)
 * - 규칙이 있는 유형은 규칙이 성립할 수 있는 베이스만 보인다 (예: 매직 극딮 뚜껑 → 매직 투구는 방어력이 되는 엘리트만)
 * 여기에 사용자가 고른 제외·추가(LootFilterOverrides)를 얹어 필터를 만든다 (buildLootFilter).
 *
 * 게임 동작 (사용자 확인 2026-12-12):
 * - 기본은 보임. 보이기(show)는 위에서 숨긴 것을 아래에서 다시 보이게 할 때 쓴다.
 *   겹칠 때 아래 규칙이 이기는지, 위치와 무관하게 보이기가 이기는지는 미확인 (TODO.md)
 * - 한 규칙 안에서 희귀도·품질·장비 영역은 AND → "등급마다 숨길 베이스가 다르다"는 규칙 하나로 못 적어서 등급 묶음별로 나눈다
 *
 * 숨김(hide) 규칙만 만든다 — 숨길 조합을 정확히 적으므로 보이기가 필요 없고 만든 규칙끼리는 순서가 상관없다.
 * 빠뜨린 것이 있어도 "안 보임"이 아니라 "보임"이 된다.
 */

/** 규칙으로 거르는 등급. 세트·유니크는 규칙이 일부 아이템만 다루므로 거르지 않는다 (항상 보임) */
const FILTER_QUALITIES = ['normal', 'superior', 'magic', 'rare'] as const satisfies readonly AffixQuality[];
type FilterQuality = (typeof FILTER_QUALITIES)[number];

/** 필터에서 함께 켜고 끄는 등급 묶음 */
export type LootFilterGroupId = 'normal' | 'magic' | 'rare';

/** 필터 규칙을 나누는 부위 (타입 코드) */
const PARTS = ['weap', 'helm', 'tors', 'shld', 'glov', 'belt', 'boot'] as const;

/**
 * 필터 규칙 하나가 될 등급 묶음 — 묶음의 등급이 모두 값어치 없을 때만 숨긴다.
 * 노멀·상급을 묶는 이유: 상급은 노멀 규칙도 만족하고(뼈대), "무형/홈있음"(etherealSocketed)은
 * 노멀·상급을 나누지 않는 한 항목이라 둘 다 값어치 없을 때만 숨길 수 있다.
 */
export const LOOT_FILTER_GROUPS: readonly { id: LootFilterGroupId; label: string; qualities: FilterQuality[]; rarity: FilterRarity[]; etherealSocketed: boolean }[] = [
  { id: 'normal', label: '노멀·상급', qualities: ['normal', 'superior'], rarity: ['normal', 'hiQuality'], etherealSocketed: true },
  { id: 'magic', label: '매직', qualities: ['magic'], rarity: ['magic'], etherealSocketed: false },
  { id: 'rare', label: '레어', qualities: ['rare'], rarity: ['rare'], etherealSocketed: false },
];

/** 필터로 거를 장비 베이스인가 (퀘스트 아이템·투척 물약·드랍 안 되는 베이스 제외) */
export function isFilterableBase(base: ItemBaseRecord): boolean {
  return base.spawnable && !base.quest && (base.category === 'weapon' || base.category === 'armor') && base.type !== 'tpot';
}

/** 규칙으로 계산한 기본값 (사용자가 고르기 전) */
export interface LootFilterBase {
  code: string;
  /** 부위 (타입 코드) */
  part: string;
  /** 등급 묶음마다 이 베이스에서 성립할 수 있는 규칙들 */
  rules: Record<LootFilterGroupId, Rule[]>;
  /** 등급 묶음마다 기본으로 보이는지 */
  shownByDefault: Record<LootFilterGroupId, boolean>;
}

/**
 * 모든 장비 베이스의 기본값. 베이스마다 규칙을 판정해 느리므로(1초 이상) 규칙이 바뀔 때만 다시 계산한다.
 * 하나 끝날 때마다 진행률을 내주므로 화면은 중간에 쉬면서 그릴 수 있다. 결과는 마지막에 돌려준다(return).
 */
export function* eachLootFilterBase(catalog: Catalog, rules: Rule[]): Generator<{ done: number; total: number }, LootFilterBase[]> {
  const expanded = expandRules(rules);
  const targets = catalog.data.bases.filter(isFilterableBase).flatMap((base) => {
    const types = catalog.baseTypes(base);
    const part = PARTS.find((p) => types.has(p));
    // 유형 = 종류(한글 이름이 같으면 하나: 클로 두 종류) × 한손·양손
    const kind = `${typeLabel(catalog, base.type).ko || base.type}:${base.weapon?.twoHanded ?? false}`;
    return part ? [{ code: base.code, part, kind }] : [];
  });
  const out: Omit<LootFilterBase, 'shownByDefault'>[] = [];
  /** 규칙이 있는 "묶음:유형" */
  const ruled = new Set<string>();
  for (const [i, { code, part, kind }] of targets.entries()) {
    const holding = (quality: FilterQuality) => {
      const query = { baseCode: code, quality };
      const possible = possibleAffixes(catalog, query);
      return expanded.filter((r) => ruleApplies(catalog, r, possible.types, quality, query) && checkRuleWith(catalog, possible, r, query).ok);
    };
    const rulesByGroup = Object.fromEntries(LOOT_FILTER_GROUPS.map((g) => [g.id, g.qualities.flatMap(holding)])) as LootFilterBase['rules'];
    for (const g of LOOT_FILTER_GROUPS) if (rulesByGroup[g.id].length) ruled.add(`${g.id}:${kind}`);
    out.push({ code, part, rules: rulesByGroup });
    yield { done: i + 1, total: targets.length };
  }
  return out.map((b, i) => ({
    ...b,
    shownByDefault: Object.fromEntries(
      LOOT_FILTER_GROUPS.map((g) => [g.id, b.rules[g.id].length > 0 || !ruled.has(`${g.id}:${targets[i]!.kind}`)]),
    ) as LootFilterBase['shownByDefault'],
  }));
}

export function lootFilterBases(catalog: Catalog, rules: Rule[]): LootFilterBase[] {
  const it = eachLootFilterBase(catalog, rules);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/** 사용자가 기본값과 다르게 고른 것만: "묶음:베이스 코드" → 보임(true)·숨김(false). 그대로 JSON 으로 저장한다 */
export type LootFilterOverrides = Readonly<Record<string, boolean>>;

const overrideKey = (group: LootFilterGroupId, code: string) => `${group}:${code}`;

export function isShown(base: LootFilterBase, group: LootFilterGroupId, overrides: LootFilterOverrides): boolean {
  return overrides[overrideKey(group, base.code)] ?? base.shownByDefault[group];
}

/** 기본값과 다르게 골랐는가 */
export function isOverridden(base: LootFilterBase, group: LootFilterGroupId, overrides: LootFilterOverrides): boolean {
  return isShown(base, group, overrides) !== base.shownByDefault[group];
}

/** 베이스들을 보임·숨김으로. 기본값과 같아지면 고른 기록을 지워서 이후 규칙 변경을 따라가게 한다 */
export function setShown(bases: LootFilterBase[], group: LootFilterGroupId, shown: boolean, overrides: LootFilterOverrides): LootFilterOverrides {
  const out: Record<string, boolean> = { ...overrides };
  for (const b of bases) {
    const key = overrideKey(group, b.code);
    if (shown === b.shownByDefault[group]) delete out[key];
    else out[key] = shown;
  }
  return out;
}

/** 고른 것을 지우고 기본값으로 */
export function resetShown(bases: LootFilterBase[], group: LootFilterGroupId, overrides: LootFilterOverrides): LootFilterOverrides {
  const keys = new Set(bases.map((b) => overrideKey(group, b.code)));
  return Object.fromEntries(Object.entries(overrides).filter(([k]) => !keys.has(k)));
}

/** 저장된 값 → 고른 것. 모르는 값은 버린다 */
export function parseLootFilterOverrides(value: unknown): LootFilterOverrides {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'));
}

export function buildLootFilter(catalog: Catalog, bases: LootFilterBase[], overrides: LootFilterOverrides = {}, name = '줍줍'): LootFilter {
  const out: LootFilterRule[] = [
    // 하급은 규칙이 다루지 않는 등급 (룬워드·거래 가치 없음)
    { name: '하급', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, equipmentRarity: ['lowQuality'] },
  ];
  for (const g of LOOT_FILTER_GROUPS) {
    for (const part of PARTS) {
      const hidden = bases.filter((b) => b.part === part && !isShown(b, g.id, overrides)).map((b) => b.code);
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

/** 쓰던 필터의 장비 외 규칙(원래 순서 — 숨기기 아래 보이기가 유지되게) + 줍줍이 만든 장비 규칙. 서로 다루는 아이템이 겹치지 않는다 */
export function mergeLootFilter(catalog: Catalog, existing: LootFilter, generated: LootFilter): LootFilter {
  return { ...generated, rules: [...existing.rules.filter((r) => isNonEquipmentRule(catalog, r)), ...generated.rules] };
}
